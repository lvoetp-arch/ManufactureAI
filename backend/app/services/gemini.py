from app.core.config import settings


def init_gemini():
    """初始化 Gemini client（新版 google-genai SDK 不需要預先初始化）"""
    pass  # google-genai SDK 在呼叫時直接傳入 api_key，不需要 configure
