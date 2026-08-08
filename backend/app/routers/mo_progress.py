"""MO production progress (Phase 2) — per-operation work order status aggregation."""
from fastapi import APIRouter, Depends
from typing import List, Optional

from ..database import work_orders_collection, mo_collection
from ..auth import get_current_user
from ..utils import doc_to_out, to_oid

router = APIRouter(prefix="/api/mo-progress", tags=["MO Progress"])


@router.get("/{mo_id}")
async def mo_progress(mo_id: str, current_user: dict = Depends(get_current_user)):
    """Return per-operation progress plus overall production progress for an MO."""
    mo = await mo_collection.find_one({"_id": to_oid(mo_id)})
    if not mo:
        return {"error": "MO not found"}

    operations = mo.get("operations") or []
    wo_cursor = work_orders_collection.find({"mo_id": mo_id}).sort("operation_sequence", 1)
    wos = [doc_to_out(wo) async for wo in wo_cursor]
    wo_by_seq = {wo.get("operation_sequence"): wo for wo in wos}

    steps: List[dict] = []
    done = 0
    for op in sorted(operations, key=lambda o: o.get("sequence", 1)):
        wo = wo_by_seq.get(op.get("sequence"))
        if wo:
            steps.append(
                {
                    "operation": wo.get("operation_name", op.get("name")),
                    "status": wo.get("status"),
                    "operator": wo.get("operator_name"),
                    "work_center": wo.get("work_center_name"),
                    "quantity_produced": wo.get("quantity_produced"),
                    "quantity_rejected": wo.get("quantity_rejected"),
                }
            )
            if wo.get("status") == "Completed":
                done += 1
        else:
            steps.append({"operation": op.get("name"), "status": "Not Generated", "operator": None, "work_center": None})

    total = len(operations) or 1
    progress = round(done / total * 100, 1)
    return {
        "mo_id": mo_id,
        "mo_number": mo.get("mo_number"),
        "mo_status": mo.get("status"),
        "progress": progress,
        "completed_operations": done,
        "total_operations": len(operations),
        "steps": steps,
    }


@router.get("/all/summary")
async def all_mos_summary(current_user: dict = Depends(get_current_user)):
    """Compact progress summary for every MO (used by dashboard)."""
    mos = await mo_collection.find({}).to_list(length=1000)
    summary = []
    for mo in mos:
        done = await work_orders_collection.count_documents(
            {"mo_id": str(mo["_id"]), "status": "Completed"}
        )
        total_ops = len(mo.get("operations") or [])
        total = total_ops or 1
        summary.append(
            {
                "mo_id": str(mo["_id"]),
                "mo_number": mo.get("mo_number"),
                "product_name": mo.get("product_name"),
                "mo_status": mo.get("status"),
                "progress": round(done / total * 100, 1) if total_ops > 0 else 0,
            }
        )
    return summary
