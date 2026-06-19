"""
quote.py — AI 報價端點（Session 14）
"""
import json
import os
import re
import tempfile
import time
import urllib.parse
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt

from app.core.config import settings
from app.core.database import supabase
from app.services.attachment_handler import get_storage_bytes

router = APIRouter(prefix="/api/quote", tags=["Quote"])
security = HTTPBearer(auto_error=False)


def get_current_user_optional(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
):
    if not credentials:
        return None
    try:
        payload = jwt.decode(
            credentials.credentials, settings.SECRET_KEY, algorithms=[settings.ALGORITHM]
        )
        return {"id": payload.get("sub"), "email": payload.get("email")}
    except JWTError:
        return None


def _encode_storage_path(path: str) -> str:
    """
    把 storage path 中每一段 filename 做 URL encode（保留 /、-、_、.）。
    用來修正舊 logs 的中文 storage_path。
    例：user_id/log_id/AS-6-加工圖.STEP
     → user_id/log_id/AS-6-%E5%8A%A0%E5%B7%A5%E5%9C%96.STEP
    """
    parts = path.split("/")
    encoded_parts = [urllib.parse.quote(p, safe="-_.") for p in parts]
    return "/".join(encoded_parts)


# ── STEP 解析 ──────────────────────────────────────────────────────────────────

def parse_step_with_cadquery(step_path: str) -> Optional[dict]:
    try:
        import cadquery as cq

        shape = cq.importers.importStep(step_path)
        solid = shape.val()
        volume_mm3 = solid.Volume()
        volume_cm3 = volume_mm3 / 1000
        bb = solid.BoundingBox()
        lx = round(bb.xmax - bb.xmin, 2)
        ly = round(bb.ymax - bb.ymin, 2)
        lz = round(bb.zmax - bb.zmin, 2)
        face_count = len(solid.Faces())
        edge_count = len(solid.Edges())

        holes = []
        for face in solid.Faces():
            if face.geomType() == "CYLINDER":
                try:
                    surf = face.geomAdaptor()
                    radius_mm = round(surf.Radius(), 3)
                    diameter_mm = round(radius_mm * 2, 3)
                    fbb = face.BoundingBox()
                    depth_mm = round(max(
                        fbb.xmax - fbb.xmin,
                        fbb.ymax - fbb.ymin,
                        fbb.zmax - fbb.zmin,
                    ), 2)
                    min_dim = min(lx, ly, lz)
                    if 0.5 < diameter_mm < min_dim * 0.9:
                        holes.append({"diameter_mm": diameter_mm, "depth_mm": depth_mm})
                except Exception:
                    continue

        merged: list = []
        for h in sorted(holes, key=lambda x: x["diameter_mm"]):
            if merged and abs(h["diameter_mm"] - merged[-1]["diameter_mm"]) < 0.2:
                merged[-1]["count"] = merged[-1].get("count", 1) + 1
                merged[-1]["depth_mm"] = max(merged[-1]["depth_mm"], h["depth_mm"])
            else:
                merged.append({**h, "count": 1})

        bb_volume = lx * ly * lz
        shape_factor_calc = round(volume_cm3 / (bb_volume / 1000), 3) if bb_volume > 0 else 1.0

        return {
            "length_mm": lx, "width_mm": ly, "height_mm": lz,
            "volume_cm3": round(volume_cm3, 4),
            "face_count": face_count, "edge_count": edge_count,
            "holes": merged, "shape_factor_calc": shape_factor_calc,
            "source": "cadquery",
        }
    except Exception:
        return _parse_step_bbox_fallback(step_path)


def _parse_step_bbox_fallback(step_path: str) -> Optional[dict]:
    try:
        with open(step_path, "r", encoding="utf-8", errors="ignore") as f:
            text = f.read()
    except Exception:
        return None

    pattern = re.compile(
        r"CARTESIAN_POINT\s*\([^,]*,\s*\(\s*([-\d.eE+]+)\s*,\s*([-\d.eE+]+)\s*,\s*([-\d.eE+]+)\s*\)",
        re.IGNORECASE,
    )
    xs, ys, zs = [], [], []
    for m in pattern.finditer(text):
        try:
            xs.append(float(m.group(1)))
            ys.append(float(m.group(2)))
            zs.append(float(m.group(3)))
        except ValueError:
            continue

    if len(xs) < 4:
        return None
    lx, ly, lz = max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs)
    if lx <= 0 or ly <= 0 or lz <= 0:
        return None

    return {
        "length_mm": round(lx, 2), "width_mm": round(ly, 2), "height_mm": round(lz, 2),
        "volume_cm3": round(lx * ly * lz / 1000, 4),
        "holes": [], "face_count": 0, "shape_factor_calc": 1.0,
        "source": "bbox_fallback",
    }


