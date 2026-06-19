"""
attachment_handler.py — Gmail 附件下載 + Supabase Storage 上傳 + AI 分析

支援類型：
  圖紙：JPG / PNG / PDF  → Gemini Vision 分析
  3D 檔：STEP / STP      → cadquery 幾何解析（體積、孔位）
"""

import base64
import io
import json
import re
import mimetypes
from typing import Optional
import httpx
from google import genai
from google.genai import types

from app.core.config import settings
from app.core.database import supabase

# ── 支援的附件類型 ─────────────────────────────────────────────────────────────

IMAGE_TYPES = {".jpg", ".jpeg", ".png"}
PDF_TYPES   = {".pdf"}
STEP_TYPES  = {".step", ".stp"}
DRAWING_TYPES = IMAGE_TYPES | PDF_TYPES   # 可送 Gemini Vision 的類型

ALLOWED_EXTENSIONS = DRAWING_TYPES | STEP_TYPES


def _get_ext(filename: str) -> str:
    return "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ""


def _classify(filename: str) -> str:
    """回傳 'image' / 'pdf' / 'step' / 'unknown'"""
    ext = _get_ext(filename)
    if ext in IMAGE_TYPES:  return "image"
    if ext in PDF_TYPES:    return "pdf"
    if ext in STEP_TYPES:   return "step"
    return "unknown"


# ── Supabase Storage 上傳 ─────────────────────────────────────────────────────

def _upload_to_storage(
    file_bytes: bytes,
    filename: str,
    user_id: str,
    email_log_id: str,
) -> Optional[str]:
    """
    上傳附件到 Supabase Storage，回傳 signed URL（有效期 7 天）。
    Storage path: email-attachments/{user_id}/{email_log_id}/{filename}
    """
    bucket = "email-attachments"
    storage_path = f"{user_id}/{email_log_id}/{filename}"

    mime_type, _ = mimetypes.guess_type(filename)
    mime_type = mime_type or "application/octet-stream"

    try:
        supabase.storage.from_(bucket).upload(
            path=storage_path,
            file=file_bytes,
            file_options={"content-type": mime_type, "upsert": "true"},
        )
        # 取得 signed URL，有效 7 天
        result = supabase.storage.from_(bucket).create_signed_url(
            path=storage_path,
            expires_in=604800,  # 7 days
        )
        return result.get("signedURL") or result.get("signedUrl")
    except Exception as e:
        print(f"[attachment] Storage upload failed for {filename}: {e}")
        return None


# ── Gemini Vision 圖紙分析 ────────────────────────────────────────────────────

async def _analyze_drawing_with_gemini(
    file_bytes: bytes,
    filename: str,
    file_type: str,
) -> dict:
    """
    用 Gemini Vision 分析圖紙（JPG/PNG/PDF）。
    回傳結構化 dict，包含零件特徵、加工建議等。
    """
    if not settings.GEMINI_API_KEY:
        return {"error": "Gemini API key not configured"}

    client = genai.Client(api_key=settings.GEMINI_API_KEY)

    # 決定 MIME type
    ext = _get_ext(filename)
    if ext in {".jpg", ".jpeg"}:
        mime = "image/jpeg"
    elif ext == ".png":
        mime = "image/png"
    elif ext == ".pdf":
        mime = "application/pdf"
    else:
        mime = "application/octet-stream"

    prompt = """你是製造業工程圖紙分析專家。請分析這份圖紙並提取以下資訊：

【輸出格式】只回傳純 JSON，不要 Markdown 或說明文字：

{
  "part_type": "零件類型（如：旋轉件/板件/殼體/支架等）",
  "material_hint": "若圖紙有標示材質，填入；否則 null",
  "dimensions_mm": {
    "length": 長度數值或null,
    "width": 寬度數值或null,
    "height": 高度或厚度數值或null,
    "diameter": 直徑數值或null（旋轉件）
  },
  "key_features": ["主要特徵1", "主要特徵2"],
  "tolerance_class": "精度等級（若有標示公差，如 IT7/IT8 或 ±0.05mm）或 null",
  "surface_roughness": "表面粗糙度（如 Ra1.6 或 null）",
  "estimated_processes": ["建議加工方式1", "建議加工方式2"],
  "complexity": "low/medium/high",
  "notes": "其他重要資訊"
}"""

    try:
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=[
                types.Part.from_bytes(data=file_bytes, mime_type=mime),
                types.Part.from_text(text=prompt),
            ],
            config=types.GenerateContentConfig(
                temperature=0.0,
                max_output_tokens=1024,
            ),
        )
        raw = response.text.strip()
        raw = re.sub(r'^```(?:json)?\s*', '', raw)
        raw = re.sub(r'\s*```$', '', raw)
        return json.loads(raw.strip())
    except json.JSONDecodeError:
        return {"raw_analysis": response.text if 'response' in dir() else "解析失敗"}
    except Exception as e:
        print(f"[attachment] Gemini vision error: {e}")
        return {"error": str(e)}


