from fastapi import APIRouter, HTTPException, Depends, status
from jose import jwt, JWTError
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from typing import List
from datetime import date, timedelta

from app.core.config import settings
from app.core.database import supabase
from app.models.schemas import (
    ReceivableCreate,
    ReceivableStatusUpdate,
    ReceivableResponse,
    PayableCreate,
    PayableStatusUpdate,
    PayableResponse,
    FinanceSummaryResponse,
)

router = APIRouter(prefix="/api/finance", tags=["Finance"])
security = HTTPBearer()

VALID_REC_STATUSES = ["未收", "已收", "逾期"]
VALID_PAY_STATUSES = ["未付", "已付", "逾期"]


def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)) -> dict:
    token = credentials.credentials
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        user_id: str = payload.get("sub")
        email: str = payload.get("email")
        if not user_id:
            raise HTTPException(status_code=401, detail="無效的 token")
        return {"id": user_id, "email": email}
    except JWTError:
        raise HTTPException(status_code=401, detail="Token 驗證失敗")


def _build_receivable(row: dict, user_id: str) -> ReceivableResponse:
    """附加 customer_name（透過 sales_orders -> customers join）"""
    customer_name = None
    if row.get("order_id"):
        order_res = (
            supabase.table("sales_orders")
            .select("customer_id")
            .eq("id", row["order_id"])
            .execute()
        )
        if order_res.data and order_res.data[0].get("customer_id"):
            cust_res = (
                supabase.table("customers")
                .select("name")
                .eq("id", order_res.data[0]["customer_id"])
                .execute()
            )
            if cust_res.data:
                customer_name = cust_res.data[0]["name"]

    return ReceivableResponse(
        **{k: v for k, v in row.items()},
        customer_name=customer_name,
    )


def _build_payable(row: dict, user_id: str) -> PayableResponse:
    """附加 factory_name（透過 purchase_orders -> factories join）"""
    factory_name = None
    if row.get("purchase_id"):
        po_res = (
            supabase.table("purchase_orders")
            .select("factory_id")
            .eq("id", row["purchase_id"])
            .execute()
        )
        if po_res.data and po_res.data[0].get("factory_id"):
            factory_res = (
                supabase.table("factories")
                .select("name")
                .eq("id", po_res.data[0]["factory_id"])
                .execute()
            )
            if factory_res.data:
                factory_name = factory_res.data[0]["name"]

    return PayableResponse(
        **{k: v for k, v in row.items()},
        factory_name=factory_name,
    )


# ── Receivables ───────────────────────────────────────────────────────────────

@router.get("/receivables", response_model=List[ReceivableResponse])
async def list_receivables(current_user: dict = Depends(get_current_user)):
    result = (
        supabase.table("receivables")
        .select("*")
        .eq("user_id", current_user["id"])
        .order("due_date", desc=False, nullsfirst=False)
        .execute()
    )
    rows = result.data or []
    return [_build_receivable(r, current_user["id"]) for r in rows]


@router.post("/receivables", response_model=ReceivableResponse, status_code=status.HTTP_201_CREATED)
async def create_receivable(payload: ReceivableCreate, current_user: dict = Depends(get_current_user)):
    data = {
        "user_id": current_user["id"],
        "order_id": payload.order_id,
        "amount": payload.amount,
        "due_date": payload.due_date,
        "notes": payload.notes,
        "status": "未收",
    }
    result = supabase.table("receivables").insert(data).execute()
    if not result.data:
        raise HTTPException(status_code=500, detail="新增應收帳款失敗")
    return _build_receivable(result.data[0], current_user["id"])


