"""
newebpay.py — 藍新金流串接（Session 18）

路由：
  POST /api/payment/newebpay/checkout          建立付款表單（回傳 HTML auto-submit）
  POST /api/payment/newebpay/callback          藍新 Notify URL（後端對後端，付款結果通知）
  GET  /api/payment/newebpay/return            藍新 Return URL（瀏覽器跳回，導向前端）
  GET  /api/payment/newebpay/status            查詢目前 plan + 本月用量（同 stripe/status）

藍新 MPG 流程：
  1. 前端 POST /checkout → 後端產生 AES 加密 TradeInfo + SHA256 TradeSha
  2. 後端回傳 { gateway_url, merchant_id, trade_info, trade_sha, version }
  3. 前端用 JS 動態建 form 並 submit → 藍新付款頁
  4. 付款完成 → 藍新 POST callback（Notify URL）→ 後端驗簽 → 更新 users.plan
  5. 藍新把瀏覽器 redirect 到 Return URL → 前端顯示結果頁
"""

import hashlib
import hmac
import time
import urllib.parse
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Form, HTTPException, Request
from fastapi.responses import HTMLResponse, RedirectResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt

from app.core.config import settings
from app.core.database import supabase

try:
    from Crypto.Cipher import AES
    from Crypto.Util.Padding import pad, unpad
    AES_AVAILABLE = True
except ImportError:
    AES_AVAILABLE = False

router = APIRouter(prefix="/api/payment/newebpay", tags=["NewebPay"])
security = HTTPBearer(auto_error=False)


# ── 工具函式 ──────────────────────────────────────────────────────────────────

def _aes_encrypt(data: str) -> str:
    """AES-256-CBC 加密 TradeInfo（CBC + PKCS7 padding）"""
    if not AES_AVAILABLE:
        raise RuntimeError("pycryptodome 未安裝，無法執行 AES 加密")
    key = settings.NEWEBPAY_HASH_KEY.encode("utf-8")
    iv  = settings.NEWEBPAY_HASH_IV.encode("utf-8")
    cipher = AES.new(key, AES.MODE_CBC, iv)
    encrypted = cipher.encrypt(pad(data.encode("utf-8"), AES.block_size))
    return encrypted.hex()


def _aes_decrypt(hex_str: str) -> str:
    """AES-256-CBC 解密（藍新 callback 的 TradeInfo）"""
    if not AES_AVAILABLE:
        raise RuntimeError("pycryptodome 未安裝，無法執行 AES 解密")
    key = settings.NEWEBPAY_HASH_KEY.encode("utf-8")
    iv  = settings.NEWEBPAY_HASH_IV.encode("utf-8")
    cipher = AES.new(key, AES.MODE_CBC, iv)
    decrypted = unpad(cipher.decrypt(bytes.fromhex(hex_str)), AES.block_size)
    return decrypted.decode("utf-8")


def _sha256_hash(trade_info: str) -> str:
    """SHA256 產生 TradeSha"""
    raw = (
        f"HashKey={settings.NEWEBPAY_HASH_KEY}"
        f"&{trade_info}"
        f"&HashIV={settings.NEWEBPAY_HASH_IV}"
    )
    return hashlib.sha256(raw.encode("utf-8")).hexdigest().upper()


def _build_trade_info(
    order_no: str,
    amount: int,
    desc: str,
    email: str,
    plan: str,
) -> str:
    """組裝 TradeInfo query string（加密前）"""
    notify_url = f"{settings.NEWEBPAY_API_URL.replace('/MPG/mpg_gateway', '')}"
    # 使用固定 Railway backend URL
    backend_url = "https://manufactureai-production.up.railway.app"
    frontend_url = settings.FRONTEND_URL

    params = {
        "MerchantID":     settings.NEWEBPAY_MERCHANT_ID,
        "RespondType":    "JSON",
        "TimeStamp":      str(int(time.time())),
        "Version":        settings.NEWEBPAY_VERSION,
        "MerchantOrderNo": order_no,
        "Amt":            str(amount),
        "ItemDesc":       desc,
        "Email":          email,
        "NotifyURL":      f"{backend_url}/api/payment/newebpay/callback",
        "ReturnURL":      f"{frontend_url}/pricing?success=1&plan={plan}",
        "ClientBackURL":  f"{frontend_url}/pricing?canceled=1",
        "LoginType":      "0",
    }
    return urllib.parse.urlencode(params)