# ── cadquery STEP 解析 ────────────────────────────────────────────────────────

def _analyze_step_file(file_bytes: bytes, filename: str) -> dict:
    """
    用 cadquery 解析 STEP 檔，提取幾何資訊。
    與既有 quote router 的邏輯一致。
    """
    try:
        import cadquery as cq
        import tempfile, os

        with tempfile.NamedTemporaryFile(suffix=".step", delete=False) as tmp:
            tmp.write(file_bytes)
            tmp_path = tmp.name

        try:
            result = cq.importers.importStep(tmp_path)
            bb = result.val().BoundingBox()
            length = round(bb.xmax - bb.xmin, 2)
            width  = round(bb.ymax - bb.ymin, 2)
            height = round(bb.zmax - bb.zmin, 2)

            # 體積
            volume_mm3 = round(result.val().Volume(), 2)

            # 圓孔偵測：透過 OCC 面分析圓柱面
            hole_count = 0
            try:
                from OCC.Core.BRep import BRep_Tool
                from OCC.Core.BRepAdaptor import BRepAdaptor_Surface
                from OCC.Core.GeomAbs import GeomAbs_Cylinder
                from OCC.Core.TopExp import TopExp_Explorer
                from OCC.Core.TopAbs import TopAbs_FACE

                explorer = TopExp_Explorer(result.val().wrapped, TopAbs_FACE)
                while explorer.More():
                    face = explorer.Current()
                    adaptor = BRepAdaptor_Surface(face)
                    if adaptor.GetType() == GeomAbs_Cylinder:
                        r = adaptor.Cylinder().Radius()
                        if r < 20:  # 半徑 < 20mm 的圓柱面計為小圓孔
                            hole_count += 1
                    explorer.Next()
            except Exception as hole_err:
                print(f"[attachment] hole detection fallback: {hole_err}")
                # OCC 失敗就用 cadquery 自己的 API
                try:
                    for face in result.faces("|Z").vals():
                        pass  # 至少確認 shapes 可存取
                    # 简單計算圓彧 edges 數量作為 hole 估算
                    edges = result.edges("%Circle").vals()
                    hole_count = max(0, len(edges) // 2)  # 圓彧通常成對
                except Exception:
                    hole_count = 0

            return {
                "dimensions_mm": {
                    "length": length,
                    "width":  width,
                    "height": height,
                },
                "volume_mm3":  volume_mm3,
                "hole_count":  hole_count,
                "parsed_by":   "cadquery",
            }
        finally:
            os.unlink(tmp_path)

    except ImportError:
        # cadquery 未安裝，用 regex fallback
        return _step_regex_fallback(file_bytes, filename)
    except Exception as e:
        print(f"[attachment] STEP parse error: {e}")
        return _step_regex_fallback(file_bytes, filename)


def _step_regex_fallback(file_bytes: bytes, filename: str) -> dict:
    """cadquery 不可用時，用 regex 從 STEP 文字抽取 bounding box"""
    try:
        text = file_bytes.decode("utf-8", errors="replace")
        # 嘗試找 CARTESIAN_POINT 座標
        points = re.findall(
            r'CARTESIAN_POINT\s*\([^,]+,\s*\(([^)]+)\)\s*\)',
            text
        )
        coords = []
        for p in points[:500]:  # 只看前 500 個
            try:
                vals = [float(x) for x in p.split(",")]
                if len(vals) == 3:
                    coords.append(vals)
            except ValueError:
                pass

        if coords:
            xs = [c[0] for c in coords]
            ys = [c[1] for c in coords]
            zs = [c[2] for c in coords]
            return {
                "dimensions_mm": {
                    "length": round(max(xs) - min(xs), 2),
                    "width":  round(max(ys) - min(ys), 2),
                    "height": round(max(zs) - min(zs), 2),
                },
                "parsed_by": "regex_fallback",
            }
    except Exception as e:
        print(f"[attachment] STEP regex fallback error: {e}")

    return {"parsed_by": "fallback", "error": "無法解析 STEP 幾何"}


# ── 主入口：處理單封信件的所有附件 ──────────────────────────────────────────────

async def process_email_attachments(
    msg_id: str,
    payload: dict,
    user_id: str,
    email_log_id: str,
    access_token: str,
) -> list[dict]:
    """
    從 Gmail payload 找出所有圖紙/STEP附件，下載、上傳Storage、AI分析。
    回傳附件資訊列表，格式與 email_logs.attachments 欄位一致：
    [
      {
        "filename": "part.jpg",
        "type": "image",
        "size": 12345,
        "url": "https://...",
        "analysis": { ... Gemini 或 cadquery 結果 ... }
      }
    ]
    """
    attachments = []
    parts = _collect_parts(payload)

    async with httpx.AsyncClient() as client:
        for part in parts:
            filename = part.get("filename", "")
            if not filename:
                continue

            ext = _get_ext(filename)
            if ext not in ALLOWED_EXTENSIONS:
                continue

            file_type = _classify(filename)
            body = part.get("body", {})
            attachment_id = body.get("attachmentId")

            if not attachment_id:
                # inline data
                data_b64 = body.get("data", "")
                file_bytes = base64.urlsafe_b64decode(data_b64 + "==") if data_b64 else b""
            else:
                # 從 Gmail 下載附件
                resp = await client.get(
                    f"https://gmail.googleapis.com/gmail/v1/users/me/messages/{msg_id}/attachments/{attachment_id}",
                    headers={"Authorization": f"Bearer {access_token}"},
                )
                if resp.status_code != 200:
                    print(f"[attachment] Failed to download {filename}: {resp.status_code}")
                    continue
                data_b64 = resp.json().get("data", "")
                file_bytes = base64.urlsafe_b64decode(data_b64 + "==")

            if not file_bytes:
                continue

            size = len(file_bytes)
            print(f"[attachment] Processing {filename} ({size} bytes, type={file_type})")

            # 上傳到 Supabase Storage
            url = _upload_to_storage(file_bytes, filename, user_id, email_log_id)

            # AI 分析
            analysis = {}
            if file_type in ("image", "pdf"):
                analysis = await _analyze_drawing_with_gemini(file_bytes, filename, file_type)
            elif file_type == "step":
                analysis = _analyze_step_file(file_bytes, filename)

            attachments.append({
                "filename": filename,
                "type":     file_type,
                "size":     size,
                "url":      url,
                "analysis": analysis,
            })

    return attachments


def _collect_parts(payload: dict) -> list[dict]:
    """遞迴收集 Gmail payload 中的所有 part（包含 multipart）"""
    parts = []
    mime = payload.get("mimeType", "")

    if mime.startswith("multipart/"):
        for p in payload.get("parts", []):
            parts.extend(_collect_parts(p))
    else:
        parts.append(payload)

    return parts
