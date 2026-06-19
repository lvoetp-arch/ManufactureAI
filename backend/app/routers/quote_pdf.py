from fastapi import APIRouter, HTTPException, Depends
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import jwt, JWTError
import io
import os
import json

from app.core.config import settings
from app.core.database import supabase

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


def _get_chinese_font() -> str:
    """
    取得可用的中文 TTF/OTF 字型，回傳 reportlab 字型名稱。
    Railway (Linux) 環境：動態下載 NotoSansSC，快取於 /tmp。
    """
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont

    FONT_NAME = "ChineseFont"

    # 已註冊則直接回傳
    try:
        pdfmetrics.getFont(FONT_NAME)
        return FONT_NAME
    except Exception:
        pass

    candidates = [
        # Windows
        r"C:\Windows\Fonts\msjh.ttc",
        r"C:\Windows\Fonts\msjhbd.ttc",
        r"C:\Windows\Fonts\mingliu.ttc",
        r"C:\Windows\Fonts\kaiu.ttf",
        # Linux 系統字型
        "/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/truetype/wqy/wqy-microhei.ttc",
        "/usr/share/fonts/truetype/arphic/uming.ttc",
        # 快取
        "/tmp/NotoSansSC.ttf",
    ]

    for path in candidates:
        if os.path.exists(path):
            try:
                pdfmetrics.registerFont(TTFont(FONT_NAME, path))
                print(f"[pdf] Using font: {path}")
                return FONT_NAME
            except Exception as e:
                print(f"[pdf] Font load failed {path}: {e}")
                continue

    # 動態下載（使用 OTF subset，reportlab 支援）
    try:
        import urllib.request
        # 用 Google Fonts API 的 Noto Sans TC subset（純 TTF，reportlab 相容）
        urls_to_try = [
            ("https://github.com/notofonts/noto-cjk/raw/main/Sans/SubsetOTF/TC/NotoSansCJKtc-Regular.otf", "/tmp/NotoSansSC.ttf"),
            ("https://raw.githubusercontent.com/googlefonts/noto-cjk/main/Sans/SubsetOTF/TC/NotoSansCJKtc-Regular.otf", "/tmp/NotoSansSC.ttf"),
        ]
        for url, ttf_path in urls_to_try:
            try:
                print(f"[pdf] Downloading font from {url}")
                urllib.request.urlretrieve(url, ttf_path)
                pdfmetrics.registerFont(TTFont(FONT_NAME, ttf_path))
                print(f"[pdf] Font downloaded and registered: {ttf_path}")
                return FONT_NAME
            except Exception as e:
                print(f"[pdf] Download failed {url}: {e}")
                continue
    except Exception as e:
        print(f"[pdf] Font download error: {e}")

    print("[pdf] Fallback to Helvetica (no Chinese support)")
    return "Helvetica"


def _is_ai_error(text: str) -> bool:
    """判斷 AI 輸出是否為錯誤訊息（不應放進 PDF）"""
    error_keywords = ["RESOURCE_EXHAUSTED", "429", "503", "AI 分析暫時不可用", "⚠️"]
    return any(k in text for k in error_keywords)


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
    """使用 reportlab 生成報價單 PDF（支援中文 TTF）"""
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
    body_style  = ParagraphStyle("body",  fontName=font_name, fontSize=9,  leading=14, textColor=colors.HexColor("#374151"))
    bold_style  = ParagraphStyle("bold",  fontName=font_name, fontSize=10, leading=16, textColor=colors.HexColor("#1a1a2e"))
    small_style = ParagraphStyle("small", fontName=font_name, fontSize=8,  leading=12, textColor=colors.HexColor("#6b7280"))

    story.append(Paragraph("Quotation", title_style))
    story.append(Spacer(1, 4 * mm))
    story.append(HRFlowable(width=W, thickness=2, color=colors.HexColor("#f59e0b")))
    story.append(Spacer(1, 6 * mm))

    created_str = quote.get("created_at", "")[:10] if quote.get("created_at") else "-"
    company = user_info.get("company_name") or user_info.get("full_name") or "-"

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
        ["Unit Price", f"{quote.get('unit_price', 0):,.1f}"],
        ["Total",      f"{quote.get('total_price', 0):,.0f}"],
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

    # ── AI 分析段落（過濾錯誤訊息）──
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
