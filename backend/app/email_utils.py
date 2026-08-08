"""Real email delivery for OTP verification (signup + password reset).

This module sends actual emails over SMTP. No OTP is ever returned to the
client in an API response — the only way to receive it is via the inbox of
the email address that was entered, which is what makes the email
verification real instead of mocked.

Configure these in backend/.env (see .env.example):
  SMTP_HOST, SMTP_PORT, SMTP_USERNAME, SMTP_PASSWORD,
  SMTP_FROM_EMAIL, SMTP_FROM_NAME, SMTP_USE_TLS
"""
import os
import ssl
import smtplib
import asyncio
import logging
from email.message import EmailMessage

from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger("uvicorn.error")

SMTP_HOST = os.getenv("SMTP_HOST", "").strip()
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USERNAME = os.getenv("SMTP_USERNAME", "").strip()
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "").strip()
SMTP_FROM_EMAIL = os.getenv("SMTP_FROM_EMAIL", SMTP_USERNAME).strip()
SMTP_FROM_NAME = os.getenv("SMTP_FROM_NAME", "FlowForge MRP")
SMTP_USE_TLS = os.getenv("SMTP_USE_TLS", "true").strip().lower() != "false"


class EmailDeliveryError(RuntimeError):
    """Raised when an OTP/notification email could not be sent."""


def is_email_configured() -> bool:
    return bool(SMTP_HOST and SMTP_USERNAME and SMTP_PASSWORD)


def _send_sync(to_email: str, subject: str, body: str) -> None:
    if not is_email_configured():
        raise EmailDeliveryError(
            "Email sending is not configured on the server. Set SMTP_HOST, "
            "SMTP_USERNAME, and SMTP_PASSWORD in backend/.env."
        )

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"{SMTP_FROM_NAME} <{SMTP_FROM_EMAIL}>"
    msg["To"] = to_email
    msg.set_content(body)

    try:
        if SMTP_USE_TLS:
            context = ssl.create_default_context()
            with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=15) as server:
                server.starttls(context=context)
                server.login(SMTP_USERNAME, SMTP_PASSWORD)
                server.send_message(msg)
        else:
            context = ssl.create_default_context()
            with smtplib.SMTP_SSL(SMTP_HOST, SMTP_PORT, context=context, timeout=15) as server:
                server.login(SMTP_USERNAME, SMTP_PASSWORD)
                server.send_message(msg)
    except (smtplib.SMTPException, OSError) as exc:
        logger.error("Failed to send email to %s: %s", to_email, exc)
        raise EmailDeliveryError("Could not send email. Please try again in a moment.") from exc


async def send_email(to_email: str, subject: str, body: str) -> None:
    """Send an email without blocking the event loop."""
    await asyncio.to_thread(_send_sync, to_email, subject, body)


async def send_otp_email(to_email: str, otp: str, *, purpose: str) -> None:
    """purpose: short phrase, e.g. 'verify your email address' or 'reset your password'."""
    subject = "Your FlowForge MRP verification code"
    body = (
        f"Hello,\n\n"
        f"Use the code below to {purpose}:\n\n"
        f"    {otp}\n\n"
        f"This code expires in 10 minutes and can only be used once.\n"
        f"If you did not request this, you can safely ignore this email.\n\n"
        f"— FlowForge MRP"
    )
    await send_email(to_email, subject, body)
