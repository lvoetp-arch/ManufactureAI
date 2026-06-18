from fastapi import APIRouter, HTTPException, Depends, status
from jose import jwt, JWTError
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from typing import List

from app.core.config import settings
from app.core.database import supabase
from app.models.schemas import RFQCreate, RFQResponse, RFQUpdate

router = APIRouter(prefix="/api/rfq", tags=["RFQ"])
security = HTTPBearer()


def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)) -> dict:
    """從 JWT token 解析當前使用者"""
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


@router.get("", response_model=List[RFQResponse])
async def get_rfq_list(current_user: dict = Depends(get_current_user)):
    """取得當前使用者的所有詢價"""
    result = (
        supabase.table("rfq_inbox")
        .select("*")
        .eq("user_id", current_user["id"])
        .order("created_at", desc=True)
        .execute()
    )
    return result.data or []


@router.post("", response_model=RFQResponse, status_code=status.HTTP_201_CREATED)
async def create_rfq(payload: RFQCreate, current_user: dict = Depends(get_current_user)):
    """新增詢價"""
    new_rfq = {
        **payload.model_dump(exclude_none=True),
        "user_id": current_user["id"],
        "status": "待處理",
    }
    result = supabase.table("rfq_inbox").insert(new_rfq).execute()
    if not result.data:
        raise HTTPException(status_code=500, detail="新增詢價失敗")
    return result.data[0]


@router.get("/{rfq_id}/quote")
async def get_rfq_quote(rfq_id: str, current_user: dict = Depends(get_current_user)):
    """取得詢價單對應的 AI 報價內容"""
    result = (
        supabase.table("quotes")
        .select("*")
        .eq("rfq_id", rfq_id)
        .eq("user_id", current_user["id"])
        .order("created_at", desc=True)
        .limit(1)
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="尚無報價記錄")
    return result.data[0]


@router.get("/{rfq_id}", response_model=RFQResponse)
async def get_rfq(rfq_id: str, current_user: dict = Depends(get_current_user)):
    """取得單一詢價"""
    result = (
        supabase.table("rfq_inbox")
        .select("*")
        .eq("id", rfq_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="詢價不存在")
    return result.data[0]


@router.patch("/{rfq_id}", response_model=RFQResponse)
async def update_rfq_status(
    rfq_id: str,
    payload: RFQUpdate,
    current_user: dict = Depends(get_current_user),
):
    """更新詢價狀態"""
    result = (
        supabase.table("rfq_inbox")
        .update(payload.model_dump(exclude_none=True))
        .eq("id", rfq_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="詢價不存在或無權限修改")
    return result.data[0]