def _make_order_no(user_id: str, plan: str) -> str:
    """產生唯一訂單號：MAI + plan首字 + timestamp + user後4碼"""
    ts   = str(int(time.time()))[-8:]
    uid4 = user_id.replace("-", "")[-4:].upper()
    p    = "M" if plan == "monthly" else "A"
    return f"MAI{p}{ts}{uid4}"


# ── JWT helper ────────────────────────────────────────────────────────────────

def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
) -> dict:
    if not credentials:
        raise HTTPException(status_code=401, detail="請先登入")
    try:
        payload = jwt.decode(
            credentials.credentials, settings.SECRET_KEY, algorithms=[settings.ALGORITHM]
        )
        user_id = payload.get("sub")
        email   = payload.get("email")
        if not user_id:
            raise HTTPException(status_code=401, detail="無效的 Token")
        return {"id": user_id, "email": email}
    except JWTError:
        raise HTTPException(status_code=401, detail="Token 驗證失敗")


# ── plan helper（同 stripe.py）────────────────────────────────────────────────

def get_user_plan(user_id: str) -> str:
    try:
        result = (
            supabase.table("users")
            .select("plan, plan_expires_at")
            .eq("id", user_id)
            .execute()
        )
        if not result.data:
            return "free"
        row  = result.data[0]
        plan = row.get("plan") or "free"
        if plan == "pro" and row.get("plan_expires_at"):
            expires = datetime.fromisoformat(row["plan_expires_at"].replace("Z", "+00:00"))
            if expires < datetime.now(timezone.utc):
                return "free"
        return plan
    except Exception as e:
        print(f"[newebpay] get_user_plan error: {e}")
        return "free"


def get_monthly_usage(user_id: str) -> int:
    now = datetime.now(timezone.utc)
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0).isoformat()
    try:
        result = (
            supabase.table("usage_logs")
            .select("id", count="exact")
            .eq("user_id", user_id)
            .eq("action", "ai_quote")
            .gte("created_at", month_start)
            .execute()
        )
        return result.count or 0
    except Exception as e:
        print(f"[newebpay] get_monthly_usage error: {e}")
        return 0


# ── POST /api/payment/newebpay/checkout ──────────────────────────────────────

@router.post("/checkout")
async def create_checkout(
    request: Request,
    current_user: dict = Depends(get_current_user),
):
    """
    建立藍新付款所需參數。
    Body JSON: { "plan": "monthly" | "annual" }
    回傳: { gateway_url, merchant_id, trade_info, trade_sha, version }
    前端自行建 form submit。
    """
    if not settings.NEWEBPAY_MERCHANT_ID:
        raise HTTPException(status_code=503, detail="藍新金流尚未設定")

    body = await request.json()
    plan = body.get("plan", "monthly")

    if plan == "annual":
        amount = settings.NEWEBPAY_ANNUAL_AMOUNT
        desc   = "ManufactureAI Pro 年繳方案"
    else:
        amount = settings.NEWEBPAY_MONTHLY_AMOUNT
        desc   = "ManufactureAI Pro 月繳方案"

    user_id  = current_user["id"]
    email    = current_user["email"]
    order_no = _make_order_no(user_id, plan)

    # 記錄訂單到 DB（pending）
    supabase.table("payment_orders").insert({
        "user_id":    user_id,
        "order_no":   order_no,
        "plan":       plan,
        "amount":     amount,
        "status":     "pending",
        "gateway":    "newebpay",
    }).execute()

    trade_info_raw = _build_trade_info(order_no, amount, desc, email, plan)
    trade_info     = _aes_encrypt(trade_info_raw)
    trade_sha      = _sha256_hash(trade_info)

    return {
        "gateway_url": settings.NEWEBPAY_API_URL,
        "merchant_id": settings.NEWEBPAY_MERCHANT_ID,
        "trade_info":  trade_info,
        "trade_sha":   trade_sha,
        "version":     settings.NEWEBPAY_VERSION,
    }