@router.patch("/receivables/{rec_id}/status", response_model=ReceivableResponse)
async def update_receivable_status(
    rec_id: str,
    payload: ReceivableStatusUpdate,
    current_user: dict = Depends(get_current_user),
):
    if payload.status not in VALID_REC_STATUSES:
        raise HTTPException(status_code=400, detail=f"無效狀態，允許值：{', '.join(VALID_REC_STATUSES)}")

    check = (
        supabase.table("receivables")
        .select("id")
        .eq("id", rec_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not check.data:
        raise HTTPException(status_code=404, detail="應收帳款不存在")

    result = (
        supabase.table("receivables")
        .update({"status": payload.status})
        .eq("id", rec_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=500, detail="更新失敗")
    return _build_receivable(result.data[0], current_user["id"])


# ── Payables ──────────────────────────────────────────────────────────────────

@router.get("/payables", response_model=List[PayableResponse])
async def list_payables(current_user: dict = Depends(get_current_user)):
    result = (
        supabase.table("payables")
        .select("*")
        .eq("user_id", current_user["id"])
        .order("due_date", desc=False, nullsfirst=False)
        .execute()
    )
    rows = result.data or []
    return [_build_payable(r, current_user["id"]) for r in rows]


@router.post("/payables", response_model=PayableResponse, status_code=status.HTTP_201_CREATED)
async def create_payable(payload: PayableCreate, current_user: dict = Depends(get_current_user)):
    data = {
        "user_id": current_user["id"],
        "purchase_id": payload.purchase_id,
        "amount": payload.amount,
        "due_date": payload.due_date,
        "notes": payload.notes,
        "status": "未付",
    }
    result = supabase.table("payables").insert(data).execute()
    if not result.data:
        raise HTTPException(status_code=500, detail="新增應付帳款失敗")
    return _build_payable(result.data[0], current_user["id"])


@router.patch("/payables/{pay_id}/status", response_model=PayableResponse)
async def update_payable_status(
    pay_id: str,
    payload: PayableStatusUpdate,
    current_user: dict = Depends(get_current_user),
):
    if payload.status not in VALID_PAY_STATUSES:
        raise HTTPException(status_code=400, detail=f"無效狀態，允許值：{', '.join(VALID_PAY_STATUSES)}")

    check = (
        supabase.table("payables")
        .select("id")
        .eq("id", pay_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not check.data:
        raise HTTPException(status_code=404, detail="應付帳款不存在")

    result = (
        supabase.table("payables")
        .update({"status": payload.status})
        .eq("id", pay_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=500, detail="更新失敗")
    return _build_payable(result.data[0], current_user["id"])


# ── Finance Summary ───────────────────────────────────────────────────────────

@router.get("/summary", response_model=FinanceSummaryResponse)
async def get_finance_summary(current_user: dict = Depends(get_current_user)):
    uid = current_user["id"]
    today = date.today()
    in_30 = (today + timedelta(days=30)).isoformat()
    today_str = today.isoformat()

    # 取出所有應收
    rec_result = (
        supabase.table("receivables")
        .select("amount, due_date, status")
        .eq("user_id", uid)
        .execute()
    )
    recs = rec_result.data or []

    # 取出所有應付
    pay_result = (
        supabase.table("payables")
        .select("amount, due_date, status")
        .eq("user_id", uid)
        .execute()
    )
    pays = pay_result.data or []

    # 計算各指標
    rec_pending   = [r for r in recs if r["status"] == "未收"]
    pay_pending   = [p for p in pays if p["status"] == "未付"]

    receivable_total = sum(r["amount"] for r in rec_pending)
    payable_total    = sum(p["amount"] for p in pay_pending)
    net_cashflow     = receivable_total - payable_total

    next30_income = sum(
        r["amount"] for r in rec_pending
        if r.get("due_date") and today_str <= r["due_date"] <= in_30
    )
    next30_expense = sum(
        p["amount"] for p in pay_pending
        if p.get("due_date") and today_str <= p["due_date"] <= in_30
    )

    overdue_recs = [
        r for r in recs
        if r["status"] == "逾期" or (r["status"] == "未收" and r.get("due_date") and r["due_date"] < today_str)
    ]
    overdue_pays = [
        p for p in pays
        if p["status"] == "逾期" or (p["status"] == "未付" and p.get("due_date") and p["due_date"] < today_str)
    ]

    return FinanceSummaryResponse(
        receivable_total=receivable_total,
        payable_total=payable_total,
        net_cashflow=net_cashflow,
        next30_income=next30_income,
        next30_expense=next30_expense,
        overdue_receivable_count=len(overdue_recs),
        overdue_payable_count=len(overdue_pays),
        overdue_receivable_amount=sum(r["amount"] for r in overdue_recs),
        overdue_payable_amount=sum(p["amount"] for p in overdue_pays),
    )
