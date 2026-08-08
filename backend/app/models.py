from pydantic import BaseModel, Field, EmailStr
from typing import Optional, List
from datetime import datetime
from enum import Enum


def now_iso() -> str:
    return datetime.utcnow().isoformat()


# ---------- Enums ----------

class UserRole(str, Enum):
    ADMIN = "Admin"
    MANUFACTURING_MANAGER = "Manufacturing Manager"
    INVENTORY_MANAGER = "Inventory Manager"
    OPERATOR = "Operator"


class ProductType(str, Enum):
    RAW_MATERIAL = "Raw Material"
    FINISHED_GOOD = "Finished Good"
    SEMI_FINISHED = "Semi-Finished"


class ProductStatus(str, Enum):
    ACTIVE = "Active"
    INACTIVE = "Inactive"


class MOStatus(str, Enum):
    PLANNED = "Planned"
    IN_PROGRESS = "In Progress"
    DONE = "Done"
    CANCELED = "Canceled"


class MovementType(str, Enum):
    STOCK_IN = "Stock In"
    STOCK_OUT = "Stock Out"
    ADJUSTMENT = "Adjustment"


# ---------- Auth ----------

class SignupRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    role: UserRole = UserRole.OPERATOR


class VerifySignupOtpRequest(BaseModel):
    email: EmailStr
    otp: str


class ResendSignupOtpRequest(BaseModel):
    email: EmailStr


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class VerifyOtpRequest(BaseModel):
    email: EmailStr
    otp: str


