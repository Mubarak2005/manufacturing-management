import random
from datetime import datetime, timedelta

from fastapi import APIRouter, HTTPException, status, Depends

from ..database import users_collection, pending_signups_collection, password_reset_otps_collection
from ..models import (
    SignupRequest,
    VerifySignupOtpRequest,
    ResendSignupOtpRequest,
    LoginRequest,
    ForgotPasswordRequest,
    VerifyOtpRequest,
    ResetPasswordRequest,
    TokenResponse,
)
from ..auth import hash_password, verify_password, create_access_token, get_current_user
from ..email_utils import send_otp_email, EmailDeliveryError
from ..utils import doc_to_out, now_iso

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

OTP_EXPIRE_MINUTES = 10
OTP_MAX_ATTEMPTS = 5
OTP_RESEND_COOLDOWN_SECONDS = 45


def _generate_otp() -> str:
    return f"{random.randint(0, 999999):06d}"


def _cooldown_remaining(last_sent_at: str) -> int:
    """Seconds left before another OTP may be sent. 0 if none."""
    if not last_sent_at:
        return 0
    elapsed = (datetime.utcnow() - datetime.fromisoformat(last_sent_at)).total_seconds()
    remaining = OTP_RESEND_COOLDOWN_SECONDS - elapsed
    return max(0, int(remaining))


# ---------------------------------------------------------------------------
# Signup with email verification
#
# Flow:
#   1. POST /signup            -> validates input, emails a 6-digit OTP,
#                                  stores a *pending* signup (not a real user)
#   2. POST /verify-signup-otp -> checks the OTP; only then is the account
#                                  actually created in the users collection
#   3. POST /resend-signup-otp -> issues a fresh OTP for a pending signup
#
# No OTP is ever included in an API response — it only ever goes out via the
# real email sent through SMTP, so a made-up/inaccessible email address can
# never complete signup.
# ---------------------------------------------------------------------------


@router.post("/signup", status_code=status.HTTP_200_OK)
async def signup(payload: SignupRequest):
    email = payload.email.lower()

    if payload.role.value == "Admin":
        raise HTTPException(
            status_code=400,
            detail="Admin accounts can't be self-registered. Ask an existing admin to create one.",
        )

    existing_user = await users_collection.find_one({"email": email})
    if existing_user:
        raise HTTPException(status_code=400, detail="An account with this email already exists")

    pending = await pending_signups_collection.find_one({"email": email})
    if pending:
        remaining = _cooldown_remaining(pending.get("last_sent_at"))
        if remaining > 0:
            raise HTTPException(
                status_code=429,
                detail=f"A verification code was already sent. Please wait {remaining}s before requesting another.",
            )

    otp = _generate_otp()
    now = datetime.utcnow()
    doc = {
        "email": email,
        "name": payload.name.strip(),
        "password_hash": hash_password(payload.password),
        "role": payload.role.value,
        "otp_hash": hash_password(otp),
        "attempts": 0,
        "created_at": now.isoformat(),
        "last_sent_at": now.isoformat(),
        "expires_at": now + timedelta(minutes=OTP_EXPIRE_MINUTES),
    }

    try:
        await send_otp_email(email, otp, purpose="verify your email address and finish creating your account")
    except EmailDeliveryError as exc:
        raise HTTPException(status_code=503, detail=str(exc))

    await pending_signups_collection.update_one({"email": email}, {"$set": doc}, upsert=True)

    return {
        "message": "We've sent a 6-digit verification code to your email. Enter it to finish creating your account.",
        "email": email,
        "expires_in_minutes": OTP_EXPIRE_MINUTES,
    }


@router.post("/resend-signup-otp")
async def resend_signup_otp(payload: ResendSignupOtpRequest):
    email = payload.email.lower()
    pending = await pending_signups_collection.find_one({"email": email})
    if not pending:
        raise HTTPException(
            status_code=404,
            detail="No pending signup found for this email. Please start signup again.",
        )

    remaining = _cooldown_remaining(pending.get("last_sent_at"))
    if remaining > 0:
        raise HTTPException(
            status_code=429,
            detail=f"Please wait {remaining}s before requesting another code.",
        )

    otp = _generate_otp()
    now = datetime.utcnow()
    try:
        await send_otp_email(email, otp, purpose="verify your email address and finish creating your account")
    except EmailDeliveryError as exc:
        raise HTTPException(status_code=503, detail=str(exc))

    await pending_signups_collection.update_one(
        {"email": email},
        {
            "$set": {
                "otp_hash": hash_password(otp),
                "attempts": 0,
                "last_sent_at": now.isoformat(),
                "expires_at": now + timedelta(minutes=OTP_EXPIRE_MINUTES),
            }
        },
    )
    return {"message": "A new verification code has been sent to your email."}


