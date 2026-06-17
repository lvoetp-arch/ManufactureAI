import google.generativeai as genai
from app.core.config import settings


def init_gemini():
    """初始化 Gemini client"""
    if settings.GEMINI_API_KEY:
        genai.configure(api_key=settings.GEMINI_API_KEY)


async def generate_quote_suggestion(
    product_name: str,
    material: str,
    quantity: int,
) -> str:
    """
    使用 Gemini 生成報價建議

    Args:
        product_name: 產品名稱
        material: 材料
        quantity: 數量

    Returns:
        AI 生成的報價分析文字
    """
    if not settings.GEMINI_API_KEY:
        return "（Gemini API Key 未設定，跳過 AI 報價建議）"

    try:
        model = genai.GenerativeModel("gemini-1.5-flash")
        prompt = f"""
你是一位資深製造業報價工程師，請根據以下詢價資訊提供報價建議：

產品名稱：{product_name}
材料：{material}
數量：{quantity} 件

請提供：
1. 建議單價範圍（USD）
2. 主要成本考量
3. 交期建議
4. 注意事項

請用繁體中文回答，格式簡潔專業。
"""
        response = model.generate_content(prompt)
        return response.text

    except Exception as e:
        return f"AI 報價建議生成失敗：{str(e)}"
