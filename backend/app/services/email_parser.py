"""
email_parser.py — 用 Gemini 清洗詢價信件內容

萃取欄位：
  product_name  品名
  material      材質
  processes     加工方式（字串，多個用逗號分隔）
  quantity      數量（整數）
  surface_finish 表面處理
  dimensions    尺寸描述
  notes         備註/其他需求
"""

import json
import re
from google import genai
from google.genai import types

from app.core.config import settings


async def parse_email_with_gemini(subject: str, body: str) -> dict:
    """
    用 Gemini 清洗一封詢價信，回傳結構化 dict。
    若 Gemini 無法判斷某欄位，該欄位值為 null。
    """
    if not settings.GEMINI_API_KEY:
        return _fallback_parse(subject, body)

    client = genai.Client(api_key=settings.GEMINI_API_KEY)

    prompt = f"""你是一位製造業詢價單清洗專家。
以下是一封客戶詢價信件，請從中萃取以下欄位，回傳純 JSON（不要 Markdown、不要多餘文字）：

欄位定義：
- product_name: 產品名稱或零件名（字串）
- material: 材質，例如「鋁合金 6061」「SUS304」「POM」（字串）
- processes: 加工方式，例如「CNC 車削」「銑削」「鑽孔」（字串，多個用逗號）
- quantity: 數量（整數，無法判斷則為 null）
- surface_finish: 表面處理，例如「陽極氧化」「電鍍」「噴砂」（字串）
- dimensions: 尺寸描述（字串，原文保留即可）
- notes: 其他備註或特殊需求（字串）

信件主旨：{subject}

信件內文：
{body[:3000]}

請回傳純 JSON，例如：
{{"product_name":"軸承座","material":"鋁合金6061","processes":"CNC 車削,鑽孔","quantity":50,"surface_finish":"陽極氧化","dimensions":"100x50x30mm","notes":"需提供材料證明"}}"""

    try:
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
            config=types.GenerateContentConfig(
                temperature=0.1,
                max_output_tokens=512,
            ),
        )
        raw = response.text.strip()
        # 移除可能的 markdown code block
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw)
        return json.loads(raw)
    except Exception as e:
        # Gemini 失敗時回傳基本資訊
        return _fallback_parse(subject, body)


def _fallback_parse(subject: str, body: str) -> dict:
    """Gemini 不可用時的備援解析（簡單關鍵字萃取）"""
    result = {
        "product_name": subject,
        "material": None,
        "processes": None,
        "quantity": None,
        "surface_finish": None,
        "dimensions": None,
        "notes": body[:200] if body else None,
    }

    # 簡單數量萃取
    qty_match = re.search(r"(\d+)\s*(?:件|個|pcs|PCS|片|套)", body or "")
    if qty_match:
        try:
            result["quantity"] = int(qty_match.group(1))
        except ValueError:
            pass

    return result
