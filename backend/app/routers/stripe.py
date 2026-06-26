"""
stripe.py — Stripe 金流端點（Session 15）
路由：
  POST /api/stripe/checkout  — 建立 Checkout Session
  POST /api/stripe/webhook   — Stripe Webhook（付款成功 → 升級 plan）
  GET  /api/stripe/status    — 查詢目前訂閱狀態 + 本月使用量
"""
from datetime import datetime, timezone
from typing import Optional

import stripe
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt

from app.core.config import settings
from app.core.database import supabase

router = APIRouter(prefix="/api/stripe", tags=["Stripe"])
security = HTTPBearer(auto_error=False)


# ── 取得目前使用者 ──────────────────────────────────────────────────────────────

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


# ── 本月已使用次數 helper ──────────────────────────────────────────────────────

def get_monthly_usage(user_id: str) -> int:
    """查詢 usage_logs 表：本月 AI 報價次數"""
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
        print(f"[stripe] get_monthly_usage error: {e}")
        return 0


# ── 查詢使用者的 plan ──────────────────────────────────────────────────────────

def get_user_plan(user_id: str) -> str:
    """回傳 'free' 或 'pro'（預設 free）"""
    try:
        result = (
            supabase.table("users")
            .select("plan, plan_expires_at")
            .eq("id", user_id)
            .execute()
        )
        if not result.data:
            return "free"
        row = result.data[0]
        plan = row.get("plan") or "free"
        # 若 plan_expires_at 已過期，視為 free
        if plan == "pro" and row.get("plan_expires_at"):
            expires = datetime.fromisoformat(row["plan_expires_at"].replace("Z", "+00:00"))
            if expires < datetime.now(timezone.utc):
                return "free"
        return plan
    except Exception as e:
        print(f"[stripe] get_user_plan error: {e}")
        return "free"


# ── POST /api/stripe/checkout ─────────────────────────────────────────────────

@router.post("/checkout")
async def create_checkout(current_user: dict = Depends(get_current_user)):
    """建立 Stripe Checkout Session，回傳 checkout URL"""
    if not settings.STRIPE_SECRET_KEY:
        raise HTTPException(status_code=503, detail="Stripe 尚未設定")
    if not settings.STRIPE_PRO_PRICE_ID:
        raise HTTPException(status_code=503, detail="Pro 方案 Price ID 尚未設定")

    stripe.api_key = settings.STRIPE_SECRET_KEY

    # 取或建 Stripe Customer
    user_id = current_user["id"]
    email   = current_user["email"]

    try:
        user_row = supabase.table("users").select("stripe_customer_id").eq("id", user_id).execute()
        customer_id = user_row.data[0].get("stripe_customer_id") if user_row.data else None

        if not customer_id:
            customer = stripe.Customer.create(email=email, metadata={"user_id": user_id})
            customer_id = customer.id
            supabase.table("users").update({"stripe_customer_id": customer_id}).eq("id", user_id).execute()

        session = stripe.checkout.Session.create(
            customer=customer_id,
            payment_method_types=["card"],
            line_items=[{"price": settings.STRIPE_PRO_PRICE_ID, "quantity": 1}],
            mode="subscription",
            success_url=f"{settings.FRONTEND_URL}/pricing?success=1",
            cancel_url=f"{settings.FRONTEND_URL}/pricing?canceled=1",
            metadata={"user_id": user_id},
        )
        return {"url": session.url, "session_id": session.id}

    except stripe.StripeError as e:
        raise HTTPException(status_code=400, detail=f"Stripe 錯誤：{str(e)}")


# ── POST /api/stripe/webhook ──────────────────────────────────────────────────

@router.post("/webhook")
async def stripe_webhook(request: Request, stripe_signature: str = Header(None)):
    """接收 Stripe Webhook，付款成功 → 升級 users.plan = 'pro'"""
    if not settings.STRIPE_SECRET_KEY:
        raise HTTPException(status_code=503, detail="Stripe 尚未設定")

    stripe.api_key = settings.STRIPE_SECRET_KEY
    payload = await request.body()

    try:
        event = stripe.Webhook.construct_event(
            payload, stripe_signature, settings.STRIPE_WEBHOOK_SECRET
        )
    except stripe.SignatureVerificationError:
        raise HTTPException(status_code=400, detail="Webhook 簽名驗證失敗")
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Webhook 解析失敗：{e}")

    # ── 訂閱建立 / 付款成功 ──
    if event["type"] in ("checkout.session.completed", "invoice.payment_succeeded"):
        data = event["data"]["object"]

        customer_id = data.get("customer")
        subscription_id = data.get("subscription") or (
            data.get("lines", {}).get("data", [{}])[0].get("subscription")
            if event["type"] == "invoice.payment_succeeded"
            else None
        )

        if not customer_id:
            print(f"[webhook] No customer_id in event {event['id']}")
            return {"status": "ok"}

        # 查出 user_id
        user_result = supabase.table("users").select("id").eq("stripe_customer_id", customer_id).execute()
        if not user_result.data:
            print(f"[webhook] No user found for customer {customer_id}")
            return {"status": "ok"}

        user_id = user_result.data[0]["id"]

        # 計算到期日（1 個月後）
        from datetime import timedelta
        expires_at = (datetime.now(timezone.utc) + timedelta(days=31)).isoformat()

        update_data = {
            "plan": "pro",
            "plan_expires_at": expires_at,
        }
        if subscription_id:
            update_data["stripe_subscription_id"] = subscription_id

        supabase.table("users").update(update_data).eq("id", user_id).execute()
        print(f"[webhook] ✅ User {user_id[:8]} upgraded to pro, expires {expires_at[:10]}")

    # ── 訂閱取消 / 到期 ──
    elif event["type"] in ("customer.subscription.deleted", "customer.subscription.paused"):
        data = event["data"]["object"]
        customer_id = data.get("customer")
        if customer_id:
            user_result = supabase.table("users").select("id").eq("stripe_customer_id", customer_id).execute()
            if user_result.data:
                user_id = user_result.data[0]["id"]
                supabase.table("users").update({"plan": "free", "stripe_subscription_id": None}).eq("id", user_id).execute()
                print(f"[webhook] ⬇️ User {user_id[:8]} downgraded to free")

    return {"status": "ok"}


# ── GET /api/stripe/status ────────────────────────────────────────────────────

@router.get("/status")
async def get_status(current_user: dict = Depends(get_current_user)):
    """查詢目前 plan 與本月使用量"""
    user_id = current_user["id"]
    plan    = get_user_plan(user_id)
    used    = get_monthly_usage(user_id)
    limit   = settings.FREE_QUOTE_LIMIT if plan == "free" else None

    return {
        "plan":       plan,
        "used":       used,
        "limit":      limit,
        "remaining":  max(0, limit - used) if limit is not None else None,
        "is_pro":     plan == "pro",
    }
