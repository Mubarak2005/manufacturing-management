from typing import Optional
from fastapi import APIRouter, HTTPException, Depends, Query

from ..database import stock_movements_collection, products_collection
from ..models import StockMovementCreate
from ..auth import get_current_user, require_roles
from ..utils import doc_to_out, to_oid, now_iso

router = APIRouter(prefix="/api/stock", tags=["Stock Ledger"])


@router.get("/current")
async def current_stock(
    search: Optional[str] = Query(None),
    current_user: dict = Depends(get_current_user),
):
    """Current stock levels, sourced directly from the products collection."""
    query = {}
    if search:
        query["name"] = {"$regex": search, "$options": "i"}
    cursor = products_collection.find(query).sort("name", 1)
    products = []
    async for p in cursor:
        products.append(
            {
                "product_id": str(p["_id"]),
                "name": p["name"],
                "sku": p["sku"],
                "available_quantity": p.get("current_stock", 0),
                "unit": p.get("unit"),
                "minimum_stock": p.get("minimum_stock", 0),
                "low_stock": p.get("current_stock", 0) <= p.get("minimum_stock", 0),
            }
        )
    return products


@router.get("/movements")
async def list_movements(
    product_id: Optional[str] = Query(None),
    movement_type: Optional[str] = Query(None),
    current_user: dict = Depends(get_current_user),
):
    query = {}
    if product_id:
        query["product_id"] = product_id
    if movement_type:
        query["movement_type"] = movement_type
    cursor = stock_movements_collection.find(query).sort("date", -1)
    movements = [doc_to_out(m) async for m in cursor]
    return movements


@router.post("/movements", status_code=201)
async def create_movement(
    payload: StockMovementCreate,
    current_user: dict = Depends(require_roles("Admin", "Inventory Manager", "Manufacturing Manager")),
):
    product = await products_collection.find_one({"_id": to_oid(payload.product_id)})
    if not product:
        raise HTTPException(status_code=400, detail="Referenced product does not exist")

    current = product.get("current_stock", 0)
    if payload.movement_type.value == "Stock In":
        new_balance = current + payload.quantity
    elif payload.movement_type.value == "Stock Out":
        if payload.quantity > current:
            raise HTTPException(status_code=400, detail="Insufficient stock for this movement")
        new_balance = current - payload.quantity
    else:  # Adjustment: quantity represents the new absolute balance
        new_balance = payload.quantity

    doc = payload.model_dump()
    doc["movement_type"] = payload.movement_type.value
    doc["product_name"] = product["name"]
    doc["date"] = payload.date or now_iso()
    doc["balance"] = new_balance
    doc["created_at"] = now_iso()

    result = await stock_movements_collection.insert_one(doc)
    doc["_id"] = result.inserted_id

    await products_collection.update_one(
        {"_id": to_oid(payload.product_id)},
        {"$set": {"current_stock": new_balance, "updated_at": now_iso()}},
    )

    return doc_to_out(doc)
