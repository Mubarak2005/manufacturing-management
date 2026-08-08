"""Work Orders router (Phase 2).

Work Orders are generated from the operations defined in an MO's BOM.
Execution actions: start / pause / resume / complete.
On completion of the last operation of an MO, inventory is integrated:
  - stock_out movements for every required material (consuming the MO's required quantities)
  - stock_in movement for the finished product
"""
from typing import Optional, List
from datetime import datetime, timedelta

from fastapi import APIRouter, HTTPException, Depends, Query

from ..database import (
    work_orders_collection,
    mo_collection,
    products_collection,
    users_collection,
    work_centers_collection,
    stock_movements_collection,
    production_records_collection,
)
from ..models import WOCreate, WOUpdate
from ..auth import get_current_user, require_roles
from ..utils import doc_to_out, to_oid, now_iso

router = APIRouter(prefix="/api/work-orders", tags=["Work Orders"])


async def _next_wo_number() -> str:
    last = await work_orders_collection.find_one(sort=[("wo_number", -1)])
    if not last or "wo_number" not in last:
        return "WO-0001"
    try:
        last_num = int(last["wo_number"].split("-")[1])
    except (IndexError, ValueError):
        last_num = await work_orders_collection.count_documents({})
    return f"WO-{last_num + 1:04d}"


def _actionable_status(current: str, action: str) -> str:
    """Return the new status for a lifecycle action, or raise."""
    if action == "start":
        if current not in ("Pending", "Paused"):
            raise HTTPException(status_code=400, detail=f"Cannot start a work order in status '{current}'")
        return "In Progress"
    if action == "pause":
        if current != "In Progress":
            raise HTTPException(status_code=400, detail="Only work orders in progress can be paused")
        return "Paused"
    if action == "resume":
        if current != "Paused":
            raise HTTPException(status_code=400, detail="Only paused work orders can be resumed")
        return "In Progress"
    if action == "complete":
        if current not in ("In Progress", "Paused"):
            raise HTTPException(status_code=400, detail=f"Cannot complete a work order in status '{current}'")
        return "Completed"
    raise HTTPException(status_code=400, detail=f"Unknown action: {action}")


def _compute_actual_duration(started_at: str, ended_at: str, paused_seconds: List[dict]) -> float:
    """Actual minutes = (end - start) minus all pause windows."""
    start = datetime.fromisoformat(started_at)
    end = datetime.fromisoformat(ended_at)
    total = (end - start).total_seconds() / 60.0
    paused_total = 0.0
    for window in paused_seconds or []:
        pa, rs = datetime.fromisoformat(window["paused_at"]), datetime.fromisoformat(window["resumed_at"])
        paused_total += (rs - pa).total_seconds() / 60.0
    return round(total - paused_total, 1)


@router.get("")
async def list_work_orders(
    search: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    operator_id: Optional[str] = Query(None),
    work_center_id: Optional[str] = Query(None),
    current_user: dict = Depends(get_current_user),
):
    query = {}
    if search:
        query["$or"] = [
            {"wo_number": {"$regex": search, "$options": "i"}},
            {"mo_number": {"$regex": search, "$options": "i"}},
            {"product_name": {"$regex": search, "$options": "i"}},
            {"operation_name": {"$regex": search, "$options": "i"}},
            {"operator_name": {"$regex": search, "$options": "i"}},
        ]
    if status:
        query["status"] = status
    if operator_id:
        query["operator_id"] = operator_id
    if work_center_id:
        query["work_center_id"] = work_center_id
    if current_user["role"] == "Operator":
        query["operator_id"] = str(current_user["id"])
    cursor = work_orders_collection.find(query).sort("created_at", -1)
    return [doc_to_out(wo) async for wo in cursor]


@router.get("/{wo_id}")
async def get_work_order(wo_id: str, current_user: dict = Depends(get_current_user)):
    wo = await work_orders_collection.find_one({"_id": to_oid(wo_id)})
    if not wo:
        raise HTTPException(status_code=404, detail="Work Order not found")
    if current_user["role"] == "Operator" and str(wo.get("operator_id")) != str(current_user["id"]):
        raise HTTPException(status_code=404, detail="Work Order not found")
    return doc_to_out(wo)


