import os
import logging
from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger("uvicorn.error")

MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017")
DB_NAME = os.getenv("DB_NAME", "manufacturing_erp")

client = AsyncIOMotorClient(MONGO_URI)
db = client[DB_NAME]

# Collections
users_collection = db["users"]
products_collection = db["products"]
boms_collection = db["boms"]
mo_collection = db["manufacturing_orders"]
stock_movements_collection = db["stock_movements"]

# Phase 2 collections
work_orders_collection = db["work_orders"]
work_centers_collection = db["work_centers"]
production_records_collection = db["production_records"]

# Auth / email verification collections
# pending_signups: holds a not-yet-verified account (name, email, password hash,
# role, OTP hash) until the user proves ownership of the email with an OTP.
# The real "users" record is only created after that verification succeeds.
pending_signups_collection = db["pending_signups"]
# password_reset_otps: short-lived OTPs for the forgot-password flow.
password_reset_otps_collection = db["password_reset_otps"]


async def _create_index_safe(collection, keys, **kwargs):
    """Create an index but don't crash startup if the underlying driver/test
    double doesn't support a given option (e.g. TTL indexes on some mocks)."""
    try:
        await collection.create_index(keys, **kwargs)
    except Exception as exc:  # pragma: no cover - defensive only
        logger.warning("Could not create index %s on %s: %s", keys, collection.name, exc)


async def ensure_indexes():
    """Create indexes needed for uniqueness and fast lookups. Call on startup."""
    await _create_index_safe(users_collection, "email", unique=True)
    await _create_index_safe(products_collection, "sku", unique=True)
    await _create_index_safe(mo_collection, "mo_number", unique=True)
    # Phase 2 indexes
    await _create_index_safe(work_orders_collection, "wo_number", unique=True)
    await _create_index_safe(work_centers_collection, "code", unique=True)
    # Auth indexes: one pending signup / reset request per email, and let
    # MongoDB automatically expire (delete) documents once they're stale.
    await _create_index_safe(pending_signups_collection, "email", unique=True)
    await _create_index_safe(pending_signups_collection, "expires_at", expireAfterSeconds=0)
    await _create_index_safe(password_reset_otps_collection, "email", unique=True)
    await _create_index_safe(password_reset_otps_collection, "expires_at", expireAfterSeconds=0)
