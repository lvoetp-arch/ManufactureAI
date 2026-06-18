from fastapi import APIRouter, HTTPException, status
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, VerificationError, InvalidHashError
from jose import jwt
from datetime import datetime, timedelta

from app.core.config import settings
from app.core.database import supabase
from app.models.schemas import UserRegister, UserLogin, TokenResponse, UserResponse

router = APIRouter(prefix="/auth", tags=["Auth"])

ph = PasswordHasher()
MAX_PASSWORD_LENGTH = 32


def hash_password(password: str) -> str:
    return ph.hash(password)


def verify_password(plain: str, hashed: str) -> bool:
    try:
        ph.verify(hashed, plain)
        return True
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(payload: UserRegister):
    if len(payload.password) < 8:
        raise HTTPException(status_code=422, detail="密碼至少需要 8 個字元")
    if len(payload.password) > MAX_PASSWORD_LENGTH:
        raise HTTPException(status_code=422, detail=f"密碼不可超過 {MAX_PASSWORD_LENGTH} 個字元")

    existing = supabase.table("users").select("id").eq("email", payload.email).execute()
    if existing.data:
        raise HTTPException(status_code=400, detail="此 Email 已被註冊")

    new_user = {
        "email": payload.email,
        "password_hash": hash_password(payload.password),
        "full_name": getattr(payload, "full_name", None),
        "company_name": payload.company_name,
        "is_paid": False,
    }
    result = supabase.table("users").insert(new_user).execute()
    if not result.data:
        raise HTTPException(status_code=500, detail="建立帳號失敗，請稍後再試")

    user_data = result.data[0]
    token = create_access_token({"sub": user_data["id"], "email": user_data["email"]})
    return TokenResponse(
        access_token=token,
        user=UserResponse(
            id=user_data["id"],
            email=user_data["email"],
            company_name=user_data.get("company_name"),
            full_name=user_data.get("full_name"),
            is_paid=user_data.get("is_paid", False),
        )
    )


@router.post("/login", response_model=TokenResponse)
async def login(payload: UserLogin):
    if len(payload.password) > MAX_PASSWORD_LENGTH:
        raise HTTPException(status_code=422, detail=f"密碼不可超過 {MAX_PASSWORD_LENGTH} 個字元")

    result = supabase.table("users").select("*").eq("email", payload.email).execute()
    if not result.data:
        raise HTTPException(status_code=401, detail="Email 或密碼錯誤")

    user_data = result.data[0]

    if not verify_password(payload.password, user_data["password_hash"]):
        raise HTTPException(status_code=401, detail="Email 或密碼錯誤")

    token = create_access_token({"sub": user_data["id"], "email": user_data["email"]})
    return TokenResponse(
        access_token=token,
        user=UserResponse(
            id=user_data["id"],
            email=user_data["email"],
            company_name=user_data.get("company_name"),
            full_name=user_data.get("full_name"),
            is_paid=user_data.get("is_paid", False),
        )
    )