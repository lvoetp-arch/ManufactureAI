"""
pdf_fonts.py — 共用中文字型載入模組
優先順序：
  1. 打包字型：backend/app/fonts/msjh.ttc（commit 進 repo，Railway 可靠）
  2. Windows 系統字型（本機開發）
  3. Linux 系統字型（Railway 偶爾有）
  4. Fallback: Helvetica（無中文支援，但 PDF 可開）

動態下載已移除 — 不可靠，Railway 出口網路不穩定。
"""
import os
from pathlib import Path

# 打包字型目錄（相對於本模組位置）
_FONTS_DIR = Path(__file__).parent.parent / "fonts"

_REGISTERED = False
_FONT_NAME = "ChineseFont"


def get_chinese_font() -> str:
    """
    回傳已向 reportlab pdfmetrics 註冊的字型名稱。
    第一次呼叫時註冊；之後直接回傳快取名稱。
    """
    global _REGISTERED

    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont

    if _REGISTERED:
        return _FONT_NAME

    # 候選路徑（依優先順序）
    candidates = [
        # 1. 打包進 repo 的字型（主要解法）
        str(_FONTS_DIR / "msjh.ttc"),
        str(_FONTS_DIR / "msjhbd.ttc"),
        str(_FONTS_DIR / "NotoSansSC-Regular.ttf"),
        str(_FONTS_DIR / "NotoSansSC-Regular.otf"),
        # 2. Windows 本機開發
        r"C:\Windows\Fonts\msjh.ttc",
        r"C:\Windows\Fonts\msjhbd.ttc",
        r"C:\Windows\Fonts\mingliu.ttc",
        r"C:\Windows\Fonts\kaiu.ttf",
        # 3. Linux 系統字型
        "/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/truetype/wqy/wqy-microhei.ttc",
        "/usr/share/fonts/truetype/arphic/uming.ttc",
    ]

    for path in candidates:
        if os.path.exists(path):
            try:
                pdfmetrics.registerFont(TTFont(_FONT_NAME, path))
                _REGISTERED = True
                print(f"[pdf_fonts] Registered: {path}")
                return _FONT_NAME
            except Exception as e:
                print(f"[pdf_fonts] Failed to load {path}: {e}")
                continue

    # Fallback（無中文，但不 crash）
    print("[pdf_fonts] WARNING: No Chinese font found, falling back to Helvetica")
    return "Helvetica"
