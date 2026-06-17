import json
import time
from typing import Optional
from fastapi import APIRouter, HTTPException, UploadFile, File, Form, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import jwt, JWTError
from app.core.config import settings
from app.core.database import supabase

router = APIRouter(prefix="/api/quote", tags=["Quote"])
security = HTTPBearer(auto_error=False)

def get_current_user_optional(credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)):
    if not credentials:
        return None
    try:
        payload = jwt.decode(credentials.credentials, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        return {"id": payload.get("sub"), "email": payload.get("email")}
    except JWTError:
        return None

@router.post("")
async def get_quote(
    product_name: str = Form(...),
    material_id: int = Form(...),
    process_ids: str = Form(...),
    quantity: int = Form(...),
    finish_ids: str = Form(...),
    length_mm: float = Form(0),
    width_mm: float = Form(0),
    height_mm: float = Form(0),
    shape_factor: float = Form(1.0),
    drawing: Optional[UploadFile] = File(None),
    current_user: Optional[dict] = Depends(get_current_user_optional),
):
    process_ids_list = json.loads(process_ids)
    finish_ids_list = json.loads(finish_ids)

    mat_result = supabase.table("materials").select("*").eq("id", material_id).execute()
    if not mat_result.data:
        raise HTTPException(status_code=400, detail="無效的材質 ID")
    mat = mat_result.data[0]

    proc_result = supabase.table("processes").select("*").in_("id", process_ids_list).execute()
    procs = proc_result.data or []
    fin_result = supabase.table("finishes").select("*").in_("id", finish_ids_list).execute()
    fins = fin_result.data or []

    if not procs:
        raise HTTPException(status_code=400, detail="製程 ID 無效")
    if not fins:
        raise HTTPException(status_code=400, detail="表面處理 ID 無效")

    caps_result = (
        supabase.table("process_capability")
        .select("*").eq("material_id", material_id)
        .in_("process_id", process_ids_list).execute()
    )
    caps = caps_result.data or []
    difficulty = max((c["difficulty"] for c in caps), default=1.0)
    cap_notes = "、".join(c["note"] for c in caps) if caps else "無特殊注意事項"

    has_dimensions = length_mm > 0 and width_mm > 0 and height_mm > 0
    volume_cm3 = (length_mm * width_mm * height_mm / 1000) * shape_factor if has_dimensions else 0
    weight_g = volume_cm3 * float(mat["density"]) if has_dimensions else 0
    weight_kg = weight_g / 1000
    mat_cost = weight_kg * float(mat["unit_price"]) * quantity if has_dimensions else 0
    proc_base = sum(float(p["base_cost"]) for p in procs) * difficulty
    machining_cost = sum(
        weight_kg * 0.05 * difficulty * float(p["rate_per_hour"]) * quantity
        for p in procs if p["type"] == "切削型"
    )
    fin_unit = max(
        sum(float(f["min_charge"]) for f in fins),
        sum(float(f["unit_cost"]) for f in fins) * quantity,
    )
    estimated = mat_cost + proc_base + machining_cost + fin_unit
    unit_cost = estimated / quantity if quantity else 0
    tooling_base = sum(float(p["base_cost"]) * float(p["tooling_factor"]) for p in procs if float(p["tooling_factor"]) > 1)
    tooling_low = round(tooling_base * 0.8)
    tooling_high = round(tooling_base * 1.2)
    has_tooling = tooling_base > 0
    proc_names = "、".join(p["name"] for p in procs)
    fin_names = "、".join(f["name"] for f in fins)

    drawing_bytes = None
    drawing_mime = "image/jpeg"
    if drawing:
        drawing_bytes = await drawing.read()
        ext = (drawing.filename or "").lower().split(".")[-1]
        drawing_mime = "application/pdf" if ext == "pdf" else "image/jpeg"

    mat_cost_per_unit = round(mat_cost / quantity) if quantity and has_dimensions else 0
    prompt = f"""你是一位有20年經驗的台灣工業零件報價工程師。請根據以下規格，用繁體中文提供報價建議。
產品：{product_name}，材質：{mat["name"]}，製程：{proc_names}，數量：{quantity}件
難度係數：{difficulty}，注意：{cap_notes}
初估總成本：{estimated:,.0f} NTD，單件成本：{unit_cost:,.1f} NTD

請輸出：
【報價建議範圍】原料費、模具費、加工費、單件報價建議（上浮15-25%，標註AI估算）
【製程風險提醒】條列3點
【建議注意事項】條列3點
{"【圖紙分析】條列3點：材料利用率、公差風險、工序數" if drawing_bytes else ""}"""

    if not settings.GEMINI_API_KEY:
        ai_text = "（GEMINI_API_KEY 未設定）"
    else:
        try:
            from google import genai
            from google.genai import types as gtypes
            client = genai.Client(api_key=settings.GEMINI_API_KEY)
            ai_text = ""
            for attempt in range(3):
                try:
                    contents = [prompt]
                    if drawing_bytes:
                        contents = [gtypes.Part.from_bytes(data=drawing_bytes, mime_type=drawing_mime), prompt]
                    response = client.models.generate_content(model="gemini-2.5-flash", contents=contents)
                    ai_text = response.text
                    break
                except Exception as e:
                    if attempt < 2:
                        time.sleep(5)
            if not ai_text:
                raise HTTPException(status_code=502, detail="AI 服務暫時無法使用")
        except ImportError:
            ai_text = "（google-generativeai 套件未安裝）"

    sections = {"quote_range": "", "process_risk": "", "suggestions": "", "drawing_analysis": ""}
    current = None
    for line in ai_text.splitlines():
        s = line.strip()
        if "報價建議範圍" in s: current = "quote_range"
        elif "製程風險提醒" in s: current = "process_risk"
        elif "建議注意事項" in s: current = "suggestions"
        elif "圖紙分析" in s: current = "drawing_analysis"
        elif current: sections[current] += line + "\n"
    if not any(sections.values()):
        sections["quote_range"] = ai_text

    return {
        "product_name": product_name,
        "material": mat["name"],
        "processes": proc_names,
        "finishes": fin_names,
        "quantity": quantity,
        "weight_g": round(weight_g, 1),
        "mat_cost": round(mat_cost),
        "estimated_cost": round(estimated),
        "unit_cost": round(unit_cost, 1),
        "tooling_low": tooling_low,
        "tooling_high": tooling_high,
        "has_tooling": has_tooling,
        "difficulty": difficulty,
        "cap_note": cap_notes,
        "ai_output": sections,
    }
