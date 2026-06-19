"""
attachment_handler.py — Gmail 附件下載 + Supabase Storage 上傳 + AI 分析
"""

import asyncio
import base64
import json
import re
import mimetypes
import time
import urllib.parse
from typing import Optional
import httpx
from google import genai
from google.genai import types

from app.core.config import settings
from app.core.database import supabase

IMAGE_TYPES   = {".jpg", ".jpeg", ".png"}
PDF_TYPES     = {".pdf"}
STEP_TYPES    = {".step", ".stp"}
DRAWING_TYPES = IMAGE_TYPES | PDF_TYPES
ALLOWED_EXTENSIONS = DRAWING_TYPES | STEP_TYPES


def _get_ext(filename: str) -> str:
    return "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ""


def _classify(filename: str) -> str:
    ext = _get_ext(filename)
    if ext in IMAGE_TYPES:  return "image"
    if ext in PDF_TYPES:    return "pdf"
    if ext in STEP_TYPES:   return "step"
    return "unknown"


def _safe_filename(filename: str) -> str:
    """
    把檔名中的非 ASCII 字元轉為 URL-encoded，確保 Supabase Storage 路徑可靠。
    例：AS-6-加工圖161023.STEP → AS-6-%E5%8A%A0%E5%B7%A5%E5%9C%96161023.STEP
    """
    name, _, ext = filename.rpartition(".")
    safe_name = urllib.parse.quote(name, safe="-_.")
    return f"{safe_name}.{ext}" if ext else safe_name


# ── Supabase Storage 上傳 ─────────────────────────────────────────────────────

def _upload_to_storage(
    file_bytes: bytes,
    filename: str,
    user_id: str,
    email_log_id: str,
) -> tuple[Optional[str], str]:
    """
    上傳附件到 Supabase Storage。
    回傳 (signed_url, storage_path)。
    storage_path 使用 safe_filename（URL-encoded）確保中文不破壞路徑。
    """
    bucket = "email-attachments"
    safe_name    = _safe_filename(filename)
    storage_path = f"{user_id}/{email_log_id}/{safe_name}"

    mime_type, _ = mimetypes.guess_type(filename)
    mime_type = mime_type or "application/octet-stream"

    try:
        supabase.storage.from_(bucket).upload(
            path=storage_path,
            file=file_bytes,
            file_options={"content-type": mime_type, "upsert": "true"},
        )
        result = supabase.storage.from_(bucket).create_signed_url(
            path=storage_path,
            expires_in=604800,
        )
        url = result.get("signedURL") or result.get("signedUrl")
        return url, storage_path
    except Exception as e:
        print(f"[attachment] Storage upload failed for {filename}: {e}")
        return None, storage_path


def get_storage_bytes(storage_path: str, signed_url: Optional[str] = None) -> Optional[bytes]:
    """
    從 Supabase Storage 下載檔案。
    優先順序：
      ① signed_url 直接 HTTP GET
      ② storage_path 重新產 signed URL 再 GET
      ③ supabase.storage.download()（fallback）
    """
    bucket = "email-attachments"

    # ① signed URL 直接下載
    if signed_url:
        try:
            r = httpx.get(signed_url, timeout=30, follow_redirects=True)
            if r.status_code == 200:
                print(f"[attachment] ① signed URL OK ({len(r.content)} bytes)")
                return r.content
            print(f"[attachment] ① signed URL {r.status_code}")
        except Exception as e:
            print(f"[attachment] ① signed URL error: {e}")

    if not storage_path:
        return None

    # ② 重新產 signed URL（對已 encoded 的 path 有效）
    try:
        result = supabase.storage.from_(bucket).create_signed_url(
            path=storage_path,
            expires_in=300,
        )
        fresh_url = result.get("signedURL") or result.get("signedUrl")
        if fresh_url:
            r = httpx.get(fresh_url, timeout=30, follow_redirects=True)
            if r.status_code == 200:
                print(f"[attachment] ② fresh signed URL OK ({len(r.content)} bytes)")
                return r.content
            print(f"[attachment] ② fresh signed URL {r.status_code}")
        else:
            print(f"[attachment] ② create_signed_url returned no URL for path: {storage_path}")
    except Exception as e:
        print(f"[attachment] ② create_signed_url error: {e}")

    # ③ direct download
    try:
        result = supabase.storage.from_(bucket).download(storage_path)
        if result:
            print(f"[attachment] ③ storage.download() OK ({len(result)} bytes)")
            return result
    except Exception as e:
        print(f"[attachment] ③ storage.download() error: {e}")

    print(f"[attachment] All 3 download methods failed: {storage_path}")
    return None


# ── Gemini Vision 圖紙分析 ────────────────────────────────────────────────────

async def _analyze_drawing_with_gemini(
    file_bytes: bytes,
    filename: str,
    file_type: str,
    max_retries: int = 3,
    retry_delay: float = 5.0,
) -> dict:
    if not settings.GEMINI_API_KEY:
        return {"error": "Gemini API key not configured"}

    client = genai.Client(api_key=settings.GEMINI_API_KEY)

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

