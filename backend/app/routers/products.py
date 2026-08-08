from typing import Optional
from fastapi import APIRouter, HTTPException, Depends, Query

from ..database import products_collection
from ..models import ProductCreate, ProductUpdate
from ..auth import get_current_user, require_roles
from ..utils import doc_to_out, to_oid, now_iso

router = APIRouter(prefix="/api/products", tags=["Products"])


@router.get("")
async def list_products(
    search: Optional[str] = Query(None),
    type: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    current_user: dict = Depends(get_current_user),
):
    query = {}
    if search:
        query["$or"] = [
            {"name": {"$regex": search, "$options": "i"}},
            {"sku": {"$regex": search, "$options": "i"}},
        ]
    if type:
        query["type"] = type
    if status:
        query["status"] = status
    if category:
        query["category"] = category

    cursor = products_collection.find(query).sort("name", 1)
    products = [doc_to_out(p) async for p in cursor]
    return products


@router.get("/{product_id}")
async def get_product(product_id: str, current_user: dict = Depends(get_current_user)):
    product = await products_collection.find_one({"_id": to_oid(product_id)})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    return doc_to_out(product)


@router.post("", status_code=201)
async def create_product(
    payload: ProductCreate,
    current_user: dict = Depends(require_roles("Admin", "Manufacturing Manager", "Inventory Manager")),
):
    existing = await products_collection.find_one({"sku": payload.sku})
    if existing:
        raise HTTPException(status_code=400, detail="A product with this SKU already exists")

    doc = payload.model_dump()
    doc["type"] = payload.type.value
    doc["status"] = payload.status.value
    doc["created_at"] = now_iso()
    doc["updated_at"] = now_iso()
    result = await products_collection.insert_one(doc)
    doc["_id"] = result.inserted_id
    return doc_to_out(doc)


@router.put("/{product_id}")
async def update_product(
    product_id: str,
    payload: ProductUpdate,
    current_user: dict = Depends(require_roles("Admin", "Manufacturing Manager", "Inventory Manager")),
):
    existing = await products_collection.find_one({"_id": to_oid(product_id)})
    if not existing:
        raise HTTPException(status_code=404, detail="Product not found")

    update_data = {k: v for k, v in payload.model_dump(exclude_unset=True).items() if v is not None}
    for enum_field in ("type", "status"):
        if enum_field in update_data and hasattr(update_data[enum_field], "value"):
            update_data[enum_field] = update_data[enum_field].value
    update_data["updated_at"] = now_iso()

    await products_collection.update_one({"_id": to_oid(product_id)}, {"$set": update_data})
    updated = await products_collection.find_one({"_id": to_oid(product_id)})
    return doc_to_out(updated)


@router.delete("/{product_id}")
async def delete_product(
    product_id: str,
    current_user: dict = Depends(require_roles("Admin", "Manufacturing Manager", "Inventory Manager")),
):
    result = await products_collection.delete_one({"_id": to_oid(product_id)})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Product not found")
    return {"message": "Product deleted successfully"}
