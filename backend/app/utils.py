from bson import ObjectId
from fastapi import HTTPException
from datetime import datetime


def to_oid(id_str: str) -> ObjectId:
    try:
        return ObjectId(id_str)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid ID format")


def doc_to_out(doc: dict) -> dict:
    """Convert a Mongo document into a JSON-serializable dict with 'id' field."""
    if doc is None:
        return None
    out = dict(doc)
    out["id"] = str(out.pop("_id"))
    out.pop("password_hash", None)
    return out


def now_iso() -> str:
    return datetime.utcnow().isoformat()