@router.post("/generate/{mo_id}", status_code=201)
async def generate_work_orders(
    mo_id: str,
    current_user: dict = Depends(require_roles("Admin", "Manufacturing Manager")),
):
    """Generate one Work Order per BOM operation for the given Manufacturing Order."""
    mo = await mo_collection.find_one({"_id": to_oid(mo_id)})
    if not mo:
        raise HTTPException(status_code=404, detail="Manufacturing Order not found")

    operations = mo.get("operations") or []
    if not operations:
        raise HTTPException(status_code=400, detail="This MO has no operations to generate work orders from")

    if mo.get("status") == "Done":
        raise HTTPException(status_code=400, detail="Cannot generate work orders for a completed MO")

    existing = await work_orders_collection.count_documents({"mo_id": mo_id})
    if existing > 0:
        raise HTTPException(status_code=400, detail="Work Orders already exist for this MO")

    created = []
    ops = sorted(operations, key=lambda o: o.get("sequence", 1))
    for idx, op in enumerate(ops, start=1):
        doc = {
            "wo_number": await _next_wo_number(),
            "mo_id": mo_id,
            "mo_number": mo.get("mo_number"),
            "product_id": mo["product_id"],
            "product_name": mo.get("product_name"),
            "operation_name": op.get("name", f"Operation {idx}"),
            "operation_sequence": idx,
            "planned_duration_minutes": op.get("duration_minutes", 0),
            "operator_id": None,
            "operator_name": None,
            "work_center_id": None,
            "work_center_name": None,
            "quantity_produced": 0,
            "quantity_rejected": 0,
            "notes": None,
            "status": "Pending",
            "started_at": None,
            "ended_at": None,
            "actual_duration_minutes": 0,
            "paused_windows": [],
            "created_at": now_iso(),
            "updated_at": now_iso(),
        }
        result = await work_orders_collection.insert_one(doc)
        doc["_id"] = result.inserted_id
        created.append(doc_to_out(doc))
    return {"message": f"Generated {len(created)} work orders", "work_orders": created}


@router.post("/{wo_id}/assign", status_code=200)
async def assign_work_order(
    wo_id: str,
    payload: dict,
    current_user: dict = Depends(require_roles("Admin", "Manufacturing Manager")),
):
    """Assign operator and/or work center. Payload: {operator_id?, work_center_id?}"""
    wo = await work_orders_collection.find_one({"_id": to_oid(wo_id)})
    if not wo:
        raise HTTPException(status_code=404, detail="Work Order not found")

    update = {"updated_at": now_iso()}
    operator_id = payload.get("operator_id")
    work_center_id = payload.get("work_center_id")

    if operator_id is not None:
        user = await users_collection.find_one({"_id": to_oid(operator_id)})
        if not user:
            raise HTTPException(status_code=400, detail="Operator not found")
        update["operator_id"] = operator_id
        update["operator_name"] = user["name"]

    if work_center_id is not None:
        wc = await work_centers_collection.find_one({"_id": to_oid(work_center_id)})
        if not wc:
            raise HTTPException(status_code=400, detail="Work Center not found")
        update["work_center_id"] = work_center_id
        update["work_center_name"] = wc["name"]

    await work_orders_collection.update_one({"_id": to_oid(wo_id)}, {"$set": update})
    return doc_to_out(await work_orders_collection.find_one({"_id": to_oid(wo_id)}))


