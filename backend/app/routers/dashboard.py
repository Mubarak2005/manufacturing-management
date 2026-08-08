from fastapi import APIRouter, Depends
from datetime import datetime, timedelta

from ..database import (
    mo_collection,
    products_collection,
    work_orders_collection,
    work_centers_collection,
    production_records_collection,
    users_collection,
)
from ..auth import get_current_user
from ..utils import to_oid

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get("/kpis")
async def get_kpis(current_user: dict = Depends(get_current_user)):
    total = await mo_collection.count_documents({})
    planned = await mo_collection.count_documents({"status": "Planned"})
    in_progress = await mo_collection.count_documents({"status": "In Progress"})
    done = await mo_collection.count_documents({"status": "Done"})
    canceled = await mo_collection.count_documents({"status": "Canceled"})

    low_stock_count = 0
    async for p in products_collection.find({}):
        if p.get("current_stock", 0) <= p.get("minimum_stock", 0):
            low_stock_count += 1

    return {
        "total_mos": total,
        "planned": planned,
        "in_progress": in_progress,
        "done": done,
        "canceled": canceled,
        "low_stock": low_stock_count,
    }


@router.get("/phase2")
async def get_phase2_kpis(current_user: dict = Depends(get_current_user)):
    """Phase 2 production KPIs."""
    total_wos = await work_orders_collection.count_documents({})
    pending = await work_orders_collection.count_documents({"status": "Pending"})
    in_progress = await work_orders_collection.count_documents({"status": "In Progress"})
    paused = await work_orders_collection.count_documents({"status": "Paused"})
    completed = await work_orders_collection.count_documents({"status": "Completed"})

    # Delayed: in-progress WOs whose MO deadline has passed
    now_iso = datetime.utcnow().isoformat()
    delayed = 0
    async for wo in work_orders_collection.find({"status": {"$in": ["In Progress", "Pending", "Paused"]}}):
        mo = await mo_collection.find_one({"_id": to_oid(wo["mo_id"])})
        if mo and mo.get("deadline") and mo["deadline"] < now_iso[:10]:
            delayed += 1

    # Today's production: sum of quantity_produced on records completed today (UTC)
    today_start = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0).isoformat()
    today_end = (datetime.utcnow() + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0).isoformat()
    todays_qty = 0
    todays_records = 0
    async for rec in production_records_collection.find(
        {"ended_at": {"$gte": today_start, "$lt": today_end}}
    ):
        todays_records += 1
        todays_qty += float(rec.get("quantity_produced", 0) or 0)

    # Work center availability
    wc_summary = []
    async for wc in work_centers_collection.find({}):
        wc_summary.append({
            "id": str(wc["_id"]),
            "name": wc["name"],
            "code": wc["code"],
            "type": wc["type"],
            "status": wc.get("status", "Available"),
        })

    # Operator workload: open WO counts per assigned operator (operators + any assigned user)
    workload = []
    async for u in users_collection.find({}).sort("name", 1):
        uid = str(u["_id"])
        active = await work_orders_collection.count_documents(
            {"operator_id": uid, "status": {"$in": ["Pending", "In Progress", "Paused"]}}
        )
        completed_wo = await work_orders_collection.count_documents(
            {"operator_id": uid, "status": "Completed"}
        )
        workload.append({
            "id": uid,
            "name": u["name"],
            "role": u.get("role"),
            "active_work_orders": active,
            "completed_work_orders": completed_wo,
        })
    workload = [w for w in workload if w["active_work_orders"] > 0 or w["completed_work_orders"] > 0]

    # Weekly production (last 7 days) for a chart: records grouped by date
    weekly = []
    for i in range(6, -1, -1):
        day_start = (datetime.utcnow() - timedelta(days=i)).replace(hour=0, minute=0, second=0, microsecond=0)
        day_end = day_start + timedelta(days=1)
        qty = 0
        async for rec in production_records_collection.find(
            {"ended_at": {"$gte": day_start.isoformat(), "$lt": day_end.isoformat()}}
        ):
            qty += float(rec.get("quantity_produced", 0) or 0)
        weekly.append({"date": day_start.strftime("%b %d"), "quantity": qty})

    return {
        "total_work_orders": total_wos,
        "pending": pending,
        "in_progress": in_progress,
        "paused": paused,
        "completed": completed,
        "delayed": delayed,
        "todays_production": {"records": todays_records, "quantity": todays_qty},
        "work_centers": wc_summary,
        "operator_workload": workload,
        "weekly_production": weekly,
    }
