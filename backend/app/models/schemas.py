from pydantic import BaseModel, EmailStr
from typing import Optional, List
from datetime import datetime

# ── Auth ──────────────────────────────────────────────────────────────────────

class UserRegister(BaseModel):
    email: EmailStr
    password: str
    full_name: Optional[str] = None
    company_name: Optional[str] = None

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    id: str
    email: str
    full_name: Optional[str] = None
    company_name: Optional[str] = None
    is_paid: bool = False
    created_at: Optional[datetime] = None

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse

# ── Customer ──────────────────────────────────────────────────────────────────

class CustomerCreate(BaseModel):
    name: str
    country: Optional[str] = None
    contact_email: Optional[EmailStr] = None
    phone: Optional[str] = None

class CustomerResponse(CustomerCreate):
    id: str
    user_id: str
    created_at: Optional[datetime] = None

# ── Factory ───────────────────────────────────────────────────────────────────

class FactoryCreate(BaseModel):
    name: str
    process_types: Optional[List[str]] = []
    rating: Optional[float] = None
    contact: Optional[str] = None

class FactoryResponse(FactoryCreate):
    id: str
    user_id: str
    created_at: Optional[datetime] = None

# ── RFQ ───────────────────────────────────────────────────────────────────────

class RFQCreate(BaseModel):
    customer_id: Optional[str] = None
    product_name: str
    material: Optional[str] = None
    processes: Optional[str] = None
    quantity: Optional[int] = None
    drawing_url: Optional[str] = None
    unit_price: Optional[float] = None
    total_price: Optional[float] = None

class RFQUpdate(BaseModel):
    status: Optional[str] = None

class RFQResponse(BaseModel):
    id: str
    user_id: str
    product_name: Optional[str] = None
    material: Optional[str] = None
    processes: Optional[str] = None
    quantity: Optional[int] = None
    drawing_url: Optional[str] = None
    unit_price: Optional[float] = None
    total_price: Optional[float] = None
    status: str = "待處理"
    created_at: Optional[datetime] = None

# ── Quote ─────────────────────────────────────────────────────────────────────

class QuoteCreate(BaseModel):
    rfq_id: str
    unit_price: Optional[float] = None
    total_price: Optional[float] = None
    ai_output: Optional[str] = None

class QuoteResponse(QuoteCreate):
    id: str
    user_id: str
    created_at: Optional[datetime] = None

# ── Product ───────────────────────────────────────────────────────────────────

class ProductCreate(BaseModel):
    name: str
    material: Optional[str] = None
    unit: Optional[str] = "件"
    price: Optional[float] = None
    stock_qty: Optional[int] = 0

class ProductUpdate(BaseModel):
    name: Optional[str] = None
    material: Optional[str] = None
    unit: Optional[str] = None
    price: Optional[float] = None
    stock_qty: Optional[int] = None

class ProductResponse(BaseModel):
    id: str
    user_id: str
    name: str
    material: Optional[str] = None
    unit: Optional[str] = "件"
    price: Optional[float] = None
    stock_qty: int = 0
    created_at: Optional[datetime] = None

# ── Sales Order ───────────────────────────────────────────────────────────────

class SalesOrderItemCreate(BaseModel):
    product_id: str
    qty: int
    unit_price: float

class SalesOrderItemResponse(BaseModel):
    id: str
    order_id: str
    product_id: str
    qty: int
    unit_price: float
    product_name: Optional[str] = None  # join 用

class SalesOrderCreate(BaseModel):
    customer_id: Optional[str] = None
    notes: Optional[str] = None
    items: List[SalesOrderItemCreate] = []

class SalesOrderStatusUpdate(BaseModel):
    status: str  # 草稿/確認/出貨/完成

class SalesOrderResponse(BaseModel):
    id: str
    user_id: str
    customer_id: Optional[str] = None
    customer_name: Optional[str] = None  # join 用
    status: str = "草稿"
    total_amount: float = 0
    notes: Optional[str] = None
    items: Optional[List[SalesOrderItemResponse]] = None
    created_at: Optional[datetime] = None

# ── Purchase Order ────────────────────────────────────────────────────────────

