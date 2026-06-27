from fastapi import APIRouter, HTTPException, Depends
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import jwt, JWTError
from pydantic import BaseModel
from typing import Optional
import io
import json

from app.core.config import settings
from app.core.database import supabase
from app.services.pdf_fonts import get_chinese_font

router = APIRouter(prefix="/api/quotes", tags=["Quote PDF"])
security = HTTPBearer()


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


def _is_ai_error(text: str) -> bool:
    error_keywords = ["RESOURCE_EXHAUSTED", "429", "503", "AI 分析暫時不可用", "⚠️"]
    return any(k in text for k in error_keywords)


# ── GET 單一報價單 ─────────────────────────────────────────────────────────────

@router.get("/{quote_id}")
async def get_quote_record(quote_id: str, current_user: dict = Depends(get_current_user)):
    """取得單一報價單詳情（含 locked 狀態）"""
    result = (
        supabase.table("quotes")
        .select("*")
        .eq("id", quote_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="報價單不存在")
    return result.data[0]


# ── PATCH 更新報價單（人工調整最終金額）────────────────────────────────────────

class QuoteUpdate(BaseModel):
    final_unit_price:  Optional[float] = None
    final_total_price: Optional[float] = None
    notes:             Optional[str]   = None


@router.patch("/{quote_id}")
async def update_quote_record(
    quote_id: str,
    payload: QuoteUpdate,
    current_user: dict = Depends(get_current_user),
):
    """人工調整報價單最終金額（僅限 locked=false 的報價單）"""
    # 先確認存在且屬於此用戶
    check = (
        supabase.table("quotes")
        .select("id, locked")
        .eq("id", quote_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not check.data:
        raise HTTPException(status_code=404, detail="報價單不存在")
    if check.data[0].get("locked"):
        raise HTTPException(status_code=403, detail="報價單尚未解鎖，請等待詢價單工廠簽回")

    update_data = payload.model_dump(exclude_none=True)
    result = (
        supabase.table("quotes")
        .update(update_data)
        .eq("id", quote_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=500, detail="更新失敗")
    return result.data[0]


# ── PDF 下載 ─────────────────────────────────────────────────────────────────

@router.get("/{quote_id}/pdf")
async def download_quote_pdf(quote_id: str, current_user: dict = Depends(get_current_user)):
    """下載報價單 PDF"""
    q_result = (
        supabase.table("quotes")
        .select("*")
        .eq("id", quote_id)
        .eq("user_id", current_user["id"])
        .execute()
    )
    if not q_result.data:
        raise HTTPException(status_code=404, detail="報價單不存在")

    quote = q_result.data[0]

    rfq = {}
    if quote.get("rfq_id"):
        rfq_result = supabase.table("rfq_inbox").select("*").eq("id", quote["rfq_id"]).execute()
        if rfq_result.data:
            rfq = rfq_result.data[0]

    user_result = supabase.table("users").select("full_name, company_name").eq("id", current_user["id"]).execute()
    user_info = user_result.data[0] if user_result.data else {}

    ai_data = {}
    if quote.get("ai_output"):
        try:
            ai_data = json.loads(quote["ai_output"])
        except Exception:
            ai_data = {}

    pdf_bytes = _generate_quote_pdf(quote, rfq, user_info, ai_data)

    return StreamingResponse(
        io.BytesIO(pdf_bytes),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="Quote-{quote_id[:8].upper()}.pdf"'},
    )


def _generate_quote_pdf(quote: dict, rfq: dict, user_info: dict, ai_data: dict) -> bytes:
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.lib import colors
    from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer, HRFlowable

    font_name = get_chinese_font()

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
    body_style  = ParagraphStyle("body",  fontName=font_name, fontSize=9,  leading=14, textColor=colors.HexColor("#374151"))
    bold_style  = ParagraphStyle("bold",  fontName=font_name, fontSize=10, leading=16, textColor=colors.HexColor("#1a1a2e"))
    small_style = ParagraphStyle("small", fontName=font_name, fontSize=8,  leading=12, textColor=colors.HexColor("#6b7280"))

    story.append(Paragraph("Quotation", title_style))
    story.append(Spacer(1, 4 * mm))
    story.append(HRFlowable(width=W, thickness=2, color=colors.HexColor("#f59e0b")))
    story.append(Spacer(1, 6 * mm))

    created_str = quote.get("created_at", "")[:10] if quote.get("created_at") else "-"
    company = user_info.get("company_name") or user_info.get("full_name") or "-"

    # 優先使用最終定價
    unit_price  = quote.get("final_unit_price")  or quote.get("unit_price",  0)
    total_price = quote.get("final_total_price") or quote.get("total_price", 0)

    info_data = [
        ["Quote No.",  f"QT-{quote['id'][:8].upper()}",        "Company",  company],
        ["Product",    rfq.get("product_name") or "-",          "Date",     created_str],
        ["Material",   rfq.get("material") or "-",              "Process",  rfq.get("processes") or "-"],
        ["Quantity",   str(rfq.get("quantity") or "-"),         "Status",   rfq.get("status") or "-"],
    ]
    info_table = Table(info_data, colWidths=[25 * mm, 55 * mm, 25 * mm, 55 * mm])
    info_table.setStyle(TableStyle([
        ("FONTNAME",      (0, 0), (-1, -1), font_name),
        ("FONTSIZE",      (0, 0), (-1, -1), 9),
        ("TEXTCOLOR",     (0, 0), (0, -1),  colors.HexColor("#666666")),
        ("TEXTCOLOR",     (2, 0), (2, -1),  colors.HexColor("#666666")),
        ("TOPPADDING",    (0, 0), (-1, -1), 3),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ("VALIGN",        (0, 0), (-1, -1), "MIDDLE"),
    ]))
    story.append(info_table)
    story.append(Spacer(1, 6 * mm))
    story.append(HRFlowable(width=W, thickness=0.5, color=colors.HexColor("#e5e7eb")))
    story.append(Spacer(1, 4 * mm))

    story.append(Paragraph("Pricing", bold_style))
    story.append(Spacer(1, 3 * mm))

    price_data = [
        ["Item",       "Amount (NT$)"],
        ["Unit Price", f"{unit_price:,.1f}"],
        ["Total",      f"{total_price:,.0f}"],
    ]
    price_table = Table(price_data, colWidths=[W * 0.5, W * 0.5])
    price_table.setStyle(TableStyle([
        ("FONTNAME",      (0, 0), (-1, -1), font_name),
        ("FONTSIZE",      (0, 0), (-1, -1), 10),
        ("BACKGROUND",    (0, 0), (-1, 0),  colors.HexColor("#1a1a2e")),
        ("TEXTCOLOR",     (0, 0), (-1, 0),  colors.white),
        ("ALIGN",         (1, 0), (-1, -1), "RIGHT"),
        ("ROWBACKGROUNDS",(0, 1), (-1, -1), [colors.white, colors.HexColor("#f9fafb")]),
        ("GRID",          (0, 0), (-1, -1), 0.5, colors.HexColor("#e5e7eb")),
        ("TOPPADDING",    (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ("LEFTPADDING",   (0, 0), (-1, -1), 8),
        ("RIGHTPADDING",  (0, 0), (-1, -1), 8),
        ("BACKGROUND",    (0, 2), (-1, 2),  colors.HexColor("#fff7ed")),
        ("TEXTCOLOR",     (1, 2), (1, 2),   colors.HexColor("#b45309")),
    ]))
    story.append(price_table)
    story.append(Spacer(1, 6 * mm))

    quote_range = ai_data.get("quote_range", "").strip()
    if quote_range and not _is_ai_error(quote_range):
        story.append(HRFlowable(width=W, thickness=0.5, color=colors.HexColor("#e5e7eb")))
        story.append(Spacer(1, 4 * mm))
        story.append(Paragraph("AI Quote Range", bold_style))
        story.append(Spacer(1, 2 * mm))
        for line in quote_range.splitlines():
            line = line.strip().lstrip("*").strip()
            if line:
                story.append(Paragraph(line, body_style))
        story.append(Spacer(1, 4 * mm))

    process_risk = ai_data.get("process_risk", "").strip()
    if process_risk and not _is_ai_error(process_risk):
        story.append(Paragraph("Process Risk", bold_style))
        story.append(Spacer(1, 2 * mm))
        for line in process_risk.splitlines():
            line = line.strip().lstrip("*").strip()
            if line:
                story.append(Paragraph(line, body_style))
        story.append(Spacer(1, 4 * mm))

    suggestions = ai_data.get("suggestions", "").strip()
    if suggestions and not _is_ai_error(suggestions):
        story.append(Paragraph("Suggestions", bold_style))
        story.append(Spacer(1, 2 * mm))
        for line in suggestions.splitlines():
            line = line.strip().lstrip("*").strip()
            if line:
                story.append(Paragraph(line, body_style))
        story.append(Spacer(1, 4 * mm))

    story.append(HRFlowable(width=W, thickness=0.5, color=colors.HexColor("#e5e7eb")))
    story.append(Spacer(1, 4 * mm))
    story.append(Paragraph("This quotation is valid for 30 days.", small_style))
    story.append(Spacer(1, 8 * mm))

    sign_data = [["Quoted by:", "Reviewed by:", "Customer Confirm:"]]
    sign_table = Table(sign_data, colWidths=[W / 3, W / 3, W / 3])
    sign_table.setStyle(TableStyle([
        ("FONTNAME",      (0, 0), (-1, -1), font_name),
        ("FONTSIZE",      (0, 0), (-1, -1), 9),
        ("TEXTCOLOR",     (0, 0), (-1, -1), colors.HexColor("#666666")),
        ("TOPPADDING",    (0, 0), (-1, -1), 20),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
    ]))
    story.append(sign_table)

    doc.build(story)
    return buffer.getvalue()