# ── 從 email_log 取附件 bytes ──────────────────────────────────────────────────

def _load_attachments_from_email_log(email_log_id: str, user_id: str) -> dict:
    """
    從 email_log 的 attachments JSONB 欄位取得 storage_path + signed_url，
    下載 bytes 回傳給報價端點。

    ★ 修正：
      1. 傳 signed_url 給 get_storage_bytes（PDF 走 signed URL，最快最可靠）
      2. storage_path 自動 URL-encode（修正舊 logs 中文路徑無法產 signed URL）
    """
    result_data = {
        "drawing_bytes":    None,
        "drawing_mime":     "image/jpeg",
        "drawing_filename": None,
        "step_bytes":       None,
        "step_filename":    None,
    }

    try:
        log_result = (
            supabase.table("email_logs")
            .select("attachments")
            .eq("id", email_log_id)
            .eq("user_id", user_id)
            .execute()
        )
        if not log_result.data:
            print(f"[quote] email_log {email_log_id[:8]} not found")
            return result_data

        attachments = log_result.data[0].get("attachments") or []
        print(f"[quote] Found {len(attachments)} attachments in log {email_log_id[:8]}")

        for att in attachments:
            att_type   = att.get("type")
            filename   = att.get("filename", "")
            signed_url = att.get("url")  # 可能是 None（STEP 中文檔名）

            # storage_path：優先用 DB 存的，無則重建
            raw_path = att.get("storage_path")
            if not raw_path and filename:
                raw_path = f"{user_id}/{email_log_id}/{filename}"

            if not raw_path:
                continue

            # ★ 對舊 logs 的中文 storage_path 做 URL encode（段落分開 encode）
            encoded_path = _encode_storage_path(raw_path)
            if encoded_path != raw_path:
                print(f"[quote] Path encoded: {raw_path} → {encoded_path}")

            # 圖紙（image / pdf）
            if att_type in ("image", "pdf") and result_data["drawing_bytes"] is None:
                file_bytes = get_storage_bytes(encoded_path, signed_url)
                if file_bytes:
                    result_data["drawing_bytes"]    = file_bytes
                    result_data["drawing_filename"] = filename
                    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
                    result_data["drawing_mime"] = (
                        "application/pdf" if ext == "pdf"
                        else "image/png"  if ext == "png"
                        else "image/jpeg"
                    )
                    print(f"[quote] ✅ drawing loaded: {filename} ({len(file_bytes):,} bytes)")
                else:
                    print(f"[quote] ❌ drawing FAILED: {filename} path={encoded_path}")

            # STEP
            elif att_type == "step" and result_data["step_bytes"] is None:
                file_bytes = get_storage_bytes(encoded_path, signed_url)
                if file_bytes:
                    result_data["step_bytes"]    = file_bytes
                    result_data["step_filename"] = filename
                    print(f"[quote] ✅ STEP loaded: {filename} ({len(file_bytes):,} bytes)")
                else:
                    print(f"[quote] ❌ STEP FAILED: {filename} path={encoded_path}")

    except Exception as e:
        print(f"[quote] _load_attachments error: {e}")

    return result_data