class PurchaseOrderItemCreate(BaseModel):
    product_id: str
    qty: int
    unit_price: float

class PurchaseOrderItemResponse(BaseModel):
    id: str
    po_id: str
    product_id: str
    qty: int
    unit_price: float
    product_name: Optional[str] = None  # join 用

class PurchaseOrderCreate(BaseModel):
    factory_id: Optional[str] = None
    notes: Optional[str] = None
    items: List[PurchaseOrderItemCreate] = []

class PurchaseOrderStatusUpdate(BaseModel):
    status: str  # 草稿/已送出/已收貨

class PurchaseOrderResponse(BaseModel):
    id: str
    user_id: str
    factory_id: Optional[str] = None
    factory_name: Optional[str] = None  # join 用
    status: str = "草稿"
    total_amount: float = 0
    notes: Optional[str] = None
    items: Optional[List[PurchaseOrderItemResponse]] = None
    created_at: Optional[datetime] = None

# ── Receivable (應收帳款) ────────────────────────────────────────────────────

class ReceivableCreate(BaseModel):
    order_id: Optional[str] = None
    amount: float
    due_date: Optional[str] = None   # ISO date string YYYY-MM-DD
    notes: Optional[str] = None

class ReceivableStatusUpdate(BaseModel):
    status: str  # 未收 / 已收 / 逾期

class ReceivableResponse(BaseModel):
    id: str
    user_id: str
    order_id: Optional[str] = None
    customer_name: Optional[str] = None  # join 用
    amount: float
    due_date: Optional[str] = None
    status: str = "未收"
    notes: Optional[str] = None
    created_at: Optional[datetime] = None

# ── Payable (應付帳款) ────────────────────────────────────────────────────────

class PayableCreate(BaseModel):
    purchase_id: Optional[str] = None
    amount: float
    due_date: Optional[str] = None   # ISO date string YYYY-MM-DD
    notes: Optional[str] = None

class PayableStatusUpdate(BaseModel):
    status: str  # 未付 / 已付 / 逾期

class PayableResponse(BaseModel):
    id: str
    user_id: str
    purchase_id: Optional[str] = None
    factory_name: Optional[str] = None  # join 用
    amount: float
    due_date: Optional[str] = None
    status: str = "未付"
    notes: Optional[str] = None
    created_at: Optional[datetime] = None

# ── Finance Summary (現金流摘要) ──────────────────────────────────────────────

class FinanceSummaryResponse(BaseModel):
    receivable_total: float       # 未收總額
    payable_total: float          # 未付總額
    net_cashflow: float           # 未收 - 未付
    next30_income: float          # 未來30天預計收入
    next30_expense: float         # 未來30天預計支出
    overdue_receivable_count: int # 逾期應收筆數
    overdue_payable_count: int    # 逾期應付筆數
    overdue_receivable_amount: float
    overdue_payable_amount: float

# ── Generic ───────────────────────────────────────────────────────────────────

class MessageResponse(BaseModel):
    message: str
    success: bool = True


# ── Email Settings ────────────────────────────────────────────────────────────

class EmailSettingsResponse(BaseModel):
    id: str
    user_id: str
    email_address: str
    provider: str
    is_active: bool
    created_at: Optional[datetime] = None


# ── Email Log ─────────────────────────────────────────────────────────────────

class EmailLogResponse(BaseModel):
    id: str
    user_id: str
    email_subject: Optional[str] = None
    email_from: Optional[str] = None
    email_date: Optional[datetime] = None
    raw_content: Optional[str] = None
    parsed_rfq: Optional[dict] = None
    gmail_msg_id: Optional[str] = None
    status: str = '收到'
    rfq_id: Optional[str] = None
    attachments: Optional[List[dict]] = []   # [{filename, type, size, url, analysis}]
    created_at: Optional[datetime] = None


# ── RFQ (擴充 source) ─────────────────────────────────────────────────────────

class RFQConfirm(BaseModel):
    """人工確認草稿 RFQ 時可修改欄位"""
    product_name: Optional[str] = None
    material: Optional[str] = None
    processes: Optional[str] = None
    quantity: Optional[int] = None
    notes: Optional[str] = None