@router.post("/{wo_id}/{action}", status_code=200)
async def lifecycle_action(
    wo_id: str,
    action: str,
    payload: Optional[dict] = None,
    current_user: dict = Depends(get_current_user),
):
    """Execute start / pause / resume / complete on a work order.

    On `complete` the operator may provide quantity_produced, quantity_rejected, notes.
    When the last operation of the MO is completed, inventory is integrated
    (material consumption + finished goods receipt).
    """
    wo = await work_orders_collection.find_one({"_id": to_oid(wo_id)})
    if not wo:
        raise HTTPException(status_code=404, detail="Work Order not found")

    # Operators may act only on their own assigned work orders
    if current_user["role"] == "Operator":
        if wo.get("operator_id") != str(current_user["id"]):
            raise HTTPException(status_code=403, detail="This work order is not assigned to you")

    if action == "complete":
        payload = payload or {}
        qty_produced = float(payload.get("quantity_produced", wo.get("quantity_produced", 0)))
        qty_rejected = float(payload.get("quantity_rejected", wo.get("quantity_rejected", 0)))
        if qty_produced < 0 or qty_rejected < 0:
            raise HTTPException(status_code=400, detail="Quantities cannot be negative")
    else:
        qty_produced, qty_rejected = wo.get("quantity_produced", 0), wo.get("quantity_rejected", 0)

    new_status = _actionable_status(wo["status"], action)
    now = now_iso()
    update: dict = {"updated_at": now, "status": new_status}

    if action == "start":
        update["started_at"] = now
        update["paused_windows"] = wo.get("paused_windows", [])
    elif action == "pause":
        paused_windows = wo.get("paused_windows", [])
        paused_windows.append({"paused_at": now})
        update["paused_windows"] = paused_windows
    elif action == "resume":
        paused_windows = wo.get("paused_windows", [])
        if paused_windows and paused_windows[-1].get("resumed_at") is None:
            paused_windows[-1]["resumed_at"] = now
        update["paused_windows"] = paused_windows
    elif action == "complete":
        ended_at = now
        update["ended_at"] = ended_at
        update["quantity_produced"] = qty_produced
        update["quantity_rejected"] = qty_rejected
        if payload.get("notes") is not None:
            update["notes"] = payload["notes"]
        started_at = wo.get("started_at") or now
        update["actual_duration_minutes"] = _compute_actual_duration(
            started_at, ended_at, wo.get("paused_windows", [])
        )
        # Store the production record
        record = {
            "mo_id": wo["mo_id"],
            "mo_number": wo.get("mo_number"),
            "wo_id": wo_id,
            "wo_number": wo.get("wo_number"),
            "operation_name": wo.get("operation_name"),
            "operator_id": wo.get("operator_id"),
            "operator_name": wo.get("operator_name"),
            "work_center_id": wo.get("work_center_id"),
            "work_center_name": wo.get("work_center_name"),
            "started_at": wo.get("started_at") or now,
            "ended_at": ended_at,
            "actual_duration_minutes": update["actual_duration_minutes"],
            "quantity_produced": qty_produced,
            "quantity_rejected": qty_rejected,
            "notes": payload.get("notes"),
            "created_at": now,
        }
        await production_records_collection.insert_one(record)

    await work_orders_collection.update_one({"_id": to_oid(wo_id)}, {"$set": update})
    result = doc_to_out(await work_orders_collection.find_one({"_id": to_oid(wo_id)}))

    if action == "complete":
        await _maybe_integrate_inventory(wo["mo_id"])
    return result


async def _consume_materials(mo: dict):
    """Create Stock Out movements for the MO's required materials."""
    for material in mo.get("required_materials", []):
        product = await products_collection.find_one({"_id": to_oid(material["product_id"])})
        if not product:
            continue
        current = product.get("current_stock", 0)
        required = float(material.get("required_quantity", 0))
        if required <= 0:
            continue
        new_balance = current - required
        movement = {
            "product_id": material["product_id"],
            "product_name": material.get("product_name"),
            "movement_type": "Stock Out",
            "quantity": required,
            "reference": mo.get("mo_number"),
            "notes": f"Auto-consumed on MO completion: {material.get('product_name')} x {required}",
            "date": now_iso(),
            "balance": new_balance,
            "created_at": now_iso(),
        }
        await stock_movements_collection.insert_one(movement)
        await products_collection.update_one(
            {"_id": to_oid(material["product_id"])},
            {"$set": {"current_stock": new_balance, "updated_at": now_iso()}},
        )


