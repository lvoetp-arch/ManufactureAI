from fastapi import APIRouter, HTTPException, Depends, status
from jose import jwt, JWTError
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.responses import StreamingResponse
from typing import List
import io
import os

from app.core.config import settings
from app.core.database import supabase
from app.models.schemas import (
    PurchaseOrderCreate,
    PurchaseOrderStatusUpdate,
    PurchaseOrderResponse,
    PurchaseOrderItemResponse,
)

router = APIRouter(prefix="/api/purchases", tags=["Purchases"])
security = HTTPBearer()

VALID_STATUSES = ["草稿", "已送出", "已收貨"]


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


def _attach_details(po: dict, user_id: str) -> PurchaseOrderResponse:
    """附加 factory_name + items 至採購單 dict"""
    factory_name = None
    if po.get("factory_id"):
        f_result = (
            supabase.table("factories")
            .select("name")
            .eq("id", po["factory_id"])
            .eq("user_id", user_id)
            .execute()
        )
        if f_result.data:
            factory_name = f_result.data[0]["name"]

    items_result = (
        supabase.table("purchase_order_items")
        .select("*, products(name)")
        .eq("po_id", po["id"])
        .execute()
    )
    items = []
    for row in (items_result.data or []):
        product_name = None
        if row.get("products"):
            product_name = row["products"].get("name")
        items.append(PurchaseOrderItemResponse(
            id=row["id"],
            po_id=row["po_id"],
            product_id=row["product_id"],
            qty=row["qty"],
            unit_price=row["unit_price"],
            product_name=product_name,
        ))

    return PurchaseOrderResponse(
        **{k: v for k, v in po.items() if k != "products"},
        factory_name=factory_name,
        items=items,
    )


@router.get("", response_model=List[PurchaseOrderResponse])
async def list_purchases(current_user: dict = Depends(get_current_user)):
    result = (
        supabase.table("purchase_orders")
        .select("*")
        .eq("user_id", current_user["id"])
        .order("created_at", desc=True)
        .execute()
    )
    pos = result.data or []

    factory_ids = list({p["factory_id"] for p in pos if p.get("factory_id")})
    factory_map: dict[str, str] = {}
    if factory_ids:
        f_result = (
            supabase.table("factories")
            .select("id, name")
            .in_("id", factory_ids)
            .execute()
        )
        for f in (f_result.data or []):
            factory_map[f["id"]] = f["name"]

    output = []
    for p in pos:
        output.append(PurchaseOrderResponse(
            **p,
            factory_name=factory_map.get(p.get("factory_id", ""), None),
            items=None,
        ))
    return output


@router.post("", response_model=PurchaseOrderResponse, status_code=status.HTTP_201_CREATED)
async def create_purchase(payload: PurchaseOrderCreate, current_user: dict = Depends(get_current_user)):
    total = sum(item.qty * item.unit_price for item in payload.items)

    po_data = {
        "user_id": current_user["id"],
        "factory_id": payload.factory_id,
        "notes": payload.notes,
        "total_amount": total,
        "status": "草稿",
    }
    po_result = supabase.table("purchase_orders").insert(po_data).execute()
    if not po_result.data:
        raise HTTPException(status_code=500, detail="新增採購單失敗")

    po = po_result.data[0]

    if payload.items:
        items_data = [
            {
                "po_id": po["id"],
                "product_id": item.product_id,
                "qty": item.qty,
                "unit_price": item.unit_price,
            }
            for item in payload.items
        ]
        supabase.table("purchase_order_items").insert(items_data).execute()

    return _attach_details(po, current_user["id"])