@router.post("/verify-signup-otp", response_model=TokenResponse)
async def verify_signup_otp(payload: VerifySignupOtpRequest):
    email = payload.email.lower()
    pending = await pending_signups_collection.find_one({"email": email})
    if not pending:
        raise HTTPException(
            status_code=400,
            detail="No pending signup found for this email. Please start signup again.",
        )

    if datetime.utcnow() > pending["expires_at"]:
        await pending_signups_collection.delete_one({"email": email})
        raise HTTPException(status_code=400, detail="This code has expired. Please sign up again.")

    if pending.get("attempts", 0) >= OTP_MAX_ATTEMPTS:
        await pending_signups_collection.delete_one({"email": email})
        raise HTTPException(
            status_code=400,
            detail="Too many incorrect attempts. Please sign up again.",
        )

    if not verify_password(payload.otp, pending["otp_hash"]):
        await pending_signups_collection.update_one({"email": email}, {"$inc": {"attempts": 1}})
        raise HTTPException(status_code=400, detail="Invalid verification code")

    # Guard against a race where the account was created in the meantime
    existing_user = await users_collection.find_one({"email": email})
    if existing_user:
        await pending_signups_collection.delete_one({"email": email})
        raise HTTPException(status_code=400, detail="An account with this email already exists")

    user_doc = {
        "name": pending["name"],
        "email": email,
        "password_hash": pending["password_hash"],
        "role": pending["role"],
        "email_verified": True,
        "created_at": now_iso(),
    }
    result = await users_collection.insert_one(user_doc)
    user_doc["_id"] = result.inserted_id
    await pending_signups_collection.delete_one({"email": email})

    user_out = doc_to_out(user_doc)
    token = create_access_token({"sub": user_out["id"], "role": user_out["role"]})
    return TokenResponse(access_token=token, user=user_out)


@router.post("/login", response_model=TokenResponse)
async def login(payload: LoginRequest):
    user = await users_collection.find_one({"email": payload.email.lower()})
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    user_out = doc_to_out(user)
    token = create_access_token({"sub": user_out["id"], "role": user_out["role"]})
    return TokenResponse(access_token=token, user=user_out)


# ---------------------------------------------------------------------------
# Forgot password (also real email OTP, not mocked/returned in the response)
# ---------------------------------------------------------------------------


@router.post("/forgot-password")
async def forgot_password(payload: ForgotPasswordRequest):
    email = payload.email.lower()
    user = await users_collection.find_one({"email": email})
    generic_message = "If an account exists for this email, a verification code has been sent."
    if not user:
        # Do not reveal whether the account exists
        return {"message": generic_message}

    existing = await password_reset_otps_collection.find_one({"email": email})
    if existing:
        remaining = _cooldown_remaining(existing.get("last_sent_at"))
        if remaining > 0:
            raise HTTPException(
                status_code=429,
                detail=f"A code was already sent. Please wait {remaining}s before requesting another.",
            )

    otp = _generate_otp()
    now = datetime.utcnow()

    try:
        await send_otp_email(email, otp, purpose="reset your password")
    except EmailDeliveryError as exc:
        raise HTTPException(status_code=503, detail=str(exc))

    await password_reset_otps_collection.update_one(
        {"email": email},
        {
            "$set": {
                "email": email,
                "otp_hash": hash_password(otp),
                "attempts": 0,
                "verified": False,
                "last_sent_at": now.isoformat(),
                "expires_at": now + timedelta(minutes=OTP_EXPIRE_MINUTES),
            }
        },
        upsert=True,
    )
    return {"message": generic_message}


@router.post("/verify-otp")
async def verify_otp(payload: VerifyOtpRequest):
    email = payload.email.lower()
    record = await password_reset_otps_collection.find_one({"email": email})
    if not record or datetime.utcnow() > record["expires_at"]:
        raise HTTPException(status_code=400, detail="Invalid or expired OTP")
    if record.get("attempts", 0) >= OTP_MAX_ATTEMPTS:
        await password_reset_otps_collection.delete_one({"email": email})
        raise HTTPException(status_code=400, detail="Too many incorrect attempts. Please request a new code.")
    if not verify_password(payload.otp, record["otp_hash"]):
        await password_reset_otps_collection.update_one({"email": email}, {"$inc": {"attempts": 1}})
        raise HTTPException(status_code=400, detail="Invalid or expired OTP")

    await password_reset_otps_collection.update_one({"email": email}, {"$set": {"verified": True}})
    return {"message": "OTP verified"}


@router.post("/reset-password")
async def reset_password(payload: ResetPasswordRequest):
    email = payload.email.lower()
    record = await password_reset_otps_collection.find_one({"email": email})
    if not record or datetime.utcnow() > record["expires_at"]:
        raise HTTPException(status_code=400, detail="Invalid or expired OTP")
    if not verify_password(payload.otp, record["otp_hash"]):
        raise HTTPException(status_code=400, detail="Invalid or expired OTP")

    result = await users_collection.update_one(
        {"email": email},
        {"$set": {"password_hash": hash_password(payload.new_password)}},
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")

    await password_reset_otps_collection.delete_one({"email": email})
    return {"message": "Password reset successfully"}


@router.get("/me")
async def get_me(current_user: dict = Depends(get_current_user)):
    return current_user


@router.get("/users")
async def list_users(current_user: dict = Depends(get_current_user)):
    """List system users (Admin only). Returns public fields without password hashes."""
    if current_user["role"] != "Admin":
        raise HTTPException(status_code=403, detail="Only admins can view the user list")
    users = []
    async for u in users_collection.find({}).sort("name", 1):
        users.append({
            "id": str(u["_id"]),
            "name": u["name"],
            "email": u["email"],
            "role": u["role"],
            "created_at": u.get("created_at"),
        })
    return users