async def _receipt_finished_goods(mo: dict):
    """Create a Stock In movement for the finished quantity."""
    product = await products_collection.find_one({"_id": to_oid(mo["product_id"])})
    if not product:
        return
    qty = float(mo.get("quantity", 0))
    if qty <= 0:
        return
    current = product.get("current_stock", 0)
    new_balance = current + qty
    movement = {
        "product_id": str(mo["product_id"]),
        "product_name": mo.get("product_name"),
        "movement_type": "Stock In",
        "quantity": qty,
        "reference": mo.get("mo_number"),
        "notes": f"Auto-receipt on MO completion: finished goods x {qty}",
        "date": now_iso(),
        "balance": new_balance,
        "created_at": now_iso(),
    }
    await stock_movements_collection.insert_one(movement)
    await products_collection.update_one(
        {"_id": to_oid(mo["product_id"])},
        {"$set": {"current_stock": new_balance, "updated_at": now_iso()}},
    )


async def _maybe_integrate_inventory(mo_id: str):
    """If all work orders of the MO are completed, consume materials and receive finished goods."""
    remaining = await work_orders_collection.count_documents({"mo_id": mo_id, "status": {"$ne": "Completed"}})
    if remaining > 0:
        return
    mo = await mo_collection.find_one({"_id": to_oid(mo_id)})
    if not mo or mo.get("status") == "Done":
        return
    # Idempotency guard: skip if a consumption movement for this MO already exists
    existing = await stock_movements_collection.find_one({
        "reference": mo.get("mo_number"), "movement_type": "Stock Out"
    })
    if existing:
        return
    await _consume_materials(mo)
    await _receipt_finished_goods(mo)
    await mo_collection.update_one({"_id": to_oid(mo_id)}, {"$set": {"status": "Done", "updated_at": now_iso()}})


@router.put("/{wo_id}", status_code=200)
async def update_work_order(
    wo_id: str,
    payload: WOUpdate,
    current_user: dict = Depends(require_roles("Admin", "Manufacturing Manager")),
):
    wo = await work_orders_collection.find_one({"_id": to_oid(wo_id)})
    if not wo:
        raise HTTPException(status_code=404, detail="Work Order not found")

    update_data = {k: v for k, v in payload.model_dump(exclude_unset=True).items() if v is not None}
    if "status" in update_data and hasattr(update_data["status"], "value"):
        update_data["status"] = update_data["status"].value

    if "operator_id" in update_data:
        user = await users_collection.find_one({"_id": to_oid(update_data["operator_id"])})
        if not user:
            raise HTTPException(status_code=400, detail="Operator not found")
        update_data["operator_name"] = user["name"]
    if "work_center_id" in update_data:
        wc = await work_centers_collection.find_one({"_id": to_oid(update_data["work_center_id"])})
        if not wc:
            raise HTTPException(status_code=400, detail="Work Center not found")
        update_data["work_center_name"] = wc["name"]

    update_data["updated_at"] = now_iso()
    await work_orders_collection.update_one({"_id": to_oid(wo_id)}, {"$set": update_data})
    return doc_to_out(await work_orders_collection.find_one({"_id": to_oid(wo_id)}))


@router.delete("/{wo_id}", status_code=200)
async def delete_work_order(
    wo_id: str,
    current_user: dict = Depends(require_roles("Admin", "Manufacturing Manager")),
):
    wo = await work_orders_collection.find_one({"_id": to_oid(wo_id)})
    if not wo:
        raise HTTPException(status_code=404, detail="Work Order not found")
    if wo["status"] == "In Progress":
        raise HTTPException(status_code=400, detail="Cannot delete a work order that is in progress")
    if wo["status"] == "Completed":
        raise HTTPException(status_code=400, detail="Cannot delete a completed work order")
    await work_orders_collection.delete_one({"_id": to_oid(wo_id)})
    return {"message": "Work Order deleted successfully"}
