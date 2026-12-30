"""Fetterplace & Co. brand helpers for reportlab PDFs (same look as the /cma report).

Import it from anywhere:
    import sys; sys.path.insert(0, "<skill dir>/scripts"); import fetterplace_brand as fb
    c = canvas.Canvas("out.pdf", pagesize=letter); fb.register_fonts()
    y = fb.header(c, "Market Update", "Kitsap County · November 2026", kicker="MONTHLY REPORT", page=1, pages=1)
    y = fb.section(c, fb.M, y, fb.CW, "What changed"); y = fb.para(c, "Body text…", fb.M, y, fb.CW)
    fb.team(c, [{"name": ..., "title": ..., "phone": ..., "email": ..., "web": ...}], 150); fb.footer(c, "Fine print")
CLI:
    python3 fetterplace_brand.py demo out.pdf        # one sample page, to check fonts and logos load
    python3 fetterplace_brand.py install [dest]      # copy logos/fonts to dest (default /home/claude/brand)
Fonts: stand-ins Cormorant Garamond Light (for Freight Big Light) and Montserrat (for Mont). If you hold the
licensed fonts, set FP_HEAD_FONT=<FreightBig .ttf> and FP_BODY_DIR=<folder with Mont-Regular/Medium/SemiBold/Bold.ttf>.
"""
import os, sys, shutil
from reportlab.lib.pagesizes import letter
from reportlab.lib.colors import HexColor, white
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph
from reportlab.lib.styles import ParagraphStyle

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.environ.get("FP_ASSETS", os.path.join(os.path.dirname(HERE), "assets"))
FONTS = os.path.join(ASSETS, "fonts"); LOGOS = os.path.join(ASSETS, "logos")

TEAL = HexColor("#094856"); INK = HexColor("#3A4334"); SAGE = HexColor("#9D9C80"); TAUPE = HexColor("#B29C89")
STONE = HexColor("#D4CAC0"); SLATE = HexColor("#99ABAE"); PAPER = HexColor("#FDFBF8")
MUTED = HexColor("#6E7468"); PANEL = HexColor("#F2EDE7"); LINE = HexColor("#E4DDD5"); SHADE = HexColor("#E7ECEC")
POS = HexColor("#4E6A3B"); NEG = HexColor("#9B5B45")
CHART = ["#094856", "#B29C89", "#9D9C80", "#99ABAE", "#3A4334"]
PW, PH = letter; M = 42; CW = PW - 2 * M
OFFICE = ("Fetterplace & Co. Real Estate", "1200 Bethel Ave", "Port Orchard, WA 98366",
          "Office (360) 535-7763  ·  fetterplaceco.com")

_done = False
def register_fonts():
    """Registers Head, Belleza, Mont-Regular/Medium/SemiBold/Bold."""
    global _done
    if _done: return
    pdfmetrics.registerFont(TTFont("Belleza", os.path.join(FONTS, "Belleza-Regular.ttf")))
    bd = os.environ.get("FP_BODY_DIR")
    for w in ["Regular", "Medium", "SemiBold", "Bold"]:
        p = os.path.join(bd, f"Mont-{w}.ttf") if bd else os.path.join(FONTS, f"Montserrat-{w}.ttf")
        pdfmetrics.registerFont(TTFont(f"Mont-{w}", p))
    pdfmetrics.registerFont(TTFont("Head", os.environ.get("FP_HEAD_FONT", os.path.join(FONTS, "CormorantGaramond-Light.ttf"))))
    _done = True


def T(c, x, y, s, font="Mont-Regular", size=7.8, color=INK, anchor="l", cs=0):
    c.setFont(font, size); c.setFillColor(color)
    if cs:
        w = pdfmetrics.stringWidth(s, font, size) + cs * max(0, len(s) - 1)
        x = x - w if anchor == "r" else x - w / 2 if anchor == "c" else x
        c.drawString(x, y, s, charSpace=cs); return
    {"r": c.drawRightString, "c": c.drawCentredString}.get(anchor, c.drawString)(x, y, s)


def logo(c, name, x, y, h=None, w=None, anchor="l"):
    """Place a logo PNG (y = bottom; give h or w, never both). Names: logo_primary, logo_cobrand,
    logo_circle, logo_badge, logo_wordmark, each also *_white."""
    from reportlab.lib.utils import ImageReader
    p = os.path.join(LOGOS, name + ".png")
    if not os.path.exists(p): raise FileNotFoundError(p)
    img = ImageReader(p); iw, ih = img.getSize()
    if h: w = h * iw / ih
    else: h = w * ih / iw
    if anchor == "r": x -= w
    elif anchor == "c": x -= w / 2
    c.drawImage(img, x, y, w, h, mask="auto"); return w


def paper(c):
    c.setFillColor(PAPER); c.rect(0, 0, PW, PH, stroke=0, fill=1)


def para(c, text, x, ytop, w, size=7.8, lead=11, color=INK, font="Mont-Regular"):
    p = Paragraph(text, ParagraphStyle("p", fontName=font, fontSize=size, leading=lead, textColor=color))
    _, h = p.wrap(w, 2000); p.drawOn(c, x, ytop - h); return ytop - h


def section(c, x, y, w, title):
    T(c, x, y, title.upper(), "Belleza", 9.2, TEAL, cs=1.4)
    c.setStrokeColor(SAGE); c.setLineWidth(0.7); c.line(x, y - 6, x + w, y - 6)
    return y - 20


