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


# ── 常見材質關鍵字（輔助 fallback 解析）────────────────────────────────────────
MATERIAL_PATTERNS = [
    r'鋁合金\s*\d{4}', r'AL\s*\d{4}', r'A\d{4}',
    r'不鏽鋼|SUS\s*\d{3}', r'碳鋼|S\d{2}C', r'鐵|鋼',
    r'銅|黃銅|紅銅|C\d{4}', r'鈦合金|Ti',
    r'POM|PA\d*|ABS|PC|PP|PE|PEEK|尼龍|塑膠',
    r'7075|6061|6063|2024|5052',
]

PROCESS_PATTERNS = [
    r'CNC[車銑鑽磨]?', r'車[削床加工]+', r'銑[削床加工]+',
    r'鑽孔', r'攻牙', r'磨床', r'放電', r'線切割',
    r'鈑金', r'沖壓', r'折彎', r'焊接', r'鑄造', r'鍛造',
    r'3D列印', r'雷射切割',
]

FINISH_PATTERNS = [
    r'陽極氧化', r'硬陽', r'電鍍', r'噴砂', r'噴漆', r'烤漆',
    r'鍍鋅', r'鍍鎳', r'鍍鉻', r'發黑', r'磷化',
]


async def parse_email_with_gemini(subject: str, body: str) -> dict:
    """
    用 Gemini 清洗一封詢價信，回傳結構化 dict。
    若 Gemini 無法判斷某欄位，該欄位值為 null。
    """
    if not settings.GEMINI_API_KEY:
        return _fallback_parse(subject, body)

    # 合併主旨+內文，讓 Gemini 有更多上下文
    full_text = f"主旨：{subject}\n\n內文：{body[:4000]}"

    client = genai.Client(api_key=settings.GEMINI_API_KEY)

    prompt = f"""你是製造業詢價單資料萃取專家。請從以下信件中精確萃取製造相關資訊。

【重要規則】
1. 即使資訊寫在同一行、格式不標準、或用冒號/頓號分隔，也必須仔細解析
2. 材質常見格式：「鋁合金 6061」「AL6061」「SUS304」「不鏽鋼304」「碳鋼S45C」「黃銅C3604」
3. 加工常見格式：「CNC車削」「CNC銑削」「鑽孔」「攻牙」「線切割」「放電加工」
4. 表面處理常見：「陽極氧化」「硬陽」「電鍍」「噴砂」「發黑」
5. 數量：找數字後面跟著「件/個/pcs/PCS/片/套/組」的數值
6. 尺寸：找「長x寬x高」「直徑」「mm」相關描述
7. 若某欄位確實找不到，填 null，不要猜測

【輸出格式】
只回傳純 JSON，不要有任何 Markdown、說明文字或前後綴：

{{
  "product_name": "零件或產品名稱（去掉「詢價」「報價」等前綴詞，取實際品名）",
  "material": "材質（標準化寫法，如：鋁合金 6061、SUS304、碳鋼 S45C）",
  "processes": "加工方式（多個用逗號分隔，如：CNC 車削, 鑽孔, 攻牙）",
  "quantity": 數量整數或null,
  "surface_finish": "表面處理（如：陽極氧化、電鍍鎳）",
  "dimensions": "尺寸描述（保留原文，如：100 x 50 x 30 mm）",
  "notes": "其他需求或備註"
}}

【待解析信件】
{full_text}"""

    try:
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
            config=types.GenerateContentConfig(
                temperature=0.0,   # 設為 0，要求確定性輸出
                max_output_tokens=1024,
            ),
        )
        raw = response.text.strip()
        # 移除可能的 markdown code block
        raw = re.sub(r'^```(?:json)?\s*', '', raw)
        raw = re.sub(r'\s*```$', '', raw)
        raw = raw.strip()

        result = json.loads(raw)

        # 後處理：product_name 去掉詢價/報價前綴
        if result.get("product_name"):
            result["product_name"] = _clean_product_name(result["product_name"])

        # 後處理：尺寸字串解析成三個數字
        dims_str = result.get("dimensions", "")
        if dims_str:
            dm = re.search(
                r'(\d+(?:\.\d+)?)\s*[xX×*\u00d7]\s*(\d+(?:\.\d+)?)\s*[xX×*\u00d7]\s*(\d+(?:\.\d+)?)',
                dims_str
            )
            if dm:
                result["length_mm"] = float(dm.group(1))
                result["width_mm"]  = float(dm.group(2))
                result["height_mm"] = float(dm.group(3))

        return result

    except json.JSONDecodeError:
        # Gemini 輸出不是合法 JSON，嘗試用 fallback
        return _fallback_parse(subject, body)
    except Exception as e:
        print(f"[email_parser] Gemini error: {e}")
        return _fallback_parse(subject, body)


def _clean_product_name(name: str) -> str:
    """去除品名中的詢價/報價等前綴"""
    prefixes = ['詢價 - ', '詢價-', '詢價：', '詢價:', '報價 - ', '報價-', '報價：', '報價:',
                'RE:', 'Re:', 'FW:', 'Fw:', '回覆：', '轉寄：']
    for prefix in prefixes:
        if name.startswith(prefix):
            name = name[len(prefix):].strip()
    return name


def _fallback_parse(subject: str, body: str) -> dict:
    """Gemini 不可用或失敗時的備援解析（正規表達式萃取）"""
    text = f"{subject} {body}"

    result = {
        "product_name": _clean_product_name(subject),
        "material": None,
        "processes": None,
        "quantity": None,
        "surface_finish": None,
        "dimensions": None,
        "notes": None,
    }

    # 數量萃取
    qty_match = re.search(r'(\d+)\s*(?:件|個|pcs|PCS|片|套|組)', text)
    if qty_match:
        try:
            result["quantity"] = int(qty_match.group(1))
        except ValueError:
            pass

    # 材質萃取
    for pattern in MATERIAL_PATTERNS:
        m = re.search(pattern, text, re.IGNORECASE)
        if m:
            result["material"] = m.group(0).strip()
            break

    # 加工方式萃取
    found_processes = []
    for pattern in PROCESS_PATTERNS:
        m = re.search(pattern, text, re.IGNORECASE)
        if m and m.group(0) not in found_processes:
            found_processes.append(m.group(0).strip())
    if found_processes:
        result["processes"] = ", ".join(found_processes)

    # 表面處理萃取
    for pattern in FINISH_PATTERNS:
        m = re.search(pattern, text)
        if m:
            result["surface_finish"] = m.group(0).strip()
            break

    # 尺寸萃取 + 解析成三個數字
    dim_match = re.search(
        r'(\d+(?:\.\d+)?)\s*[xX×*]\s*(\d+(?:\.\d+)?)\s*[xX×*]\s*(\d+(?:\.\d+)?)\s*(?:mm|MM|公厘)?',
        text
    )
    if dim_match:
        result["dimensions"] = f"{dim_match.group(1)} x {dim_match.group(2)} x {dim_match.group(3)} mm"
        result["length_mm"] = float(dim_match.group(1))
        result["width_mm"]  = float(dim_match.group(2))
        result["height_mm"] = float(dim_match.group(3))

    # 品名關鍵字萃取（從內文找「品名：xxx」格式）
    name_match = re.search(r'品名[：:]\s*([^\s，,。\n]+)', text)
    if name_match:
        result["product_name"] = name_match.group(1).strip()

    return result