@router.get("/{po_id}", response_model=PurchaseOrderResponse)
async def get_purchase(po_id: str, current_user: dict = Depends(get_current_user)):
    result = (
        supabase.table("purchase_orders")
        .select("*")
        .eq("id", po_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="採購單不存在")
    return _attach_details(result.data[0], current_user["id"])


@router.patch("/{po_id}/status", response_model=PurchaseOrderResponse)
async def update_purchase_status(
    po_id: str,
    payload: PurchaseOrderStatusUpdate,
    current_user: dict = Depends(get_current_user),
):
    if payload.status not in VALID_STATUSES:
        raise HTTPException(
            status_code=400,
            detail=f"無效狀態，允許值：{', '.join(VALID_STATUSES)}"
        )

    check = (
        supabase.table("purchase_orders")
        .select("id, status")
        .eq("id", po_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not check.data:
        raise HTTPException(status_code=404, detail="採購單不存在或無權限")

    old_status = check.data[0]["status"]

    result = (
        supabase.table("purchase_orders")
        .update({"status": payload.status})
        .eq("id", po_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=500, detail="更新狀態失敗")

    if payload.status == "已收貨" and old_status != "已收貨":
        items_result = (
            supabase.table("purchase_order_items")
            .select("product_id, qty")
            .eq("po_id", po_id)
            .execute()
        )
        for row in (items_result.data or []):
            prod = (
                supabase.table("products")
                .select("stock_qty")
                .eq("id", row["product_id"])
                .eq("user_id", current_user["id"])
                .execute()
            )
            if prod.data:
                new_qty = prod.data[0]["stock_qty"] + row["qty"]
                supabase.table("products").update({"stock_qty": new_qty}).eq("id", row["product_id"]).execute()
                supabase.table("inventory_logs").insert({
                    "user_id": current_user["id"],
                    "product_id": row["product_id"],
                    "change_qty": row["qty"],
                    "reason": f"採購入庫 PO#{po_id[:8].upper()}",
                    "ref_id": po_id,
                }).execute()

    return _attach_details(result.data[0], current_user["id"])


@router.get("/{po_id}/pdf")
async def download_purchase_pdf(po_id: str, current_user: dict = Depends(get_current_user)):
    result = (
        supabase.table("purchase_orders")
        .select("*")
        .eq("id", po_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="採購單不存在")

    po = result.data[0]
    po_full = _attach_details(po, current_user["id"])

    user_result = supabase.table("users").select("full_name, company_name").eq("id", current_user["id"]).execute()
    user_info = user_result.data[0] if user_result.data else {}

    pdf_bytes = _generate_purchase_pdf(po_full, user_info)

    return StreamingResponse(
        io.BytesIO(pdf_bytes),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="PO-{po_id[:8].upper()}.pdf"'},
    )


# ── 字型工具函式（purchases + quote_pdf 共用邏輯） ────────────────────────────

def _get_chinese_font() -> str:
    """
    取得可用的中文 TTF 字型，回傳 reportlab 字型名稱。
    優先順序：
      1. Windows 微軟正黑體 / 新細明體
      2. Linux/Docker 系統字型
      3. 動態下載 NotoSansSC（快取於 /tmp）
      4. fallback Helvetica（無中文，但 PDF 可開）
    """
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont

    FONT_NAME = "ChineseFont"

    # 已註冊過就直接回傳
    try:
        pdfmetrics.getFont(FONT_NAME)
        return FONT_NAME
    except Exception:
        pass

    # 候選字型路徑
    candidates = [
        # Windows
        r"C:\Windows\Fonts\msjh.ttc",
        r"C:\Windows\Fonts\msjhbd.ttc",
        r"C:\Windows\Fonts\mingliu.ttc",
        r"C:\Windows\Fonts\kaiu.ttf",
        # Linux / Railway
        "/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/truetype/wqy/wqy-microhei.ttc",
        "/usr/share/fonts/truetype/arphic/uming.ttc",
        # 快取下載路徑
        "/tmp/NotoSansSC-Regular.ttf",
    ]

    for path in candidates:
        if os.path.exists(path):
            try:
                pdfmetrics.registerFont(TTFont(FONT_NAME, path))
                return FONT_NAME
            except Exception:
                continue

    # 動態下載 Noto Sans SC（Google Fonts）
    try:
        import urllib.request
        ttf_path = "/tmp/NotoSansSC-Regular.ttf"
        url = "https://github.com/googlefonts/noto-cjk/raw/main/Sans/SubsetOTF/TC/NotoSansCJKtc-Regular.otf"
        urllib.request.urlretrieve(url, ttf_path)
        pdfmetrics.registerFont(TTFont(FONT_NAME, ttf_path))
        return FONT_NAME
    except Exception:
        pass

    return "Helvetica"


def _generate_purchase_pdf(po: PurchaseOrderResponse, user_info: dict) -> bytes:
    """使用 reportlab 生成採購單 PDF（支援中文 TTF）"""
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.lib import colors
    from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer, HRFlowable

    font_name = _get_chinese_font()

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=20 * mm,
        leftMargin=20 * mm,
        topMargin=20 * mm,
        bottomMargin=20 * mm,
    )

    W = A4[0] - 40 * mm
    story = []

    title_style = ParagraphStyle("title", fontName=font_name, fontSize=20, leading=28, textColor=colors.HexColor("#1a1a2e"))
    bold_style  = ParagraphStyle("bold",  fontName=font_name, fontSize=10, leading=16, textColor=colors.HexColor("#1a1a2e"))
    small_style = ParagraphStyle("small", fontName=font_name, fontSize=8,  leading=12, textColor=colors.HexColor("#6b7280"))

    story.append(Paragraph("Purchase Order", title_style))
    story.append(Spacer(1, 4 * mm))
    story.append(HRFlowable(width=W, thickness=2, color=colors.HexColor("#f59e0b")))
    story.append(Spacer(1, 6 * mm))

    from datetime import datetime
    created = po.created_at.strftime("%Y-%m-%d") if po.created_at else "-"
    company = user_info.get("company_name") or user_info.get("full_name") or "-"

    # 用 ASCII 標籤避免字型問題，值可以是中文（TTF 已載入就能顯示）
    info_data = [
        ["PO No.",   f"PO-{po.id[:8].upper()}",  "Company", company],
        ["Factory",  po.factory_name or "-",       "Date",    created],
        ["Status",   po.status,                    "Notes",   po.notes or "-"],
    ]
    info_table = Table(info_data, colWidths=[25 * mm, 55 * mm, 25 * mm, 55 * mm])
    info_table.setStyle(TableStyle([
        ("FONTNAME",    (0, 0), (-1, -1), font_name),
        ("FONTSIZE",    (0, 0), (-1, -1), 9),
        ("TEXTCOLOR",   (0, 0), (0, -1), colors.HexColor("#666666")),
        ("TEXTCOLOR",   (2, 0), (2, -1), colors.HexColor("#666666")),
        ("TOPPADDING",  (0, 0), (-1, -1), 3),
        ("BOTTOMPADDING",(0,0), (-1, -1), 3),
        ("VALIGN",      (0, 0), (-1, -1), "MIDDLE"),
    ]))
    story.append(info_table)
    story.append(Spacer(1, 6 * mm))
    story.append(HRFlowable(width=W, thickness=0.5, color=colors.HexColor("#e5e7eb")))
    story.append(Spacer(1, 4 * mm))

    story.append(Paragraph("Items", bold_style))
    story.append(Spacer(1, 3 * mm))

    header = ["Item", "Qty", "Unit Price (NT$)", "Subtotal (NT$)"]
    table_data = [header]
    for item in (po.items or []):
        subtotal = item.qty * item.unit_price
        table_data.append([
            item.product_name or item.product_id[:8],
            str(item.qty),
            f"{item.unit_price:,.0f}",
            f"{subtotal:,.0f}",
        ])

    col_w = [W * 0.40, W * 0.15, W * 0.22, W * 0.23]
    items_table = Table(table_data, colWidths=col_w)
    items_table.setStyle(TableStyle([
        ("FONTNAME",    (0, 0), (-1, -1), font_name),
        ("FONTSIZE",    (0, 0), (-1, -1), 9),
        ("BACKGROUND",  (0, 0), (-1, 0),  colors.HexColor("#1a1a2e")),
        ("TEXTCOLOR",   (0, 0), (-1, 0),  colors.white),
        ("ALIGN",       (1, 0), (-1, -1), "RIGHT"),
        ("ALIGN",       (0, 0), (0, -1),  "LEFT"),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f9fafb")]),
        ("GRID",        (0, 0), (-1, -1), 0.5, colors.HexColor("#e5e7eb")),
        ("TOPPADDING",  (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING",(0,0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING",(0, 0), (-1, -1), 6),
    ]))
    story.append(items_table)
    story.append(Spacer(1, 4 * mm))

    total_data = [["", "", "Total Amount", f"NT$ {po.total_amount:,.0f}"]]
    total_table = Table(total_data, colWidths=col_w)
    total_table.setStyle(TableStyle([
        ("FONTNAME",    (0, 0), (-1, -1), font_name),
        ("FONTSIZE",    (0, 0), (-1, -1), 11),
        ("BACKGROUND",  (2, 0), (-1, -1), colors.HexColor("#f59e0b")),
        ("TEXTCOLOR",   (2, 0), (-1, -1), colors.HexColor("#1a1a2e")),
        ("ALIGN",       (2, 0), (-1, -1), "RIGHT"),
        ("TOPPADDING",  (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING",(0,0), (-1, -1), 6),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING",(0, 0), (-1, -1), 6),
    ]))
    story.append(total_table)
    story.append(Spacer(1, 10 * mm))

    story.append(HRFlowable(width=W, thickness=0.5, color=colors.HexColor("#e5e7eb")))
    story.append(Spacer(1, 4 * mm))
    sign_data = [["Prepared by:", "Approved by:", "Confirmed by:"]]
    sign_table = Table(sign_data, colWidths=[W / 3, W / 3, W / 3])
    sign_table.setStyle(TableStyle([
        ("FONTNAME",     (0, 0), (-1, -1), font_name),
        ("FONTSIZE",     (0, 0), (-1, -1), 9),
        ("TEXTCOLOR",    (0, 0), (-1, -1), colors.HexColor("#666666")),
        ("TOPPADDING",   (0, 0), (-1, -1), 20),
        ("BOTTOMPADDING",(0, 0), (-1, -1), 2),
    ]))
    story.append(sign_table)

    doc.build(story)
    return buffer.getvalue()