def header(c, title, facts="", kicker="", page=None, pages=None, big=True, right_note=""):
    """Paper page + teal band + sage rule + white primary logo. Returns the y to start content."""
    register_fonts(); paper(c)
    bh = 112 if big else 66
    c.setFillColor(TEAL); c.rect(0, PH - bh, PW, bh, stroke=0, fill=1)
    c.setFillColor(SAGE); c.rect(0, PH - bh - 2.5, PW, 2.5, stroke=0, fill=1)
    logo(c, "logo_primary_white", M, PH - 44, h=24)
    if kicker: T(c, PW - M, PH - 29, kicker.upper(), "Belleza", 9, white, "r", cs=1.6)
    pg = f"Page {page} of {pages}" if page else ""
    if big:
        if pg: T(c, PW - M, PH - 42, pg, "Mont-Regular", 6.8, STONE, "r")
        sz = 32 if pdfmetrics.stringWidth(title, "Head", 32) < 380 else 24
        T(c, M, PH - 82, title, "Head", sz, white)
        if facts: T(c, M, PH - 99, facts, "Mont-Regular", 7.4, STONE)
        if right_note: T(c, PW - M, PH - 82, right_note, "Mont-Medium", 9, white, "r")
    else:
        T(c, PW - M, PH - 43, "  ·  ".join(s for s in [title, pg] if s), "Mont-Regular", 6.8, STONE, "r")
    return PH - bh - 24


def footer(c, text=""):
    if text: para(c, text, M, 46, CW - 40, 5.6, 7.4, MUTED)
    logo(c, "logo_circle", PW - M, 22, h=24, anchor="r")


def team(c, contacts, y, heading="YOUR FETTERPLACE TEAM"):
    """Contact panel: up to 2 contacts {name, title, phone, email, web} + cobrand logo + office block."""
    ph = 70
    c.setFillColor(PANEL); c.roundRect(M, y - ph, CW, ph, 7, stroke=0, fill=1)
    T(c, M + 14, y - 17, heading, "Belleza", 8.6, TEAL, cs=1.4)
    for i, ct in enumerate(contacts[:2]):
        x = M + 14 + i * 210
        T(c, x, y - 31, ct["name"] + (f"  ·  {ct['title']}" if ct.get("title") else ""), "Mont-SemiBold", 8.2, INK)
        T(c, x, y - 42, ct.get("phone", ""), "Mont-Regular", 7.2, INK)
        T(c, x, y - 52, ct.get("email", ""), "Mont-Regular", 7.2, TEAL)
        if ct.get("web"): T(c, x, y - 61, ct["web"], "Mont-Regular", 6.4, MUTED)
    logo(c, "logo_cobrand", PW - M - 14, y - 38, h=26, anchor="r")
    for j, line in enumerate(OFFICE[1:]):
        T(c, PW - M - 14, y - 49 - 9 * j, line, "Mont-Regular", 6.4, MUTED, "r")
    return y - ph - 16


def demo(out):
    from reportlab.pdfgen import canvas
    c = canvas.Canvas(out, pagesize=letter); register_fonts()
    y = header(c, "Brand Kit Sample Page", "Port Orchard  ·  Fetterplace & Co. Real Estate", kicker="Brand check", page=1, pages=1)
    y = section(c, M, y, CW, "Colors")
    for i, (n, col) in enumerate([("Teal", TEAL), ("Olive", INK), ("Sage", SAGE), ("Taupe", TAUPE), ("Stone", STONE), ("Slate", SLATE), ("Paper", PAPER)]):
        x = M + i * (CW / 7); c.setFillColor(col); c.setStrokeColor(LINE); c.rect(x, y - 34, CW / 7 - 8, 34, stroke=1, fill=1)
        T(c, x, y - 46, n, "Mont-Medium", 7)
    y -= 70
    y = section(c, M, y, CW, "Type")
    T(c, M, y - 22, "Headings in the display serif", "Head", 26, TEAL)
    T(c, M, y - 42, "SUBHEADINGS IN BELLEZA", "Belleza", 10, TEAL, cs=1.4)
    y = para(c, "Body copy is set in Mont (Montserrat stand-in), small and airy, in olive charcoal on paper. "
             "<font name='Mont-SemiBold'>Semibold</font> for emphasis, teal for links and key figures.", M, y - 52, CW * 0.7)
    y -= 24; y = section(c, M, y, CW, "Logos")
    logo(c, "logo_primary", M, y - 36, h=26); logo(c, "logo_badge", M + 150, y - 56, h=50)
    logo(c, "logo_circle", M + 285, y - 54, h=46); logo(c, "logo_wordmark", M + 355, y - 42, h=26)
    team(c, [{"name": "Agent Name", "title": "Broker", "phone": "(360) 000-0000", "email": "agent@fetterplaceco.com", "web": "fetterplaceco.com"}], 170)
    footer(c, "Sample page generated by the Fetterplace brand kit.")
    c.showPage(); c.save(); print("wrote", out)


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "demo"
    if cmd == "demo": demo(sys.argv[2] if len(sys.argv) > 2 else "brand_demo.pdf")
    elif cmd == "install":
        dest = sys.argv[2] if len(sys.argv) > 2 else "/home/claude/brand"
        shutil.copytree(ASSETS, dest, dirs_exist_ok=True); print("copied assets to", dest)
    else: print(__doc__)
