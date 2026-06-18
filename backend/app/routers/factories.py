from fastapi import APIRouter, HTTPException, Depends, status
from jose import jwt, JWTError
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from typing import List

from app.core.config import settings
from app.core.database import supabase
from app.models.schemas import FactoryCreate, FactoryResponse

router = APIRouter(prefix="/api/factories", tags=["Factories"])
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


@router.get("", response_model=List[FactoryResponse])
async def list_factories(current_user: dict = Depends(get_current_user)):
    """取得當前使用者的所有工廠"""
    result = (
        supabase.table("factories")
        .select("*")
        .eq("user_id", current_user["id"])
        .order("created_at", desc=True)
        .execute()
    )
    return result.data or []


@router.post("", response_model=FactoryResponse, status_code=status.HTTP_201_CREATED)
async def create_factory(payload: FactoryCreate, current_user: dict = Depends(get_current_user)):
    """新增工廠"""
    new_factory = {
        **payload.model_dump(exclude_none=True),
        "user_id": current_user["id"],
    }
    result = supabase.table("factories").insert(new_factory).execute()
    if not result.data:
        raise HTTPException(status_code=500, detail="新增工廠失敗")
    return result.data[0]


@router.get("/{factory_id}", response_model=FactoryResponse)
async def get_factory(factory_id: str, current_user: dict = Depends(get_current_user)):
    """取得單一工廠詳情"""
    result = (
        supabase.table("factories")
        .select("*")
        .eq("id", factory_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="工廠不存在")
    return result.data[0]


@router.patch("/{factory_id}", response_model=FactoryResponse)
async def update_factory(
    factory_id: str,
    payload: FactoryCreate,
    current_user: dict = Depends(get_current_user),
):
    """更新工廠資料"""
    result = (
        supabase.table("factories")
        .update(payload.model_dump(exclude_none=True))
        .eq("id", factory_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="工廠不存在或無權限修改")
    return result.data[0]


@router.delete("/{factory_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_factory(factory_id: str, current_user: dict = Depends(get_current_user)):
    """刪除工廠"""
    result = (
        supabase.table("factories")
        .delete()
        .eq("id", factory_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="工廠不存在或無權限刪除")
