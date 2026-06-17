from supabase import create_client, Client
from app.core.config import settings


def get_supabase() -> Client:
    """取得 Supabase client 實例"""
    client: Client = create_client(
        settings.SUPABASE_URL,
        settings.SUPABASE_KEY,
    )
    return client


# 單例，供各模組直接 import 使用
supabase: Client = get_supabase()
