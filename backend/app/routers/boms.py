from typing import Optional
from fastapi import APIRouter, HTTPException, Depends, Query

from ..database import boms_collection, products_collection
from ..models import BomCreate, BomUpdate
from ..auth import get_current_user, require_roles
from ..utils import doc_to_out, to_oid, now_iso

router = APIRouter(prefix="/api/boms", tags=["BOM"])


@router.get("")
async def list_boms(
    search: Optional[str] = Query(None),
    product_id: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    current_user: dict = Depends(get_current_user),
):
    query = {}
    if search:
        query["$or"] = [
            {"name": {"$regex": search, "$options": "i"}},
            {"product_name": {"$regex": search, "$options": "i"}},
        ]
    if product_id:
        query["product_id"] = product_id
    if status:
        query["status"] = status

    cursor = boms_collection.find(query).sort("created_at", -1)
    boms = [doc_to_out(b) async for b in cursor]
    return boms


@router.get("/{bom_id}")
async def get_bom(bom_id: str, current_user: dict = Depends(get_current_user)):
    bom = await boms_collection.find_one({"_id": to_oid(bom_id)})
    if not bom:
        raise HTTPException(status_code=404, detail="BOM not found")
    return doc_to_out(bom)


async def _hydrate_product_name(product_id: str) -> str:
    product = await products_collection.find_one({"_id": to_oid(product_id)})
    if not product:
        raise HTTPException(status_code=400, detail="Referenced product does not exist")
    return product["name"]


@router.post("", status_code=201)
async def create_bom(
    payload: BomCreate,
    current_user: dict = Depends(require_roles("Admin", "Manufacturing Manager")),
):
    doc = payload.model_dump()
    doc["product_name"] = await _hydrate_product_name(payload.product_id)

    # Hydrate component product names/units for convenience
    for comp in doc["components"]:
        product = await products_collection.find_one({"_id": to_oid(comp["product_id"])})
        if not product:
            raise HTTPException(status_code=400, detail=f"Component product {comp['product_id']} not found")
        comp["product_name"] = product["name"]
        comp["unit"] = product.get("unit")

    doc["operations"] = sorted(doc["operations"], key=lambda o: o.get("sequence", 1))
    doc["created_at"] = now_iso()
    doc["updated_at"] = now_iso()

    result = await boms_collection.insert_one(doc)
    doc["_id"] = result.inserted_id
    return doc_to_out(doc)


@router.put("/{bom_id}")
async def update_bom(
    bom_id: str,
    payload: BomUpdate,
    current_user: dict = Depends(require_roles("Admin", "Manufacturing Manager")),
):
    existing = await boms_collection.find_one({"_id": to_oid(bom_id)})
    if not existing:
        raise HTTPException(status_code=404, detail="BOM not found")

    update_data = {k: v for k, v in payload.model_dump(exclude_unset=True).items() if v is not None}

    if "components" in update_data:
        for comp in update_data["components"]:
            product = await products_collection.find_one({"_id": to_oid(comp["product_id"])})
            if not product:
                raise HTTPException(status_code=400, detail=f"Component product {comp['product_id']} not found")
            comp["product_name"] = product["name"]
            comp["unit"] = product.get("unit")

    if "operations" in update_data:
        update_data["operations"] = sorted(update_data["operations"], key=lambda o: o.get("sequence", 1))

    update_data["updated_at"] = now_iso()
    await boms_collection.update_one({"_id": to_oid(bom_id)}, {"$set": update_data})
    updated = await boms_collection.find_one({"_id": to_oid(bom_id)})
    return doc_to_out(updated)


@router.delete("/{bom_id}")
async def delete_bom(
    bom_id: str,
    current_user: dict = Depends(require_roles("Admin", "Manufacturing Manager")),
):
    result = await boms_collection.delete_one({"_id": to_oid(bom_id)})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="BOM not found")
    return {"message": "BOM deleted successfully"}
