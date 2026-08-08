import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

from .database import ensure_indexes
from .routers import auth, products, boms, manufacturing_orders, stock, dashboard
from .routers import work_orders, work_centers, production_records, mo_progress

load_dotenv()

app = FastAPI(
    title="Manufacturing ERP API",
    description="Phase 1: Foundation & Production Planning",
    version="1.0.0",
)

CORS_ORIGINS = os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(products.router)
app.include_router(boms.router)
app.include_router(manufacturing_orders.router)
app.include_router(stock.router)
app.include_router(dashboard.router)
app.include_router(work_orders.router)
app.include_router(work_centers.router)
app.include_router(production_records.router)
app.include_router(mo_progress.router)


@app.on_event("startup")
async def on_startup():
    await ensure_indexes()


@app.get("/api/health")
async def health_check():
    return {"status": "ok", "phase": "Phase 1 - Foundation & Production Planning"}
