from fastapi import APIRouter, HTTPException, status
from passlib.context import CryptContext
from jose import jwt
from datetime import datetime, timedelta

from app.core.config import settings
from app.core.database import supabase
from app.models.schemas import UserRegister, UserLogin, TokenResponse, UserResponse

router = APIRouter(prefix="/auth", tags=["Auth"])

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)


def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(payload: UserRegister):
    # 檢查 email 是否已存在
    existing = supabase.table("users").select("id").eq("email", payload.email).execute()
    if existing.data:
        raise HTTPException(status_code=400, detail="Email 已被註冊")

    # 建立使用者
    new_user = {
        "email": payload.email,
        "password_hash": hash_password(payload.password),
        "company_name": payload.company_name,
        "is_paid": False,
    }
    result = supabase.table("users").insert(new_user).execute()
    if not result.data:
        raise HTTPException(status_code=500, detail="建立使用者失敗")

    user_data = result.data[0]
    token = create_access_token({"sub": user_data["id"], "email": user_data["email"]})

    return TokenResponse(
        access_token=token,
        user=UserResponse(**user_data),
    )


@router.post("/login", response_model=TokenResponse)
async def login(payload: UserLogin):
    # 查詢使用者
    result = supabase.table("users").select("*").eq("email", payload.email).execute()
    if not result.data:
        raise HTTPException(status_code=401, detail="Email 或密碼錯誤")

    user_data = result.data[0]

    if not verify_password(payload.password, user_data["password_hash"]):
        raise HTTPException(status_code=401, detail="Email 或密碼錯誤")

    token = create_access_token({"sub": user_data["id"], "email": user_data["email"]})

    return TokenResponse(
        access_token=token,
        user=UserResponse(**user_data),
    )