# ── 主要端點 ────────────────────────────────────────────────────────────────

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
    email_log_id: Optional[str] = Form(None),
    drawing: Optional[UploadFile] = File(None),
    step_file: Optional[UploadFile] = File(None),
    current_user: Optional[dict] = Depends(get_current_user_optional),
):
    process_ids_list = json.loads(process_ids)
    finish_ids_list  = json.loads(finish_ids)

    mat_result = supabase.table("materials").select("*").eq("id", material_id).execute()
    if not mat_result.data:
        raise HTTPException(status_code=400, detail="無效的材質 ID")
    mat = mat_result.data[0]

    procs = (supabase.table("processes").select("*").in_("id", process_ids_list).execute()).data or []
    fins  = (supabase.table("finishes").select("*").in_("id", finish_ids_list).execute()).data or []
    if not procs:
        raise HTTPException(status_code=400, detail="製程 ID 無效")
    if not fins:
        raise HTTPException(status_code=400, detail="表面處理 ID 無效")

    caps = (
        supabase.table("process_capability")
        .select("*").eq("material_id", material_id)
        .in_("process_id", process_ids_list).execute()
    ).data or []
    difficulty = max((c["difficulty"] for c in caps), default=1.0)
    cap_notes  = "、".join(c["note"] for c in caps) if caps else "無特殊注意事項"

    # ── 附件準備 ──
    drawing_bytes     = None
    drawing_mime      = "image/jpeg"
    step_bytes_data   = None
    attachment_source = "none"

    if email_log_id and current_user:
        loaded = _load_attachments_from_email_log(email_log_id, current_user["id"])
        if loaded["drawing_bytes"]:
            drawing_bytes     = loaded["drawing_bytes"]
            drawing_mime      = loaded["drawing_mime"]
            attachment_source = f"email_log:{email_log_id[:8]}"
        if loaded["step_bytes"]:
            step_bytes_data   = loaded["step_bytes"]
            attachment_source = f"email_log:{email_log_id[:8]}"

    if drawing:
        drawing_bytes = await drawing.read()
        ext = (drawing.filename or "").lower().split(".")[-1]
        drawing_mime  = "application/pdf" if ext == "pdf" else "image/jpeg"
        attachment_source = "upload"

    if step_file:
        step_bytes_data   = await step_file.read()
        attachment_source = "upload"

    # ── STEP 解析 ──
    step_info: Optional[dict] = None
    if step_bytes_data:
        step_filename = (step_file.filename if step_file else None) or "model.step"
        suffix = "." + step_filename.split(".")[-1] if "." in step_filename else ".step"
        tmp_path = None
        try:
            with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
                tmp.write(step_bytes_data)
                tmp_path = tmp.name
            step_info = parse_step_with_cadquery(tmp_path)
        except Exception:
            step_info = None
        finally:
            if tmp_path:
                try: os.unlink(tmp_path)
                except Exception: pass

    # ── 尺寸 & 重量 ──
    if step_info:
        vol_cm3    = step_info["volume_cm3"]
        dim_source = "STEP"
        dim_note   = f"外框 {step_info['length_mm']} x {step_info['width_mm']} x {step_info['height_mm']} mm"
    elif length_mm > 0 and width_mm > 0 and height_mm > 0:
        vol_cm3    = (length_mm * width_mm * height_mm / 1000) * shape_factor
        dim_source = "手動"
        dim_note   = f"{length_mm} x {width_mm} x {height_mm} mm"
    else:
        vol_cm3    = 0
        dim_source = "無"
        dim_note   = "未提供尺寸"

    weight_g  = vol_cm3 * float(mat["density"]) if vol_cm3 > 0 else 0
    weight_kg = weight_g / 1000
    mat_cost  = weight_kg * float(mat["unit_price"]) * quantity if vol_cm3 > 0 else 0
    has_dim_info = vol_cm3 > 0

    proc_base      = sum(float(p["base_cost"]) for p in procs) * difficulty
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

    tooling_base = sum(
        float(p["base_cost"]) * float(p["tooling_factor"])
        for p in procs if float(p["tooling_factor"]) > 1
    )
    tooling_low  = round(tooling_base * 0.8)
    tooling_high = round(tooling_base * 1.2)
    has_tooling  = tooling_base > 0

    proc_names   = "、".join(p["name"] for p in procs)
    proc_types   = "、".join(set(p.get("type", "") for p in procs))
    fin_names    = "、".join(f["name"] for f in fins)
    fin_unit_sum = sum(float(f["unit_cost"]) for f in fins)
    mat_desc     = mat.get("desc", mat.get("description", ""))

    # ── Prompt 組裝 ──
    step_section = ""
    if step_info:
        holes_lines = ""
        if step_info.get("holes"):
            holes_lines = "\n- 偵測孔位：\n" + "\n".join(
                f"  Phi{h['diameter_mm']}mm x 深{h['depth_mm']}mm，共{h.get('count',1)}個"
                for h in step_info["holes"]
            )
        step_section = (
            "\nSTEP 3D 檔解析（" + step_info.get("source","cadquery") + "）：\n"
            "- 外框尺寸：" + f"{step_info['length_mm']} x {step_info['width_mm']} x {step_info['height_mm']} mm\n"
            "- 真實體積：" + f"{step_info['volume_cm3']} cm3\n"
            "- 面數/邊數：" + f"{step_info.get('face_count','?')} 面 / {step_info.get('edge_count','?')} 邊\n"
            "- shape_factor 計算值：" + f"{step_info.get('shape_factor_calc','?')}\n"
            "- 預估重量：" + f"{round(weight_g,1)} g"
            + holes_lines + "\n"
        )

    if has_dim_info:
        dim_line = f"{round(weight_g,1)} g（體積 {round(vol_cm3,2)} cm3，來源：{dim_source}）"
    elif drawing_bytes:
        dim_line = f"請從圖紙讀取尺寸自行估算，材質密度 {mat['density']} g/cm3"
    else:
        dim_line = "無尺寸且無圖紙，原料費無法計算"

    tooling_line = (
        "（請依要素估算）外形尺寸/鋼材費/模穴數/複雜度加成/給出費用範圍"
        if has_tooling else "無（此製程不需模具）"
    )

    drawing_section = ""
    if drawing_bytes:
        drawing_section = (
            f"\n【圖紙分析（來源：{attachment_source}）】\n"
            "請從圖紙讀取幾何與標注，條列：\n"
            "1. 材料利用率\n2. 公差與幾何風險\n3. 工序數\n4. 孔位孔徑（所有孔徑/深度/螺紋）"
        )

    step_analysis_section = ""
    if step_info:
        step_analysis_section = (
            "\n【3D 檔分析】\n條列：\n"
            "1. 拆模可行性\n2. 孔位孔徑\n"
            f"3. 形狀係數建議（目前 {shape_factor}，cadquery 計算值 {step_info.get('shape_factor_calc','?')}）"
        )

    mat_cost_per_unit = round(mat_cost / quantity) if quantity and has_dim_info else 0
    fin_min_charge    = round(float(fins[0]["min_charge"])) if fins else 0

    prompt = (
        "你是一位有20年經驗的台灣工業零件報價工程師。請用繁體中文回覆，語氣專業簡潔。\n\n"
        "【產品規格】\n"
        f"- 產品名稱：{product_name}\n"
        f"- 材質：{mat['name']}" + (f"（{mat_desc}）" if mat_desc else "") + "\n"
        f"- 製程：{proc_names}（{proc_types}）\n"
        f"- 數量：{quantity} 件\n"
        f"- 表面處理：{fin_names}\n"
        f"- 尺寸來源：{dim_source} — {dim_note}\n"
        + step_section +
        "\n【系統計算結果（直接採用，禁止自行重算）】\n"
        f"- 材質單價：{mat['unit_price']} NTD/kg，密度：{mat['density']} g/cm3\n"
        f"- 推算單件重量：{dim_line}\n"
        f"- 製程難度係數：{difficulty}（{cap_notes}）\n"
        f"- 製程基礎成本：{sum(float(p['base_cost']) for p in procs):,.0f} NTD\n"
        f"- 表面處理單件成本：{fin_unit_sum} NTD/件\n"
        f"- 系統初估總成本：NT${estimated:,.0f}，單件：NT${unit_cost:,.1f}\n\n"
        "【報價建議範圍】\n"
        "清單式，若值為0補估並標（AI估算）：\n"
        f"- 原料費用：NT${mat_cost_per_unit if has_dim_info else '（依圖紙估算）'} /件\n"
        f"- 模具費用：{tooling_line}\n"
        "- 夾治具費用：（估算）\n"
        "- 加工費用：（依難度係數估算）\n"
        f"- 表面處理費用：NT${fin_min_charge} 起\n"
        "- 單件報價建議：加總上浮15-25%（AI估算）\n\n"
        "【製程風險提醒】\n條列3點，每點一句話。\n\n"
        "【建議注意事項】\n條列3點，每點一句話。\n"
        + drawing_section + step_analysis_section
    )

    # ── Gemini（503 retry）──
    if not settings.GEMINI_API_KEY:
        ai_text = "（GEMINI_API_KEY 未設定）"
    else:
        try:
            from google import genai as gai
            from google.genai import types as gtypes

            client   = gai.Client(api_key=settings.GEMINI_API_KEY)
            ai_text  = ""
            last_err = None
            for attempt in range(3):
                try:
                    contents: list = [prompt]
                    if drawing_bytes:
                        contents = [
                            gtypes.Part.from_bytes(data=drawing_bytes, mime_type=drawing_mime),
                            prompt,
                        ]
                    response = client.models.generate_content(model="gemini-2.5-flash", contents=contents)
                    ai_text  = response.text
                    break
                except Exception as ex:
                    last_err = str(ex)
                    is_retryable = any(k in last_err.lower() for k in ["503","overloaded","unavailable","429"])
                    if is_retryable and attempt < 2:
                        time.sleep(5 * (attempt + 1))
                    else:
                        break

            if not ai_text:
                ai_text = f"⚠️ AI 分析暫時不可用（{(last_err or '')[:60]}），以下為系統估算結果。"

        except ImportError:
            ai_text = "（google-genai 未安裝）"

    # ── 解析段落 ──
    sections = {"quote_range": "", "process_risk": "", "suggestions": "", "drawing_analysis": ""}
    current  = None
    for line in ai_text.splitlines():
        s = line.strip()
        if   "報價建議範圍" in s:                                      current = "quote_range"
        elif "製程風險提醒" in s:                                      current = "process_risk"
        elif "建議注意事項" in s:                                      current = "suggestions"
        elif "圖紙分析" in s or "3D 檔分析" in s or "3D檔分析" in s:  current = "drawing_analysis"
        elif current:
            sections[current] += line + "\n"

    if not any(sections.values()):
        sections["quote_range"] = ai_text

    # ── 存 DB ──
    if current_user:
        try:
            rfq_record = {
                "user_id": current_user["id"], "product_name": product_name,
                "material": mat["name"], "processes": proc_names,
                "quantity": quantity, "status": "已報價",
                "unit_price": round(unit_cost, 1), "total_price": round(estimated),
            }
            if email_log_id:
                rfq_record["email_log_id"] = email_log_id

            rfq_result = supabase.table("rfq_inbox").insert(rfq_record).execute()
            if rfq_result.data:
                rfq_id = rfq_result.data[0]["id"]
                supabase.table("quotes").insert({
                    "user_id": current_user["id"], "rfq_id": rfq_id,
                    "unit_price": round(unit_cost, 1), "total_price": round(estimated),
                    "ai_output": json.dumps({
                        "quote_range":       sections["quote_range"].strip(),
                        "process_risk":      sections["process_risk"].strip(),
                        "suggestions":       sections["suggestions"].strip(),
                        "drawing_analysis":  sections["drawing_analysis"].strip(),
                        "weight_g": round(weight_g, 1), "mat_cost": round(mat_cost),
                        "dim_source": dim_source, "step_parsed": step_info,
                        "has_tooling": has_tooling, "tooling_low": tooling_low,
                        "tooling_high": tooling_high, "difficulty": difficulty,
                        "cap_note": cap_notes, "attachment_source": attachment_source,
                    }, ensure_ascii=False),
                }).execute()
        except Exception as save_err:
            print(f"[quote] Save to DB failed (non-fatal): {save_err}")

    return {
        "product_name": product_name, "material": mat["name"],
        "processes": proc_names, "finishes": fin_names, "quantity": quantity,
        "weight_g": round(weight_g, 1), "mat_cost": round(mat_cost),
        "estimated_cost": round(estimated), "unit_cost": round(unit_cost, 1),
        "tooling_low": tooling_low, "tooling_high": tooling_high,
        "has_tooling": has_tooling, "difficulty": difficulty, "cap_note": cap_notes,
        "dim_source": dim_source, "step_parsed": step_info,
        "attachment_source": attachment_source, "ai_output": sections,
    }
