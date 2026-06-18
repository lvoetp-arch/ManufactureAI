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

# ── Generic ───────────────────────────────────────────────────────────────────

class MessageResponse(BaseModel):
    message: str
    success: bool = True