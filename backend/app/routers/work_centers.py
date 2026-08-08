from typing import Optional
from fastapi import APIRouter, HTTPException, Depends, Query

from ..database import work_centers_collection, work_orders_collection
from ..models import WorkCenterCreate, WorkCenterUpdate
from ..auth import get_current_user, require_roles
from ..utils import doc_to_out, to_oid, now_iso

router = APIRouter(prefix="/api/work-centers", tags=["Work Centers"])


@router.get("")
async def list_work_centers(
    search: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    current_user: dict = Depends(get_current_user),
):
    query = {}
    if search:
        query["$or"] = [
            {"name": {"$regex": search, "$options": "i"}},
            {"code": {"$regex": search, "$options": "i"}},
            {"type": {"$regex": search, "$options": "i"}},
        ]
    if status:
        query["status"] = status
    cursor = work_centers_collection.find(query).sort("name", 1)
    return [doc_to_out(wc) async for wc in cursor]


@router.get("/{wc_id}")
async def get_work_center(wc_id: str, current_user: dict = Depends(get_current_user)):
    wc = await work_centers_collection.find_one({"_id": to_oid(wc_id)})
    if not wc:
        raise HTTPException(status_code=404, detail="Work Center not found")
    return doc_to_out(wc)


@router.post("", status_code=201)
async def create_work_center(
    payload: WorkCenterCreate,
    current_user: dict = Depends(require_roles("Admin", "Manufacturing Manager")),
):
    existing = await work_centers_collection.find_one({"code": payload.code.strip().upper()})
    if existing:
        raise HTTPException(status_code=400, detail="A Work Center with this code already exists")

    doc = payload.model_dump()
    doc["code"] = doc["code"].strip().upper()
    doc["status"] = payload.status.value
    doc["created_at"] = now_iso()
    doc["updated_at"] = now_iso()

    result = await work_centers_collection.insert_one(doc)
    doc["_id"] = result.inserted_id
    return doc_to_out(doc)


@router.put("/{wc_id}")
async def update_work_center(
    wc_id: str,
    payload: WorkCenterUpdate,
    current_user: dict = Depends(require_roles("Admin", "Manufacturing Manager")),
):
    existing = await work_centers_collection.find_one({"_id": to_oid(wc_id)})
    if not existing:
        raise HTTPException(status_code=404, detail="Work Center not found")

    update_data = {k: v for k, v in payload.model_dump(exclude_unset=True).items() if v is not None}
    if "status" in update_data and hasattr(update_data["status"], "value"):
        update_data["status"] = update_data["status"].value
    if "code" in update_data:
        update_data["code"] = str(update_data["code"]).strip().upper()
        dup = await work_centers_collection.find_one({
            "code": update_data["code"], "_id": {"$ne": to_oid(wc_id)}
        })
        if dup:
            raise HTTPException(status_code=400, detail="A Work Center with this code already exists")

    update_data["updated_at"] = now_iso()
    await work_centers_collection.update_one({"_id": to_oid(wc_id)}, {"$set": update_data})
    return doc_to_out(await work_centers_collection.find_one({"_id": to_oid(wc_id)}))


@router.delete("/{wc_id}")
async def delete_work_center(
    wc_id: str,
    current_user: dict = Depends(require_roles("Admin", "Manufacturing Manager")),
):
    wc = await work_centers_collection.find_one({"_id": to_oid(wc_id)})
    if not wc:
        raise HTTPException(status_code=404, detail="Work Center not found")

    assigned = await work_orders_collection.count_documents({"work_center_id": wc_id})
    if assigned > 0:
        raise HTTPException(status_code=400, detail="Cannot delete a Work Center that has Work Orders assigned")

    await work_centers_collection.delete_one({"_id": to_oid(wc_id)})
    return {"message": "Work Center deleted successfully"}
