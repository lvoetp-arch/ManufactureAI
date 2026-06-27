"""
email.py — Gmail OAuth 綁定 + 信件收取 + AI 清洗 → RFQ 草稿

端點：
  GET  /auth/gmail                     → 跳轉 Google OAuth 授權頁
  GET  /auth/gmail/callback            → 接收授權碼，存 token
  GET  /api/email/settings             → 查詢目前綁定狀態
  DELETE /api/email/settings           → 解除綁定
  POST /api/email/sync                 → 手動觸發收信（最新 20 封）
  GET  /api/email/logs                 → 查看信件處理記錄
  POST /api/email/logs/{log_id}/confirm → 人工確認建立正式 RFQ + 詢價單 + 報價草稿
  POST /api/email/logs/{log_id}/ignore  → 忽略此封信件
  GET  /api/email/logs/{log_id}/attachments → 取得附件列表（含重新產生 signed URL）
"""

from fastapi import APIRouter, HTTPException, Depends, status
from fastapi.responses import RedirectResponse
from jose import jwt, JWTError
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from typing import List, Optional
import httpx
import base64
import json
from datetime import datetime, timedelta, timezone

from app.core.config import settings
from app.core.database import supabase
from app.models.schemas import (
    EmailSettingsResponse, EmailLogResponse, RFQConfirm, MessageResponse
)
from app.services.email_parser import parse_email_with_gemini
from app.services.attachment_handler import process_email_attachments

router = APIRouter(tags=["Email"])
security = HTTPBearer()

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_GMAIL_API = "https://gmail.googleapis.com/gmail/v1"
SCOPES = "https://www.googleapis.com/auth/gmail.readonly"


# ─── Auth helper ─────────────────────────────────────────────────────────────

def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)) -> dict:
    token = credentials.credentials
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        user_id: str = payload.get("sub")
        if not user_id:
            raise HTTPException(status_code=401, detail="無效的 token")
        return {"id": user_id, "email": payload.get("email")}
    except JWTError:
        raise HTTPException(status_code=401, detail="Token 驗證失敗")


# ─── OAuth 流程 ───────────────────────────────────────────────────────────────

@router.get("/auth/gmail", summary="跳轉 Gmail OAuth 授權頁")
async def gmail_oauth_start(token: str):
    if not settings.GOOGLE_CLIENT_ID:
        raise HTTPException(status_code=503, detail="尚未設定 Google OAuth 憑證")

    params = {
        "client_id": settings.GOOGLE_CLIENT_ID,
        "redirect_uri": settings.GOOGLE_REDIRECT_URI,
        "response_type": "code",
        "scope": SCOPES,
        "access_type": "offline",
        "prompt": "consent",
        "state": token,
    }
    query = "&".join(f"{k}={v}" for k, v in params.items())
    return RedirectResponse(url=f"{GOOGLE_AUTH_URL}?{query}")