只回傳純 JSON，不要 Markdown 或說明文字：

{
  "part_type": "零件類型",
  "material_hint": "若圖紙有標示材質填入，否則 null",
  "dimensions_mm": {
    "length": 數值或null,
    "width": 數值或null,
    "height": 數值或null,
    "diameter": 數值或null
  },
  "key_features": ["特徵1", "特徵2"],
  "tolerance_class": "精度等級或 null",
  "surface_roughness": "表面粗糙度或 null",
  "estimated_processes": ["加工方式1", "加工方式2"],
  "complexity": "low/medium/high",
  "notes": "其他重要資訊"
}"""

    last_error = None
    for attempt in range(max_retries):
        try:
            response = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=[
                    types.Part.from_bytes(data=file_bytes, mime_type=mime),
                    types.Part.from_text(text=prompt),
                ],
                config=types.GenerateContentConfig(temperature=0.0, max_output_tokens=1024),
            )
            raw = response.text.strip()
            raw = re.sub(r'^```(?:json)?\s*', '', raw)
            raw = re.sub(r'\s*```$', '', raw)
            return json.loads(raw.strip())

        except json.JSONDecodeError:
            raw_text = response.text if 'response' in dir() else "解析失敗"
            return {"raw_analysis": raw_text}

        except Exception as e:
            err_str = str(e)
            last_error = err_str
            is_retryable = ("503" in err_str or "overloaded" in err_str.lower()
                            or "unavailable" in err_str.lower() or "429" in err_str)
            if is_retryable and attempt < max_retries - 1:
                wait = retry_delay * (attempt + 1)
                print(f"[attachment] Gemini retry {attempt+1}/{max_retries} in {wait}s")
                await asyncio.sleep(wait)
                continue
            else:
                print(f"[attachment] Gemini error (attempt {attempt+1}): {err_str[:120]}")
                break

    print(f"[attachment] Gemini skipped (fallback): {last_error}")
    return {"skipped": True, "reason": "Gemini 暫時不可用，圖紙分析已略過"}


# ── cadquery STEP 解析 ────────────────────────────────────────────────────────

def _analyze_step_file(file_bytes: bytes, filename: str) -> dict:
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
            volume_mm3 = round(result.val().Volume(), 2)

            hole_count = 0
            try:
                for face in result.val().Faces():
                    if face.geomType() == "CYLINDER":
                        try:
                            surf = face.geomAdaptor()
                            radius_mm = surf.Radius()
                            if 0.25 < radius_mm < 20:
                                hole_count += 1
                        except Exception:
                            continue
            except Exception as hole_err:
                print(f"[attachment] hole detection fallback: {hole_err}")
                try:
                    edges = result.edges("%Circle").vals()
                    hole_count = max(0, len(edges) // 2)
                except Exception:
                    hole_count = 0

            return {
                "dimensions_mm": {"length": length, "width": width, "height": height},
                "volume_mm3": volume_mm3,
                "hole_count": hole_count,
                "parsed_by": "cadquery",
            }
        finally:
            os.unlink(tmp_path)

    except ImportError:
        return _step_regex_fallback(file_bytes, filename)
    except Exception as e:
        print(f"[attachment] STEP parse error: {e}")
        return _step_regex_fallback(file_bytes, filename)


def _step_regex_fallback(file_bytes: bytes, filename: str) -> dict:
    try:
        text = file_bytes.decode("utf-8", errors="replace")
        points = re.findall(r'CARTESIAN_POINT\s*\([^,]+,\s*\(([^)]+)\)\s*\)', text)
        coords = []
        for p in points[:500]:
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
                data_b64 = body.get("data", "")
                file_bytes = base64.urlsafe_b64decode(data_b64 + "==") if data_b64 else b""
            else:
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

            # ★ 使用 _upload_to_storage，回傳 (url, storage_path)（storage_path 已 encoded）
            url, storage_path = _upload_to_storage(file_bytes, filename, user_id, email_log_id)

            analysis = {}
            if file_type in ("image", "pdf"):
                analysis = await _analyze_drawing_with_gemini(file_bytes, filename, file_type)
            elif file_type == "step":
                analysis = _analyze_step_file(file_bytes, filename)

            attachments.append({
                "filename":     filename,       # 原始檔名（顯示用）
                "type":         file_type,
                "size":         size,
                "storage_path": storage_path,   # URL-encoded path（下載用）
                "url":          url,
                "analysis":     analysis,
            })

    return attachments


def _collect_parts(payload: dict) -> list[dict]:
    parts = []
    mime = payload.get("mimeType", "")
    if mime.startswith("multipart/"):
        for p in payload.get("parts", []):
            parts.extend(_collect_parts(p))
    else:
        parts.append(payload)
    return parts
