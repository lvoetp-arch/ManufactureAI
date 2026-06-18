from fastapi import APIRouter, HTTPException, Depends, status
from jose import jwt, JWTError
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from typing import List

from app.core.config import settings
from app.core.database import supabase
from app.models.schemas import (
    SalesOrderCreate,
    SalesOrderStatusUpdate,
    SalesOrderResponse,
    SalesOrderItemResponse,
)

router = APIRouter(prefix="/api/orders", tags=["Orders"])
security = HTTPBearer()

VALID_STATUSES = ["草稿", "確認", "出貨", "完成"]


def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)) -> dict:
    token = credentials.credentials
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        user_id: str = payload.get("sub")
        email: str = payload.get("email")
        if not user_id:
            raise HTTPException(status_code=401, detail="無效的 token")
        return {"id": user_id, "email": email}
    except JWTError:
        raise HTTPException(status_code=401, detail="Token 驗證失敗")


def _attach_details(order: dict, user_id: str) -> SalesOrderResponse:
    """附加 customer_name + items 至訂單 dict"""
    # 取得客戶名稱
    customer_name = None
    if order.get("customer_id"):
        c_result = (
            supabase.table("customers")
            .select("name")
            .eq("id", order["customer_id"])
            .eq("user_id", user_id)
            .execute()
        )
        if c_result.data:
            customer_name = c_result.data[0]["name"]

    # 取得訂單明細
    items_result = (
        supabase.table("sales_order_items")
        .select("*, products(name)")
        .eq("order_id", order["id"])
        .execute()
    )
    items = []
    for row in (items_result.data or []):
        product_name = None
        if row.get("products"):
            product_name = row["products"].get("name")
        items.append(SalesOrderItemResponse(
            id=row["id"],
            order_id=row["order_id"],
            product_id=row["product_id"],
            qty=row["qty"],
            unit_price=row["unit_price"],
            product_name=product_name,
        ))

    return SalesOrderResponse(
        **{k: v for k, v in order.items() if k != "products"},
        customer_name=customer_name,
        items=items,
    )


@router.get("", response_model=List[SalesOrderResponse])
async def list_orders(current_user: dict = Depends(get_current_user)):
    """取得當前使用者的所有銷售訂單（含客戶名稱）"""
    result = (
        supabase.table("sales_orders")
        .select("*")
        .eq("user_id", current_user["id"])
        .order("created_at", desc=True)
        .execute()
    )
    orders = result.data or []

    # 批次取客戶名稱（不含 items，加快列表速度）
    customer_ids = list({o["customer_id"] for o in orders if o.get("customer_id")})
    customer_map: dict[str, str] = {}
    if customer_ids:
        c_result = (
            supabase.table("customers")
            .select("id, name")
            .in_("id", customer_ids)
            .execute()
        )
        for c in (c_result.data or []):
            customer_map[c["id"]] = c["name"]

    output = []
    for o in orders:
        output.append(SalesOrderResponse(
            **o,
            customer_name=customer_map.get(o.get("customer_id", ""), None),
            items=None,  # 列表頁不展開明細
        ))
    return output


@router.post("", response_model=SalesOrderResponse, status_code=status.HTTP_201_CREATED)
async def create_order(payload: SalesOrderCreate, current_user: dict = Depends(get_current_user)):
    """新增銷售訂單（含明細）"""
    # 計算 total_amount
    total = sum(item.qty * item.unit_price for item in payload.items)

    order_data = {
        "user_id": current_user["id"],
        "customer_id": payload.customer_id,
        "notes": payload.notes,
        "total_amount": total,
        "status": "草稿",
    }
    order_result = supabase.table("sales_orders").insert(order_data).execute()
    if not order_result.data:
        raise HTTPException(status_code=500, detail="新增訂單失敗")

    order = order_result.data[0]

    # 插入明細
    if payload.items:
        items_data = [
            {
                "order_id": order["id"],
                "product_id": item.product_id,
                "qty": item.qty,
                "unit_price": item.unit_price,
            }
            for item in payload.items
        ]
        supabase.table("sales_order_items").insert(items_data).execute()

    return _attach_details(order, current_user["id"])


@router.get("/{order_id}", response_model=SalesOrderResponse)
async def get_order(order_id: str, current_user: dict = Depends(get_current_user)):
    """取得單一訂單（含明細）"""
    result = (
        supabase.table("sales_orders")
        .select("*")
        .eq("id", order_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="訂單不存在")
    return _attach_details(result.data[0], current_user["id"])


@router.patch("/{order_id}/status", response_model=SalesOrderResponse)
async def update_order_status(
    order_id: str,
    payload: SalesOrderStatusUpdate,
    current_user: dict = Depends(get_current_user),
):
    """更新訂單狀態"""
    if payload.status not in VALID_STATUSES:
        raise HTTPException(
            status_code=400,
            detail=f"無效狀態，允許值：{', '.join(VALID_STATUSES)}"
        )

    # 確認擁有權
    check = (
        supabase.table("sales_orders")
        .select("id")
        .eq("id", order_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not check.data:
        raise HTTPException(status_code=404, detail="訂單不存在或無權限")

    result = (
        supabase.table("sales_orders")
        .update({"status": payload.status})
        .eq("id", order_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=500, detail="更新狀態失敗")

    return _attach_details(result.data[0], current_user["id"])
