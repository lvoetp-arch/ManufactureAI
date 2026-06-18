from fastapi import APIRouter, HTTPException, Depends, status
from jose import jwt, JWTError
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from typing import List

from app.core.config import settings
from app.core.database import supabase
from app.models.schemas import CustomerCreate, CustomerResponse

router = APIRouter(prefix="/api/customers", tags=["Customers"])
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


@router.get("", response_model=List[CustomerResponse])
async def list_customers(current_user: dict = Depends(get_current_user)):
    """取得當前使用者的所有客戶"""
    result = (
        supabase.table("customers")
        .select("*")
        .eq("user_id", current_user["id"])
        .order("created_at", desc=True)
        .execute()
    )
    return result.data or []


@router.post("", response_model=CustomerResponse, status_code=status.HTTP_201_CREATED)
async def create_customer(payload: CustomerCreate, current_user: dict = Depends(get_current_user)):
    """新增客戶"""
    new_customer = {
        **payload.model_dump(exclude_none=True),
        "user_id": current_user["id"],
    }
    result = supabase.table("customers").insert(new_customer).execute()
    if not result.data:
        raise HTTPException(status_code=500, detail="新增客戶失敗")
    return result.data[0]


@router.get("/{customer_id}", response_model=CustomerResponse)
async def get_customer(customer_id: str, current_user: dict = Depends(get_current_user)):
    """取得單一客戶詳情"""
    result = (
        supabase.table("customers")
        .select("*")
        .eq("id", customer_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="客戶不存在")
    return result.data[0]


@router.get("/{customer_id}/rfqs")
async def get_customer_rfqs(customer_id: str, current_user: dict = Depends(get_current_user)):
    """取得該客戶的所有詢價記錄"""
    # 確認客戶屬於當前使用者
    customer_result = (
        supabase.table("customers")
        .select("id")
        .eq("id", customer_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not customer_result.data:
        raise HTTPException(status_code=404, detail="客戶不存在")

    rfq_result = (
        supabase.table("rfq_inbox")
        .select("*")
        .eq("customer_id", customer_id)
        .eq("user_id", current_user["id"])
        .order("created_at", desc=True)
        .execute()
    )
    return rfq_result.data or []


@router.delete("/{customer_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_customer(customer_id: str, current_user: dict = Depends(get_current_user)):
    """刪除客戶"""
    result = (
        supabase.table("customers")
        .delete()
        .eq("id", customer_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="客戶不存在或無權限刪除")
