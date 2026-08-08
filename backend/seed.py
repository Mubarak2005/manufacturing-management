"""
Seed script for the Manufacturing ERP (Phase 1).
Run with:  python seed.py
This clears existing data in the relevant collections and inserts realistic demo data
so the app (dashboard, products, BOM, MOs, stock ledger) works immediately.
"""
import asyncio
import os
import sys
from datetime import datetime, timedelta

sys.path.append(os.path.dirname(__file__))

from app.database import (
    users_collection,
    products_collection,
    boms_collection,
    mo_collection,
    stock_movements_collection,
    ensure_indexes,
)
from app.auth import hash_password


def now_iso():
    return datetime.utcnow().isoformat()


async def seed():
    print("Clearing existing collections...")
    await users_collection.delete_many({})
    await products_collection.delete_many({})
    await boms_collection.delete_many({})
    await mo_collection.delete_many({})
    await stock_movements_collection.delete_many({})

    await ensure_indexes()

    # ---------------- Users ----------------
    print("Seeding users...")
    users = [
        {"name": "Admin User", "email": "admin@erp.com", "password_hash": hash_password("Admin@123"), "role": "Admin", "email_verified": True, "created_at": now_iso()},
        {"name": "Priya Sharma", "email": "manager@erp.com", "password_hash": hash_password("Manager@123"), "role": "Manufacturing Manager", "email_verified": True, "created_at": now_iso()},
        {"name": "Rahul Verma", "email": "inventory@erp.com", "password_hash": hash_password("Inventory@123"), "role": "Inventory Manager", "email_verified": True, "created_at": now_iso()},
        {"name": "Amit Kumar", "email": "operator@erp.com", "password_hash": hash_password("Operator@123"), "role": "Operator", "email_verified": True, "created_at": now_iso()},
    ]
    await users_collection.insert_many(users)

    # ---------------- Products ----------------
    print("Seeding products...")
    products = [
        {"name": "Wooden Table", "sku": "FG-TABLE-01", "type": "Finished Good", "unit": "pcs", "category": "Furniture", "sales_price": 8500, "cost_price": 5200, "current_stock": 12, "minimum_stock": 5, "status": "Active"},
        {"name": "Wooden Chair", "sku": "FG-CHAIR-01", "type": "Finished Good", "unit": "pcs", "category": "Furniture", "sales_price": 2200, "cost_price": 1300, "current_stock": 30, "minimum_stock": 10, "status": "Active"},
        {"name": "Office Chair", "sku": "FG-CHAIR-02", "type": "Finished Good", "unit": "pcs", "category": "Furniture", "sales_price": 4500, "cost_price": 2800, "current_stock": 8, "minimum_stock": 10, "status": "Active"},
        {"name": "Sofa", "sku": "FG-SOFA-01", "type": "Finished Good", "unit": "pcs", "category": "Furniture", "sales_price": 24000, "cost_price": 15500, "current_stock": 4, "minimum_stock": 3, "status": "Active"},
        {"name": "Wooden Legs", "sku": "RM-LEG-01", "type": "Raw Material", "unit": "pcs", "category": "Wood Components", "sales_price": 0, "cost_price": 150, "current_stock": 320, "minimum_stock": 100, "status": "Active"},
        {"name": "Wooden Top", "sku": "RM-TOP-01", "type": "Raw Material", "unit": "pcs", "category": "Wood Components", "sales_price": 0, "cost_price": 1800, "current_stock": 40, "minimum_stock": 15, "status": "Active"},
        {"name": "Screws", "sku": "RM-SCR-01", "type": "Raw Material", "unit": "box", "category": "Hardware", "sales_price": 0, "cost_price": 2, "current_stock": 5000, "minimum_stock": 1000, "status": "Active"},
        {"name": "Varnish", "sku": "RM-VAR-01", "type": "Raw Material", "unit": "bottle", "category": "Finishing", "sales_price": 0, "cost_price": 320, "current_stock": 60, "minimum_stock": 20, "status": "Active"},
    ]
    for p in products:
        p["created_at"] = now_iso()
        p["updated_at"] = now_iso()
    result = await products_collection.insert_many(products)
    product_ids = {p["name"]: str(pid) for p, pid in zip(products, result.inserted_ids)}

    # ---------------- BOMs ----------------
    print("Seeding BOMs...")

    def comp(name, qty):
        return {"product_id": product_ids[name], "product_name": name, "quantity": qty, "unit": None}

    boms = [
        {
            "product_id": product_ids["Wooden Table"],
            "product_name": "Wooden Table",
            "name": "Wooden Table BOM",
            "version": "1.0",
            "components": [comp("Wooden Legs", 4), comp("Wooden Top", 1), comp("Screws", 12), comp("Varnish", 1)],
            "operations": [
                {"name": "Assembly", "duration_minutes": 60, "sequence": 1},
                {"name": "Painting", "duration_minutes": 30, "sequence": 2},
                {"name": "Packing", "duration_minutes": 20, "sequence": 3},
            ],
            "status": "Active",
            "notes": "Standard 4-legged wooden dining table.",
        },
        {
            "product_id": product_ids["Wooden Chair"],
            "product_name": "Wooden Chair",
            "name": "Wooden Chair BOM",
            "version": "1.0",
            "components": [comp("Wooden Legs", 4), comp("Screws", 8), comp("Varnish", 1)],
            "operations": [
                {"name": "Assembly", "duration_minutes": 40, "sequence": 1},
                {"name": "Painting", "duration_minutes": 20, "sequence": 2},
                {"name": "Packing", "duration_minutes": 10, "sequence": 3},
            ],
            "status": "Active",
            "notes": "Standard wooden dining chair.",
        },
        {
            "product_id": product_ids["Office Chair"],
            "product_name": "Office Chair",
            "name": "Office Chair BOM",
            "version": "1.0",
            "components": [comp("Screws", 20), comp("Varnish", 1)],
            "operations": [
                {"name": "Assembly", "duration_minutes": 50, "sequence": 1},
                {"name": "Packing", "duration_minutes": 15, "sequence": 2},
            ],
            "status": "Active",
            "notes": "Ergonomic office chair, mixed materials.",
        },
        {
            "product_id": product_ids["Sofa"],
            "product_name": "Sofa",
            "name": "Sofa BOM",
            "version": "1.0",
            "components": [comp("Wooden Legs", 6), comp("Screws", 24), comp("Varnish", 2)],
            "operations": [
                {"name": "Assembly", "duration_minutes": 120, "sequence": 1},
                {"name": "Painting", "duration_minutes": 45, "sequence": 2},
                {"name": "Packing", "duration_minutes": 30, "sequence": 3},
            ],
            "status": "Active",
            "notes": "3-seater upholstered sofa with wooden frame.",
        },
    ]
    for b in boms:
        b["created_at"] = now_iso()
        b["updated_at"] = now_iso()
    result = await boms_collection.insert_many(boms)
    bom_ids = {b["product_name"]: str(bid) for b, bid in zip(boms, result.inserted_ids)}

    # ---------------- Manufacturing Orders ----------------
    print("Seeding manufacturing orders...")
    today = datetime.utcnow()

    def required_materials(bom_key, qty):
        bom = next(b for b in boms if b["product_name"] == bom_key)
        return [
            {
                "product_id": c["product_id"],
                "product_name": c["product_name"],
                "unit": c["unit"],
                "per_unit_quantity": c["quantity"],
                "required_quantity": round(c["quantity"] * qty, 4),
            }
            for c in bom["components"]
        ]

    mos = [
        {
            "mo_number": "MO-0001",
            "product_id": product_ids["Wooden Table"],
            "product_name": "Wooden Table",
            "quantity": 10,
            "bom_id": bom_ids["Wooden Table"],
            "start_date": (today - timedelta(days=10)).strftime("%Y-%m-%d"),
            "deadline": (today - timedelta(days=2)).strftime("%Y-%m-%d"),
            "assignee": "Amit Kumar",
            "notes": "Bulk order for retail partner.",
            "status": "Done",
            "required_materials": required_materials("Wooden Table", 10),
            "operations": next(b["operations"] for b in boms if b["product_name"] == "Wooden Table"),
        },
        {
            "mo_number": "MO-0002",
            "product_id": product_ids["Wooden Chair"],
            "product_name": "Wooden Chair",
            "quantity": 20,
            "bom_id": bom_ids["Wooden Chair"],
            "start_date": (today - timedelta(days=3)).strftime("%Y-%m-%d"),
            "deadline": (today + timedelta(days=4)).strftime("%Y-%m-%d"),
            "assignee": "Amit Kumar",
            "notes": "Matching set for MO-0001 tables.",
            "status": "In Progress",
            "required_materials": required_materials("Wooden Chair", 20),
            "operations": next(b["operations"] for b in boms if b["product_name"] == "Wooden Chair"),
        },
        {
            "mo_number": "MO-0003",
            "product_id": product_ids["Sofa"],
            "product_name": "Sofa",
            "quantity": 5,
            "bom_id": bom_ids["Sofa"],
            "start_date": (today + timedelta(days=2)).strftime("%Y-%m-%d"),
            "deadline": (today + timedelta(days=15)).strftime("%Y-%m-%d"),
            "assignee": "Priya Sharma",
            "notes": "New showroom collection.",
            "status": "Planned",
            "required_materials": required_materials("Sofa", 5),
            "operations": next(b["operations"] for b in boms if b["product_name"] == "Sofa"),
        },
        {
            "mo_number": "MO-0004",
            "product_id": product_ids["Office Chair"],
            "product_name": "Office Chair",
            "quantity": 15,
            "bom_id": bom_ids["Office Chair"],
            "start_date": (today - timedelta(days=5)).strftime("%Y-%m-%d"),
            "deadline": (today + timedelta(days=1)).strftime("%Y-%m-%d"),
            "assignee": "Rahul Verma",
            "notes": "Order canceled due to client budget cuts.",
            "status": "Canceled",
            "required_materials": required_materials("Office Chair", 15),
            "operations": next(b["operations"] for b in boms if b["product_name"] == "Office Chair"),
        },
    ]
    for m in mos:
        m["created_at"] = now_iso()
        m["updated_at"] = now_iso()
    await mo_collection.insert_many(mos)

    # ---------------- Stock Movements ----------------
    print("Seeding stock movements...")
    movements = [
        {"product_id": product_ids["Wooden Legs"], "product_name": "Wooden Legs", "movement_type": "Stock In", "quantity": 400, "reference": "PO-1001", "notes": "Initial bulk purchase", "balance": 400},
        {"product_id": product_ids["Wooden Legs"], "product_name": "Wooden Legs", "movement_type": "Stock Out", "quantity": 80, "reference": "MO-0001", "notes": "Consumed for Wooden Table production", "balance": 320},
        {"product_id": product_ids["Wooden Top"], "product_name": "Wooden Top", "movement_type": "Stock In", "quantity": 50, "reference": "PO-1002", "notes": "Initial bulk purchase", "balance": 50},
        {"product_id": product_ids["Wooden Top"], "product_name": "Wooden Top", "movement_type": "Stock Out", "quantity": 10, "reference": "MO-0001", "notes": "Consumed for Wooden Table production", "balance": 40},
        {"product_id": product_ids["Screws"], "product_name": "Screws", "movement_type": "Stock In", "quantity": 5000, "reference": "PO-1003", "notes": "Initial bulk purchase", "balance": 5000},
        {"product_id": product_ids["Varnish"], "product_name": "Varnish", "movement_type": "Stock In", "quantity": 60, "reference": "PO-1004", "notes": "Initial bulk purchase", "balance": 60},
        {"product_id": product_ids["Wooden Table"], "product_name": "Wooden Table", "movement_type": "Stock In", "quantity": 12, "reference": "MO-0001", "notes": "Finished goods received", "balance": 12},
        {"product_id": product_ids["Office Chair"], "product_name": "Office Chair", "movement_type": "Adjustment", "quantity": 8, "reference": "ADJ-0001", "notes": "Physical stock count correction", "balance": 8},
    ]
    for i, mv in enumerate(movements):
        mv["date"] = (today - timedelta(days=len(movements) - i)).isoformat()
        mv["created_at"] = now_iso()
    await stock_movements_collection.insert_many(movements)

    print("\nSeed complete!")
    print("Demo login credentials:")
    print("  Admin:                admin@erp.com / Admin@123")
    print("  Manufacturing Manager: manager@erp.com / Manager@123")
    print("  Inventory Manager:     inventory@erp.com / Inventory@123")
    print("  Operator:              operator@erp.com / Operator@123")


if __name__ == "__main__":
    asyncio.run(seed())
