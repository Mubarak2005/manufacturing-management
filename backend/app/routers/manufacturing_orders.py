from typing import Optional
from fastapi import APIRouter, HTTPException, Depends, Query

from ..database import mo_collection, boms_collection, products_collection
from ..models import MOCreate, MOUpdate
from ..auth import get_current_user, require_roles
from ..utils import doc_to_out, to_oid, now_iso

router = APIRouter(prefix="/api/manufacturing-orders", tags=["Manufacturing Orders"])


async def _next_mo_number() -> str:
    """Generate the next sequential MO number, e.g. MO-0005."""
    last = await mo_collection.find_one(sort=[("mo_number", -1)])
    if not last or "mo_number" not in last:
        return "MO-0001"
    try:
        last_num = int(last["mo_number"].split("-")[1])
    except (IndexError, ValueError):
        last_num = await mo_collection.count_documents({})
    return f"MO-{last_num + 1:04d}"


def calculate_required_materials(components: list, quantity: float) -> list:
    """Core Phase 1 logic: multiply each BOM component quantity by the MO quantity."""
    required = []
    for comp in components:
        required.append(
            {
                "product_id": comp["product_id"],
                "product_name": comp.get("product_name"),
                "unit": comp.get("unit"),
                "per_unit_quantity": comp["quantity"],
                "required_quantity": round(comp["quantity"] * quantity, 4),
            }
        )
    return required


@router.get("")
async def list_mos(
    search: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    assignee: Optional[str] = Query(None),
    current_user: dict = Depends(get_current_user),
):
    query = {}
    if search:
        query["$or"] = [
            {"mo_number": {"$regex": search, "$options": "i"}},
            {"product_name": {"$regex": search, "$options": "i"}},
        ]
    if status:
        query["status"] = status
    if assignee:
        query["assignee"] = {"$regex": assignee, "$options": "i"}

    cursor = mo_collection.find(query).sort("created_at", -1)
    mos = [doc_to_out(m) async for m in cursor]
    return mos


@router.get("/{mo_id}")
async def get_mo(mo_id: str, current_user: dict = Depends(get_current_user)):
    mo = await mo_collection.find_one({"_id": to_oid(mo_id)})
    if not mo:
        raise HTTPException(status_code=404, detail="Manufacturing Order not found")
    return doc_to_out(mo)


@router.post("", status_code=201)
async def create_mo(
    payload: MOCreate,
    current_user: dict = Depends(require_roles("Admin", "Manufacturing Manager")),
):
    product = await products_collection.find_one({"_id": to_oid(payload.product_id)})
    if not product:
        raise HTTPException(status_code=400, detail="Referenced product does not exist")

    bom = await boms_collection.find_one({"_id": to_oid(payload.bom_id)})
    if not bom:
        raise HTTPException(status_code=400, detail="Referenced BOM does not exist")

    doc = payload.model_dump()
    doc["mo_number"] = payload.mo_number or await _next_mo_number()
    doc["product_name"] = product["name"]
    doc["status"] = payload.status.value
    doc["required_materials"] = calculate_required_materials(bom.get("components", []), payload.quantity)
    doc["operations"] = bom.get("operations", [])
    doc["created_at"] = now_iso()
    doc["updated_at"] = now_iso()

    existing = await mo_collection.find_one({"mo_number": doc["mo_number"]})
    if existing:
        raise HTTPException(status_code=400, detail="An MO with this number already exists")

    result = await mo_collection.insert_one(doc)
    doc["_id"] = result.inserted_id
    return doc_to_out(doc)


@router.put("/{mo_id}")
async def update_mo(
    mo_id: str,
    payload: MOUpdate,
    current_user: dict = Depends(require_roles("Admin", "Manufacturing Manager")),
):
    existing = await mo_collection.find_one({"_id": to_oid(mo_id)})
    if not existing:
        raise HTTPException(status_code=404, detail="Manufacturing Order not found")

    update_data = {k: v for k, v in payload.model_dump(exclude_unset=True).items() if v is not None}

    if "status" in update_data and hasattr(update_data["status"], "value"):
        update_data["status"] = update_data["status"].value

    # Recalculate required materials if quantity or BOM changed
    new_quantity = update_data.get("quantity", existing["quantity"])
    new_bom_id = update_data.get("bom_id", existing["bom_id"])
    if "quantity" in update_data or "bom_id" in update_data:
        bom = await boms_collection.find_one({"_id": to_oid(new_bom_id)})
        if not bom:
            raise HTTPException(status_code=400, detail="Referenced BOM does not exist")
        update_data["required_materials"] = calculate_required_materials(bom.get("components", []), new_quantity)
        update_data["operations"] = bom.get("operations", [])

    if "product_id" in update_data:
        product = await products_collection.find_one({"_id": to_oid(update_data["product_id"])})
        if not product:
            raise HTTPException(status_code=400, detail="Referenced product does not exist")
        update_data["product_name"] = product["name"]

    update_data["updated_at"] = now_iso()
    await mo_collection.update_one({"_id": to_oid(mo_id)}, {"$set": update_data})
    updated = await mo_collection.find_one({"_id": to_oid(mo_id)})
    return doc_to_out(updated)


@router.delete("/{mo_id}")
async def delete_mo(
    mo_id: str,
    current_user: dict = Depends(require_roles("Admin", "Manufacturing Manager")),
):
    result = await mo_collection.delete_one({"_id": to_oid(mo_id)})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Manufacturing Order not found")
    return {"message": "Manufacturing Order deleted successfully"}