# ── POST /api/payment/newebpay/callback（Notify URL）─────────────────────────

@router.post("/callback")
async def newebpay_callback(
    Status: str       = Form(...),
    MerchantID: str   = Form(...),
    TradeInfo: str    = Form(...),
    TradeSha: str     = Form(...),
    Version: str      = Form(...),
):
    """
    藍新後端對後端通知（server-to-server）。
    驗簽 → 解密 → 更新 users.plan。
    回傳字串 "1|OK" 告知藍新收到。
    """
    # 1. 驗 TradeSha
    expected_sha = _sha256_hash(TradeInfo)
    if expected_sha != TradeSha:
        print(f"[newebpay callback] TradeSha mismatch: {TradeSha} != {expected_sha}")
        return "0|TradeSha mismatch"

    # 2. 解密 TradeInfo
    try:
        decrypted = _aes_decrypt(TradeInfo)
        result    = dict(urllib.parse.parse_qsl(decrypted))
    except Exception as e:
        print(f"[newebpay callback] decrypt error: {e}")
        return "0|Decrypt failed"

    print(f"[newebpay callback] Status={Status} result={result}")

    if Status != "SUCCESS":
        # 付款失敗 / 取消，更新訂單狀態
        order_no = result.get("MerchantOrderNo", "")
        if order_no:
            supabase.table("payment_orders").update({"status": "failed"}).eq("order_no", order_no).execute()
        return "1|OK"

    # 3. 付款成功 → 找 user
    order_no = result.get("MerchantOrderNo", "")
    if not order_no:
        return "0|No order no"

    order_row = supabase.table("payment_orders").select("user_id, plan").eq("order_no", order_no).execute()
    if not order_row.data:
        print(f"[newebpay callback] order not found: {order_no}")
        return "0|Order not found"

    user_id = order_row.data[0]["user_id"]
    plan    = order_row.data[0].get("plan", "monthly")

    # 4. 計算到期日
    if plan == "annual":
        expires_at = (datetime.now(timezone.utc) + timedelta(days=366)).isoformat()
    else:
        expires_at = (datetime.now(timezone.utc) + timedelta(days=31)).isoformat()

    # 5. 更新 users
    supabase.table("users").update({
        "plan":            "pro",
        "plan_expires_at": expires_at,
    }).eq("id", user_id).execute()

    # 6. 更新 payment_orders
    supabase.table("payment_orders").update({
        "status":     "success",
        "paid_at":    datetime.now(timezone.utc).isoformat(),
        "trade_no":   result.get("TradeNo", ""),
    }).eq("order_no", order_no).execute()

    print(f"[newebpay callback] ✅ user {user_id[:8]} → pro, expires {expires_at[:10]}")
    return "1|OK"


# ── GET /api/payment/newebpay/return（Return URL，瀏覽器跳回）──────────────

@router.get("/return")
async def newebpay_return(request: Request):
    """
    藍新把瀏覽器 redirect 到這裡。
    直接轉發到前端 pricing 頁。
    """
    status = request.query_params.get("Status", "")
    plan   = request.query_params.get("plan", "monthly")
    if status == "SUCCESS":
        return RedirectResponse(url=f"{settings.FRONTEND_URL}/pricing?success=1&plan={plan}")
    return RedirectResponse(url=f"{settings.FRONTEND_URL}/pricing?canceled=1")


# ── GET /api/payment/newebpay/status ─────────────────────────────────────────

@router.get("/status")
async def get_status(current_user: dict = Depends(get_current_user)):
    """查詢目前 plan 與本月使用量（前端 pricing 頁用）"""
    user_id = current_user["id"]
    plan    = get_user_plan(user_id)
    used    = get_monthly_usage(user_id)
    limit   = settings.FREE_QUOTE_LIMIT if plan == "free" else None

    return {
        "plan":      plan,
        "used":      used,
        "limit":     limit,
        "remaining": max(0, limit - used) if limit is not None else None,
        "is_pro":    plan == "pro",
    }
