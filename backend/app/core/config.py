from pydantic_settings import BaseSettings
from typing import List


class Settings(BaseSettings):
    APP_NAME: str = "ManufactureAI"
    APP_ENV: str = "development"
    DEBUG: bool = True
    SECRET_KEY: str = "change-me-in-production"

    # Supabase
    SUPABASE_URL: str = ""
    SUPABASE_KEY: str = ""

    # Gemini
    GEMINI_API_KEY: str = ""

    # Server
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    ALLOWED_ORIGINS: str = "http://localhost:3000,http://localhost:5173"

    # JWT
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440
    ALGORITHM: str = "HS256"

    # Google OAuth (Gmail)
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    GOOGLE_REDIRECT_URI: str = "http://localhost:8000/auth/gmail/callback"
    FRONTEND_URL: str = "http://localhost:3000"

    # Stripe（保留，未來英文版用）
    STRIPE_SECRET_KEY: str = ""
    STRIPE_WEBHOOK_SECRET: str = ""
    STRIPE_PRO_PRICE_ID: str = ""

    # 藍新金流 NewebPay
    NEWEBPAY_MERCHANT_ID: str = ""
    NEWEBPAY_HASH_KEY: str = ""
    NEWEBPAY_HASH_IV: str = ""
    NEWEBPAY_VERSION: str = "2.0"
    # 切換測試 / 正式環境：
    #   測試：https://ccore.newebpay.com/MPG/mpg_gateway
    #   正式：https://core.newebpay.com/MPG/mpg_gateway
    NEWEBPAY_API_URL: str = "https://ccore.newebpay.com/MPG/mpg_gateway"

    # 月繳 / 年繳金額（NT$，整數）
    NEWEBPAY_MONTHLY_AMOUNT: int = 2490
    NEWEBPAY_ANNUAL_AMOUNT: int = 23880

    # Usage limits
    FREE_QUOTE_LIMIT: int = 5  # 免費版每月 AI 報價次數上限

    @property
    def allowed_origins_list(self) -> List[str]:
        return [o.strip() for o in self.ALLOWED_ORIGINS.split(",")]

    @property
    def is_newebpay_sandbox(self) -> bool:
        return "ccore" in self.NEWEBPAY_API_URL

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"


settings = Settings()
