from fastapi import APIRouter, HTTPException, Depends, status
from jose import jwt, JWTError
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from typing import List

from app.core.config import settings
from app.core.database import supabase
from app.models.schemas import ProductCreate, ProductUpdate, ProductResponse

router = APIRouter(prefix="/api/products", tags=["Products"])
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


@router.get("", response_model=List[ProductResponse])
async def list_products(current_user: dict = Depends(get_current_user)):
    """取得當前使用者的所有品項"""
    result = (
        supabase.table("products")
        .select("*")
        .eq("user_id", current_user["id"])
        .order("created_at", desc=True)
        .execute()
    )
    return result.data or []


@router.post("", response_model=ProductResponse, status_code=status.HTTP_201_CREATED)
async def create_product(payload: ProductCreate, current_user: dict = Depends(get_current_user)):
    """新增品項"""
    new_product = {
        **payload.model_dump(exclude_none=True),
        "user_id": current_user["id"],
    }
    result = supabase.table("products").insert(new_product).execute()
    if not result.data:
        raise HTTPException(status_code=500, detail="新增品項失敗")
    return result.data[0]


@router.get("/{product_id}", response_model=ProductResponse)
async def get_product(product_id: str, current_user: dict = Depends(get_current_user)):
    """取得單一品項"""
    result = (
        supabase.table("products")
        .select("*")
        .eq("id", product_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="品項不存在")
    return result.data[0]


@router.patch("/{product_id}", response_model=ProductResponse)
async def update_product(
    product_id: str,
    payload: ProductUpdate,
    current_user: dict = Depends(get_current_user)
):
    """更新品項（部分欄位）"""
    # 先確認擁有權
    check = (
        supabase.table("products")
        .select("id")
        .eq("id", product_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not check.data:
        raise HTTPException(status_code=404, detail="品項不存在或無權限")

    update_data = payload.model_dump(exclude_none=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="沒有提供任何更新欄位")

    result = (
        supabase.table("products")
        .update(update_data)
        .eq("id", product_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=500, detail="更新失敗")
    return result.data[0]


@router.delete("/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_product(product_id: str, current_user: dict = Depends(get_current_user)):
    """刪除品項"""
    result = (
        supabase.table("products")
        .delete()
        .eq("id", product_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="品項不存在或無權限刪除")