class ResetPasswordRequest(BaseModel):
    email: EmailStr
    otp: str
    new_password: str = Field(min_length=6, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict


class UserOut(BaseModel):
    id: str
    name: str
    email: EmailStr
    role: UserRole
    created_at: Optional[str] = None


# ---------- Products ----------

class ProductBase(BaseModel):
    name: str
    sku: str
    type: ProductType
    unit: str
    category: str
    sales_price: float = 0
    cost_price: float = 0
    current_stock: float = 0
    minimum_stock: float = 0
    status: ProductStatus = ProductStatus.ACTIVE


class ProductCreate(ProductBase):
    pass


class ProductUpdate(BaseModel):
    name: Optional[str] = None
    sku: Optional[str] = None
    type: Optional[ProductType] = None
    unit: Optional[str] = None
    category: Optional[str] = None
    sales_price: Optional[float] = None
    cost_price: Optional[float] = None
    current_stock: Optional[float] = None
    minimum_stock: Optional[float] = None
    status: Optional[ProductStatus] = None


class ProductOut(ProductBase):
    id: str
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


# ---------- BOM ----------

class BomComponent(BaseModel):
    product_id: str
    product_name: Optional[str] = None
    quantity: float
    unit: Optional[str] = None


class BomOperation(BaseModel):
    name: str
    duration_minutes: float
    sequence: int = 1


class BomBase(BaseModel):
    product_id: str
    product_name: Optional[str] = None
    name: str
    version: str = "1.0"
    components: List[BomComponent] = []
    operations: List[BomOperation] = []
    status: str = "Active"
    notes: Optional[str] = None


class BomCreate(BomBase):
    pass


class BomUpdate(BaseModel):
    name: Optional[str] = None
    version: Optional[str] = None
    components: Optional[List[BomComponent]] = None
    operations: Optional[List[BomOperation]] = None
    status: Optional[str] = None
    notes: Optional[str] = None


class BomOut(BomBase):
    id: str
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


# ---------- Manufacturing Orders ----------

class MOBase(BaseModel):
    product_id: str
    product_name: Optional[str] = None
    quantity: float
    bom_id: str
    start_date: str
    deadline: str
    assignee: Optional[str] = None
    notes: Optional[str] = None
    status: MOStatus = MOStatus.PLANNED


class MOCreate(MOBase):
    mo_number: Optional[str] = None  # auto-generated if not provided


class MOUpdate(BaseModel):
    product_id: Optional[str] = None
    quantity: Optional[float] = None
    bom_id: Optional[str] = None
    start_date: Optional[str] = None
    deadline: Optional[str] = None
    assignee: Optional[str] = None
    notes: Optional[str] = None
    status: Optional[MOStatus] = None


class MOOut(MOBase):
    id: str
    mo_number: str
    required_materials: List[dict] = []
    operations: List[BomOperation] = []
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


# ---------- Stock Movements ----------

class StockMovementBase(BaseModel):
    product_id: str
    product_name: Optional[str] = None
    movement_type: MovementType
    quantity: float
    reference: Optional[str] = None
    notes: Optional[str] = None


class StockMovementCreate(StockMovementBase):
    date: Optional[str] = None


class StockMovementOut(StockMovementBase):
    id: str
    date: str
    balance: float
    created_at: Optional[str] = None
# ---------- Work Centers (Phase 2) ----------

class WorkCenterStatus(str, Enum):
    AVAILABLE = "Available"
    BUSY = "Busy"
    MAINTENANCE = "Maintenance"


class WorkCenterBase(BaseModel):
    name: str
    code: str
    type: str  # e.g. Assembly, Painting, Packaging, CNC, General
    status: WorkCenterStatus = WorkCenterStatus.AVAILABLE
    description: Optional[str] = None


class WorkCenterCreate(WorkCenterBase):
    pass


class WorkCenterUpdate(BaseModel):
    name: Optional[str] = None
    code: Optional[str] = None
    type: Optional[str] = None
    status: Optional[WorkCenterStatus] = None
    description: Optional[str] = None


class WorkCenterOut(WorkCenterBase):
    id: str
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


# ---------- Work Orders (Phase 2) ----------

class WOStatus(str, Enum):
    PENDING = "Pending"
    IN_PROGRESS = "In Progress"
    PAUSED = "Paused"
    COMPLETED = "Completed"


class WOBase(BaseModel):
    mo_id: str
    mo_number: Optional[str] = None
    product_id: str
    product_name: Optional[str] = None
    operation_name: str
    operation_sequence: int = 1
    planned_duration_minutes: float = 0
    operator_id: Optional[str] = None
    operator_name: Optional[str] = None
    work_center_id: Optional[str] = None
    work_center_name: Optional[str] = None
    quantity_produced: float = 0
    quantity_rejected: float = 0
    notes: Optional[str] = None
    status: WOStatus = WOStatus.PENDING
    started_at: Optional[str] = None
    ended_at: Optional[str] = None
    actual_duration_minutes: float = 0


class WOCreate(WOBase):
    wo_number: Optional[str] = None


class WOUpdate(BaseModel):
    operation_name: Optional[str] = None
    planned_duration_minutes: Optional[float] = None
    operator_id: Optional[str] = None
    operator_name: Optional[str] = None
    work_center_id: Optional[str] = None
    work_center_name: Optional[str] = None
    quantity_produced: Optional[float] = None
    quantity_rejected: Optional[float] = None
    notes: Optional[str] = None
    status: Optional[WOStatus] = None


class WOOut(WOBase):
    id: str
    wo_number: str
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


# ---------- Production Records (Phase 2) ----------

class ProductionRecordBase(BaseModel):
    mo_id: str
    mo_number: Optional[str] = None
    wo_id: Optional[str] = None
    wo_number: Optional[str] = None
    operation_name: Optional[str] = None
    operator_id: Optional[str] = None
    operator_name: Optional[str] = None
    work_center_id: Optional[str] = None
    work_center_name: Optional[str] = None
    started_at: str
    ended_at: str
    actual_duration_minutes: float = 0
    quantity_produced: float = 0
    quantity_rejected: float = 0
    notes: Optional[str] = None


class ProductionRecordOut(ProductionRecordBase):
    id: str
    created_at: Optional[str] = None
