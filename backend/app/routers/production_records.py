from typing import Optional
from fastapi import APIRouter, HTTPException, Depends, Query

from ..database import production_records_collection
from ..auth import get_current_user, require_roles
from ..utils import doc_to_out, to_oid

router = APIRouter(prefix="/api/production-records", tags=["Production Records"])


@router.get("")
async def list_production_records(
    mo_id: Optional[str] = Query(None),
    operator_id: Optional[str] = Query(None),
    current_user: dict = Depends(get_current_user),
):
    query = {}
    if mo_id:
        query["mo_id"] = mo_id
    if operator_id:
        query["operator_id"] = operator_id
    cursor = production_records_collection.find(query).sort("ended_at", -1)
    return [doc_to_out(r) async for r in cursor]


@router.get("/{record_id}")
async def get_production_record(
    record_id: str,
    current_user: dict = Depends(get_current_user),
):
    rec = await production_records_collection.find_one({"_id": to_oid(record_id)})
    if not rec:
        raise HTTPException(status_code=404, detail="Production record not found")
    return doc_to_out(rec)


@router.delete("/{record_id}", status_code=200)
async def delete_production_record(
    record_id: str,
    current_user: dict = Depends(require_roles("Admin", "Manufacturing Manager")),
):
    result = await production_records_collection.delete_one({"_id": to_oid(record_id)})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Production record not found")
    return {"message": "Production record deleted successfully"}
