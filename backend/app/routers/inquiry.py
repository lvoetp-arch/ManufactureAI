"""
inquiry.py — 詢價單（工廠詢價）路由
Session 20：兩單機制 — RFQ確認後同時建立詢價單+報價草稿
"""
from fastapi import APIRouter, HTTPException, Depends, status
from jose import jwt, JWTError
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from typing import List, Optional
from pydantic import BaseModel
from datetime import datetime, timezone

from app.core.config import settings
from app.core.database import supabase

router = APIRouter(prefix="/api/inquiry", tags=["Inquiry"])
security = HTTPBearer()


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


# ── Schemas ──────────────────────────────────────────────────────────────────

class InquiryCreate(BaseModel):
    rfq_id: str
    factory_id: Optional[str] = None
    notes: Optional[str] = None


class InquiryReply(BaseModel):
    factory_price: float
    notes: Optional[str] = None


class InquiryResponse(BaseModel):
    id: str
    user_id: str
    rfq_id: Optional[str] = None
    factory_id: Optional[str] = None
    factory_name: Optional[str] = None
    status: str
    sent_at: Optional[str] = None
    replied_at: Optional[str] = None
    factory_price: Optional[float] = None
    notes: Optional[str] = None
    quote_id: Optional[str] = None
    product_name: Optional[str] = None
    created_at: Optional[str] = None


# ── GET list ──────────────────────────────────────────────────────────────────

@router.get("", response_model=List[InquiryResponse])
async def list_inquiries(current_user: dict = Depends(get_current_user)):
    """取得所有詢價單（含工廠名稱、品名）"""
    result = (
        supabase.table("inquiry_orders")
        .select("*")
        .eq("user_id", current_user["id"])
        .order("created_at", desc=True)
        .execute()
    )
    rows = result.data or []

    # 補上工廠名稱
    factory_ids = list({r["factory_id"] for r in rows if r.get("factory_id")})
    factory_map: dict = {}
    if factory_ids:
        f_res = supabase.table("factories").select("id,name").in_("id", factory_ids).execute()
        factory_map = {f["id"]: f["name"] for f in (f_res.data or [])}

    # 補上品名（從 rfq_inbox）
    rfq_ids = list({r["rfq_id"] for r in rows if r.get("rfq_id")})
    rfq_map: dict = {}
    if rfq_ids:
        rfq_res = supabase.table("rfq_inbox").select("id,product_name").in_("id", rfq_ids).execute()
        rfq_map = {r["id"]: r["product_name"] for r in (rfq_res.data or [])}

    for row in rows:
        row["factory_name"] = factory_map.get(row.get("factory_id"), "")
        row["product_name"] = rfq_map.get(row.get("rfq_id"), "")

    return rows


# ── GET single ────────────────────────────────────────────────────────────────

@router.get("/{inquiry_id}", response_model=InquiryResponse)
async def get_inquiry(inquiry_id: str, current_user: dict = Depends(get_current_user)):
    result = (
        supabase.table("inquiry_orders")
        .select("*")
        .eq("id", inquiry_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="詢價單不存在")
    row = result.data[0]

    if row.get("factory_id"):
        f_res = supabase.table("factories").select("name").eq("id", row["factory_id"]).execute()
        row["factory_name"] = f_res.data[0]["name"] if f_res.data else ""

    if row.get("rfq_id"):
        rfq_res = supabase.table("rfq_inbox").select("product_name").eq("id", row["rfq_id"]).execute()
        row["product_name"] = rfq_res.data[0]["product_name"] if rfq_res.data else ""

    return row


# ── POST create ───────────────────────────────────────────────────────────────

@router.post("", response_model=InquiryResponse, status_code=status.HTTP_201_CREATED)
async def create_inquiry(payload: InquiryCreate, current_user: dict = Depends(get_current_user)):
    """手動建立詢價單（一般由 RFQ 確認流程呼叫）"""
    new_row = {
        "user_id":    current_user["id"],
        "rfq_id":     payload.rfq_id,
        "factory_id": payload.factory_id,
        "status":     "草稿",
        "notes":      payload.notes,
        "sent_at":    datetime.now(timezone.utc).isoformat(),
    }
    result = supabase.table("inquiry_orders").insert(new_row).execute()
    if not result.data:
        raise HTTPException(status_code=500, detail="建立詢價單失敗")
    row = result.data[0]
    row["factory_name"] = ""
    row["product_name"] = ""
    return row


# ── PATCH send ────────────────────────────────────────────────────────────────

@router.patch("/{inquiry_id}/send")
async def send_inquiry(inquiry_id: str, current_user: dict = Depends(get_current_user)):
    """將詢價單標記為已送出"""
    result = (
        supabase.table("inquiry_orders")
        .update({"status": "已送出", "sent_at": datetime.now(timezone.utc).isoformat()})
        .eq("id", inquiry_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="詢價單不存在")
    return result.data[0]


# ── PATCH reply — 工廠簽回，同時解鎖報價單 ───────────────────────────────────

@router.patch("/{inquiry_id}/reply")
async def reply_inquiry(
    inquiry_id: str,
    payload: InquiryReply,
    current_user: dict = Depends(get_current_user),
):
    """
    工廠簽回：
    1. 更新 inquiry_orders：status=已簽回, factory_price, replied_at
    2. 解鎖對應 quotes：locked=false
    """
    # 取詢價單
    inq_res = (
        supabase.table("inquiry_orders")
        .select("*")
        .eq("id", inquiry_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not inq_res.data:
        raise HTTPException(status_code=404, detail="詢價單不存在")
    inq = inq_res.data[0]

    if inq["status"] == "已拒絕":
        raise HTTPException(status_code=400, detail="此詢價單已拒絕，無法簽回")

    # 更新詢價單
    update_res = (
        supabase.table("inquiry_orders")
        .update({
            "status":        "已簽回",
            "factory_price": payload.factory_price,
            "replied_at":    datetime.now(timezone.utc).isoformat(),
            "notes":         payload.notes or inq.get("notes"),
        })
        .eq("id", inquiry_id)
        .eq("user_id", current_user["id"])
        .execute()
    )

    # 解鎖對應報價單
    quote_id = inq.get("quote_id")
    if quote_id:
        supabase.table("quotes").update({"locked": False}).eq("id", quote_id).execute()

    return {
        "message":   "已簽回，報價單已解鎖",
        "inquiry":   update_res.data[0] if update_res.data else {},
        "quote_id":  quote_id,
    }


# ── PATCH reject ──────────────────────────────────────────────────────────────

@router.patch("/{inquiry_id}/reject")
async def reject_inquiry(inquiry_id: str, current_user: dict = Depends(get_current_user)):
    """工廠拒絕詢價"""
    result = (
        supabase.table("inquiry_orders")
        .update({"status": "已拒絕"})
        .eq("id", inquiry_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="詢價單不存在")
    return result.data[0]