@router.get("/auth/gmail/callback", summary="Gmail OAuth 回調")
async def gmail_oauth_callback(code: str, state: str):
    try:
        payload = jwt.decode(state, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        user_id = payload.get("sub")
        if not user_id:
            raise ValueError("invalid sub")
    except Exception:
        return RedirectResponse(
            url=f"{settings.FRONTEND_URL}/settings?error=invalid_state"
        )

    async with httpx.AsyncClient() as client:
        resp = await client.post(GOOGLE_TOKEN_URL, data={
            "code": code,
            "client_id": settings.GOOGLE_CLIENT_ID,
            "client_secret": settings.GOOGLE_CLIENT_SECRET,
            "redirect_uri": settings.GOOGLE_REDIRECT_URI,
            "grant_type": "authorization_code",
        })

    if resp.status_code != 200:
        print(f"[Gmail OAuth] token exchange failed: {resp.status_code} {resp.text}")
        return RedirectResponse(
            url=f"{settings.FRONTEND_URL}/settings?error=token_exchange_failed"
        )

    token_data = resp.json()
    print(f"[Gmail OAuth] token exchange success, keys: {list(token_data.keys())}")
    access_token = token_data.get("access_token")
    refresh_token = token_data.get("refresh_token")
    expires_in = token_data.get("expires_in", 3600)
    token_expiry = (
        datetime.now(timezone.utc) + timedelta(seconds=expires_in)
    ).isoformat()

    async with httpx.AsyncClient() as client:
        profile_resp = await client.get(
            f"{GOOGLE_GMAIL_API}/users/me/profile",
            headers={"Authorization": f"Bearer {access_token}"}
        )
    email_address = profile_resp.json().get("emailAddress", "unknown")

    existing = (
        supabase.table("email_settings")
        .select("id")
        .eq("user_id", user_id)
        .execute()
    )
    record = {
        "user_id": user_id,
        "email_address": email_address,
        "provider": "gmail",
        "oauth_token": access_token,
        "refresh_token": refresh_token,
        "token_expiry": token_expiry,
        "is_active": True,
    }
    if existing.data:
        supabase.table("email_settings").update(record).eq("user_id", user_id).execute()
    else:
        supabase.table("email_settings").insert(record).execute()

    return RedirectResponse(
        url=f"{settings.FRONTEND_URL}/settings?success=gmail_connected"
    )


# ─── Email Settings ────────────────────────────────────────────────────────────

@router.get("/api/email/settings", response_model=Optional[EmailSettingsResponse])
async def get_email_settings(current_user: dict = Depends(get_current_user)):
    result = (
        supabase.table("email_settings")
        .select("id, user_id, email_address, provider, is_active, created_at")
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        return None
    return result.data[0]


@router.delete("/api/email/settings", response_model=MessageResponse)
async def delete_email_settings(current_user: dict = Depends(get_current_user)):
    supabase.table("email_settings").delete().eq("user_id", current_user["id"]).execute()
    return MessageResponse(message="已解除 Gmail 綁定")


# ─── Token 刷新 helper ────────────────────────────────────────────────────────

async def _get_valid_access_token(user_id: str) -> str:
    result = (
        supabase.table("email_settings")
        .select("*")
        .eq("user_id", user_id)
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="尚未綁定 Gmail")

    settings_row = result.data[0]
    access_token = settings_row.get("oauth_token")
    refresh_token = settings_row.get("refresh_token")
    token_expiry_str = settings_row.get("token_expiry")

    needs_refresh = False
    if token_expiry_str:
        expiry = datetime.fromisoformat(token_expiry_str.replace("Z", "+00:00"))
        needs_refresh = expiry < datetime.now(timezone.utc) + timedelta(minutes=5)

    if needs_refresh and refresh_token:
        async with httpx.AsyncClient() as client:
            resp = await client.post(GOOGLE_TOKEN_URL, data={
                "client_id": settings.GOOGLE_CLIENT_ID,
                "client_secret": settings.GOOGLE_CLIENT_SECRET,
                "refresh_token": refresh_token,
                "grant_type": "refresh_token",
            })
        if resp.status_code == 200:
            new_data = resp.json()
            access_token = new_data["access_token"]
            expires_in = new_data.get("expires_in", 3600)
            new_expiry = (
                datetime.now(timezone.utc) + timedelta(seconds=expires_in)
            ).isoformat()
            supabase.table("email_settings").update({
                "oauth_token": access_token,
                "token_expiry": new_expiry,
            }).eq("user_id", user_id).execute()

    return access_token


# ─── 收信 + AI 清洗 + 附件處理 ───────────────────────────────────────────────

@router.post("/api/email/sync", summary="手動觸發收信")
async def sync_emails(current_user: dict = Depends(get_current_user)):
    user_id = current_user["id"]
    access_token = await _get_valid_access_token(user_id)

    existing_logs = (
        supabase.table("email_logs")
        .select("gmail_msg_id")
        .eq("user_id", user_id)
        .execute()
    )
    processed_ids = {
        row["gmail_msg_id"]
        for row in (existing_logs.data or [])
        if row.get("gmail_msg_id")
    }

    headers = {"Authorization": f"Bearer {access_token}"}

    async with httpx.AsyncClient() as client:
        list_resp = await client.get(
            f"{GOOGLE_GMAIL_API}/users/me/messages",
            headers=headers,
            params={"maxResults": 20, "q": "is:unread OR newer_than:7d"}
        )

    if list_resp.status_code != 200:
        raise HTTPException(status_code=502, detail="Gmail API 存取失敗")

    messages = list_resp.json().get("messages", [])
    new_count = 0
    parsed_count = 0
    attachment_count = 0

    async with httpx.AsyncClient() as client:
        for msg in messages:
            msg_id = msg["id"]
            if msg_id in processed_ids:
                continue

            detail_resp = await client.get(
                f"{GOOGLE_GMAIL_API}/users/me/messages/{msg_id}",
                headers=headers,
                params={"format": "full"}
            )
            if detail_resp.status_code != 200:
                continue

            msg_data = detail_resp.json()
            payload = msg_data.get("payload", {})
            headers_list = payload.get("headers", [])

            subject = next((h["value"] for h in headers_list if h["name"] == "Subject"), "（無主旨）")
            from_addr = next((h["value"] for h in headers_list if h["name"] == "From"), "")
            date_str = next((h["value"] for h in headers_list if h["name"] == "Date"), "")

            body = _extract_body(payload)

            log_record = {
                "user_id": user_id,
                "email_subject": subject,
                "email_from": from_addr,
                "raw_content": body[:5000],
                "gmail_msg_id": msg_id,
                "status": "收到",
                "attachments": [],
            }
            try:
                email_date = datetime.strptime(
                    date_str[:25].strip(), "%a, %d %b %Y %H:%M:%S"
                ).isoformat()
                log_record["email_date"] = email_date
            except Exception:
                pass

            log_result = supabase.table("email_logs").insert(log_record).execute()
            new_count += 1

            if log_result.data:
                log_id = log_result.data[0]["id"]

                parsed = await parse_email_with_gemini(subject, body)

                attachments = await process_email_attachments(
                    msg_id=msg_id,
                    payload=payload,
                    user_id=user_id,
                    email_log_id=log_id,
                    access_token=access_token,
                )

                if attachments:
                    attachment_count += len(attachments)
                    _merge_attachment_analysis(parsed, attachments)

                supabase.table("email_logs").update({
                    "parsed_rfq":  parsed,
                    "attachments": attachments,
                    "status":      "已清洗",
                }).eq("id", log_id).execute()
                parsed_count += 1

    msg_text = f"收到 {new_count} 封新信件，已清洗 {parsed_count} 封"
    if attachment_count:
        msg_text += f"，處理附件 {attachment_count} 個"

    return {
        "success": True,
        "new_emails": new_count,
        "parsed": parsed_count,
        "attachments": attachment_count,
        "message": msg_text,
    }


def _merge_attachment_analysis(parsed: dict, attachments: list[dict]) -> None:
    for att in attachments:
        analysis = att.get("analysis") or {}
        if not analysis or "error" in analysis:
            continue

        att_type = att.get("type")

        if att_type == "step":
            dims = analysis.get("dimensions_mm") or {}
            if dims.get("length") and not parsed.get("length_mm"):
                parsed["length_mm"] = dims["length"]
            if dims.get("width") and not parsed.get("width_mm"):
                parsed["width_mm"] = dims["width"]
            if dims.get("height") and not parsed.get("height_mm"):
                parsed["height_mm"] = dims["height"]
            if analysis.get("volume_mm3"):
                parsed["volume_mm3"] = analysis["volume_mm3"]
            if analysis.get("hole_count"):
                parsed["hole_count"] = analysis["hole_count"]

        elif att_type in ("image", "pdf"):
            dims = analysis.get("dimensions_mm") or {}
            if dims.get("length") and not parsed.get("length_mm"):
                parsed["length_mm"] = dims.get("length")
            if dims.get("width") and not parsed.get("width_mm"):
                parsed["width_mm"] = dims.get("width")
            if dims.get("height") and not parsed.get("height_mm"):
                parsed["height_mm"] = dims.get("height")
            if dims.get("diameter") and not parsed.get("diameter_mm"):
                parsed["diameter_mm"] = dims.get("diameter")
            if analysis.get("material_hint") and not parsed.get("material"):
                parsed["material"] = analysis["material_hint"]
            if analysis.get("estimated_processes") and not parsed.get("processes"):
                parsed["processes"] = ", ".join(analysis["estimated_processes"])
            if analysis.get("tolerance_class"):
                parsed["tolerance_class"] = analysis["tolerance_class"]
            if analysis.get("surface_roughness"):
                parsed["surface_roughness"] = analysis["surface_roughness"]
            if analysis.get("complexity"):
                parsed["complexity"] = analysis["complexity"]
            parsed["drawing_analysis"] = analysis


def _extract_body(payload: dict) -> str:
    mime_type = payload.get("mimeType", "")

    if mime_type == "text/plain":
        data = payload.get("body", {}).get("data", "")
        if data:
            return base64.urlsafe_b64decode(data + "==").decode("utf-8", errors="replace")

    parts = payload.get("parts", [])
    for part in parts:
        result = _extract_body(part)
        if result:
            return result

    return ""


# ─── Email Logs 查詢 ──────────────────────────────────────────────────────────

@router.get("/api/email/logs", response_model=List[EmailLogResponse])
async def get_email_logs(current_user: dict = Depends(get_current_user)):
    result = (
        supabase.table("email_logs")
        .select("*")
        .eq("user_id", current_user["id"])
        .order("created_at", desc=True)
        .limit(50)
        .execute()
    )
    return result.data or []


@router.get("/api/email/logs/{log_id}/attachments", summary="取得信件附件列表")
async def get_email_attachments(
    log_id: str,
    current_user: dict = Depends(get_current_user),
):
    result = (
        supabase.table("email_logs")
        .select("attachments")
        .eq("id", log_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="信件記錄不存在")
    return {"attachments": result.data[0].get("attachments") or []}


# ─── 人工確認建立 RFQ + 詢價單 + 報價草稿 ────────────────────────────────────

@router.post("/api/email/logs/{log_id}/confirm", response_model=MessageResponse)
async def confirm_email_rfq(
    log_id: str,
    payload: RFQConfirm,
    current_user: dict = Depends(get_current_user),
):
    """
    Session 20 更新：確認 RFQ 時同時建立：
    1. rfq_inbox 正式 RFQ
    2. inquiry_orders 詢價單（status=已送出）
    3. quotes 報價草稿（locked=True，等詢價單簽回才解鎖）
    """
    log_result = (
        supabase.table("email_logs")
        .select("*")
        .eq("id", log_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not log_result.data:
        raise HTTPException(status_code=404, detail="信件記錄不存在")

    log = log_result.data[0]
    if log["status"] == "已建RFQ":
        raise HTTPException(status_code=400, detail="此信件已建立過 RFQ")

    parsed = log.get("parsed_rfq") or {}
    attachments = log.get("attachments") or []

    drawing_url = None
    for att in attachments:
        if att.get("type") in ("image", "pdf") and att.get("url"):
            drawing_url = att["url"]
            break

    # 1. 建立正式 RFQ
    rfq_data = {
        "user_id":      current_user["id"],
        "product_name": payload.product_name or parsed.get("product_name") or log["email_subject"],
        "material":     payload.material or parsed.get("material"),
        "processes":    payload.processes or parsed.get("processes"),
        "quantity":     payload.quantity or parsed.get("quantity"),
        "drawing_url":  drawing_url,
        "status":       "待處理",
        "source":       "email",
        "email_log_id": log_id,
    }
    rfq_result = supabase.table("rfq_inbox").insert(rfq_data).execute()
    if not rfq_result.data:
        raise HTTPException(status_code=500, detail="建立 RFQ 失敗")

    rfq_id = rfq_result.data[0]["id"]

    # 2. 建立詢價單（inquiry_order）
    inquiry_data = {
        "user_id":  current_user["id"],
        "rfq_id":   rfq_id,
        "status":   "已送出",
        "sent_at":  datetime.now(timezone.utc).isoformat(),
    }
    inquiry_result = supabase.table("inquiry_orders").insert(inquiry_data).execute()
    inquiry_id = inquiry_result.data[0]["id"] if inquiry_result.data else None

    # 3. 建立報價草稿（locked=True，關聯詢價單）
    quote_data = {
        "user_id":          current_user["id"],
        "rfq_id":           rfq_id,
        "locked":           True,
        "inquiry_order_id": inquiry_id,
        "unit_price":       0,
        "total_price":      0,
        "ai_output":        json.dumps({"note": "等待詢價單工廠簽回後解鎖"}, ensure_ascii=False),
    }
    quote_result = supabase.table("quotes").insert(quote_data).execute()
    quote_id = quote_result.data[0]["id"] if quote_result.data else None

    # 4. 回寫 inquiry_orders.quote_id，讓簽回時能找到報價單
    if inquiry_id and quote_id:
        supabase.table("inquiry_orders").update({"quote_id": quote_id}).eq("id", inquiry_id).execute()

    # 5. 更新 email_log
    supabase.table("email_logs").update({
        "status": "已建RFQ",
        "rfq_id": rfq_id,
    }).eq("id", log_id).execute()

    return MessageResponse(
        message=f"已建立 RFQ（{rfq_id[:8]}），詢價單（{(inquiry_id or '')[:8]}），報價草稿已鎖定等待工廠簽回"
    )


@router.post("/api/email/logs/{log_id}/ignore", response_model=MessageResponse)
async def ignore_email(
    log_id: str,
    current_user: dict = Depends(get_current_user),
):
    result = (
        supabase.table("email_logs")
        .update({"status": "已忽略"})
        .eq("id", log_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="信件記錄不存在")
    return MessageResponse(message="已忽略此封信件")
