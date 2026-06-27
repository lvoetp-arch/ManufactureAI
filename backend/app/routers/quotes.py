"""
quotes.py — 報價單記錄 CRUD（Session 20：加入 locked 欄位、最終金額編修）
"""
from fastapi import APIRouter, HTTPException, Depends
from jose import jwt, JWTError
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from typing import Optional
from pydantic import BaseModel

from app.core.config import settings
from app.core.database import supabase

router = APIRouter(prefix="/api/quotes", tags=["Quotes"])
security = HTTPBearer()


def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)) -> dict:
    token = credentials.credentials
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        user_id: str = payload.get("sub")
        if not user_id:
            raise HTTPException(status_code=401, detail="無效的 token")
        return {"id": user_id, "email": payload.get("email")}
    except JWTError:
        raise HTTPException(status_code=401, detail="Token 驗證失敗")


class QuoteUpdate(BaseModel):
    final_unit_price:  Optional[float] = None
    final_total_price: Optional[float] = None
    notes:             Optional[str]   = None


@router.get("/{quote_id}")
async def get_quote_record(quote_id: str, current_user: dict = Depends(get_current_user)):
    """取得單一報價單記錄（含 locked 狀態）"""
    result = (
        supabase.table("quotes")
        .select("*")
        .eq("id", quote_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="報價單不存在")
    return result.data[0]


@router.patch("/{quote_id}")
async def update_quote_record(
    quote_id: str,
    payload: QuoteUpdate,
    current_user: dict = Depends(get_current_user),
):
    """
    編修解鎖後的報價單最終金額與備註。
    locked=True 時禁止修改。
    """
    # 先確認狀態
    check = (
        supabase.table("quotes")
        .select("locked")
        .eq("id", quote_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not check.data:
        raise HTTPException(status_code=404, detail="報價單不存在")
    if check.data[0].get("locked"):
        raise HTTPException(status_code=400, detail="報價單仍鎖定中，請等待詢價單工廠簽回後再編修")

    update_data = payload.model_dump(exclude_none=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="無更新內容")

    result = (
        supabase.table("quotes")
        .update(update_data)
        .eq("id", quote_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=500, detail="更新失敗")
    return result.data[0]
