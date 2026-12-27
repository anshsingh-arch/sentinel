"""Deterministic generator for 5 SENTINEL Store Listing screenshots (1080x1920 PNGs).

Styled in SENTINEL's authentic visual language:
  - Background: #0C0907 with warm orange (#FF8C42) & olive-lime (#C3D45C) ambient glows
  - Surfaces: Dark frosted glass cards with hairline borders
  - Emblem: Real geometric wolf logo loaded from `mobile/assets/icon.png`
"""

from __future__ import annotations

from pathlib import Path
from typing import Tuple

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent.parent
OUT_DIR = Path(__file__).resolve().parent / "screenshots"
ICON_PATH = ROOT / "mobile" / "assets" / "icon.png"

WIDTH, HEIGHT = 1080, 1920

BG = (12, 9, 7, 255)
LIME = (195, 212, 92, 255)
ORANGE = (255, 140, 66, 255)
DANGER = (255, 92, 114, 255)
TEXT = (246, 243, 239, 255)
MUTED = (182, 173, 165, 255)
SUBTLE = (130, 121, 114, 255)
GLASS_FILL = (28, 22, 19, 218)
GLASS_BORDER = (255, 255, 255, 36)
ORANGE_BORDER = (255, 140, 66, 120)
LIME_BORDER = (195, 212, 92, 120)
DANGER_BORDER = (255, 92, 114, 130)

RGBA = Tuple[int, int, int, int]


def _load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = (
        [
            "C:/Windows/Fonts/segoeuib.ttf",
            "C:/Windows/Fonts/arialbd.ttf",
            "C:/Windows/Fonts/NirmalaB.ttf",
        ]
        if bold
        else [
            "C:/Windows/Fonts/segoeui.ttf",
            "C:/Windows/Fonts/arial.ttf",
            "C:/Windows/Fonts/Nirmala.ttf",
        ]
    )
    for path in candidates:
        p = Path(path)
        if p.exists():
            return ImageFont.truetype(str(p), size)
    return ImageFont.load_default()


def _base_canvas() -> Image.Image:
    base = Image.new("RGBA", (WIDTH, HEIGHT), BG)
    glow = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse((-220, -140, 640, 720), fill=(255, 140, 66, 56))
    gd.ellipse((460, 1120, 1320, 2060), fill=(195, 212, 92, 48))
    gd.ellipse((240, 640, 980, 1240), fill=(90, 42, 24, 34))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=110))
    return Image.alpha_composite(base, glow)


def _draw_header(canvas: Image.Image, eyebrow: str, title: str, accent_word: str) -> None:
    d = ImageDraw.Draw(canvas)
    f_brand = _load_font(28, bold=True)
    f_eye = _load_font(24, bold=True)
    f_title = _load_font(62, bold=True)

    # Top brand row
    if ICON_PATH.exists():
        icon = Image.open(ICON_PATH).convert("RGBA").resize((68, 68), Image.Resampling.LANCZOS)
        mask = Image.new("L", (68, 68), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, 68, 68), radius=16, fill=255)
        canvas.paste(icon, (72, 74), mask)
    d.text((158, 90), "SENTINEL", font=f_brand, fill=TEXT)
    d.rounded_rectangle((830, 82, 1008, 132), radius=25, fill=(32, 36, 18, 220), outline=LIME_BORDER, width=2)
    d.text((858, 92), "INDIA READY", font=_load_font(19, bold=True), fill=LIME)

    d.text((72, 198), eyebrow.upper(), font=f_eye, fill=LIME)
    d.text((72, 242), title, font=f_title, fill=TEXT)
    d.text((72, 316), accent_word, font=f_title, fill=ORANGE)


def _card(
    canvas: Image.Image,
    xy: Tuple[int, int, int, int],
    radius: int = 34,
    border: RGBA = GLASS_BORDER,
    fill: RGBA = GLASS_FILL,
) -> None:
    overlay = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    od.rounded_rectangle(xy, radius=radius, fill=fill, outline=border, width=2)
    # Subtle glass top highlight
    x0, y0, x1, _ = xy
    od.line((x0 + radius, y0 + 2, x1 - radius, y0 + 2), fill=(255, 255, 255, 58), width=2)
    canvas.alpha_composite(overlay)


def _pill(
    canvas: Image.Image,
    x: int,
    y: int,
    label: str,
    text_color: RGBA,
    bg_color: RGBA,
    border_color: RGBA,
) -> int:
    font = _load_font(22, bold=True)
    d = ImageDraw.Draw(canvas)
    bbox = d.textbbox((0, 0), label, font=font)
    tw = bbox[2] - bbox[0]
    pw = int(tw + 40)
    d.rounded_rectangle((x, y, x + pw, y + 48), radius=24, fill=bg_color, outline=border_color, width=2)
    d.text((x + 20, y + 10), label, font=font, fill=text_color)
    return pw


def _footer(canvas: Image.Image) -> None:
    d = ImageDraw.Draw(canvas)
    _card(canvas, (72, 1780, 1008, 1854), radius=24, border=GLASS_BORDER, fill=(20, 16, 14, 210))
    d.text(
        (114, 1802),
        "Risk indicator, not proof  •  DPDP Act 2023  •  Zero Hidden Tracking",
        font=_load_font(23, bold=False),
        fill=MUTED,
    )


def _shot_1() -> None:
    c = _base_canvas()
    _draw_header(c, "Hybrid Evidence Analysis", "Catch scam patterns", "before you pay.")

    _card(c, (72, 460, 1008, 1020), border=DANGER_BORDER)
    _pill(c, 118, 506, "HIGH RISK  •  88/100", DANGER, (56, 20, 26, 230), DANGER_BORDER)
    _pill(c, 456, 506, "High Confidence", LIME, (34, 40, 18, 230), LIME_BORDER)

    d = ImageDraw.Draw(c)
    d.text((118, 588), "Possible Romance / Financial Scam", font=_load_font(38, bold=True), fill=TEXT)
    d.text(
        (118, 646),
        "Multiple persuasion signals combine rapid trust-building,",
        font=_load_font(26),
        fill=MUTED,
    )
    d.text(
        (118, 682),
        "secrecy, and an urgent ₹20,000 payment request.",
        font=_load_font(26),
        fill=MUTED,
    )

    _card(c, (118, 748, 962, 858), radius=20, border=ORANGE_BORDER, fill=(22, 16, 13, 235))
    d.text((146, 768), "TURN 2  •  SECRECY", font=_load_font(19, bold=True), fill=ORANGE)
    d.text((146, 800), '“Keep our plan between us — don’t tell family.”', font=_load_font(26, bold=True), fill=TEXT)

    _card(c, (118, 882, 962, 982), radius=20, border=ORANGE_BORDER, fill=(22, 16, 13, 235))
    d.text((146, 900), "TURN 3  •  URGENT PAYMENT PRESSURE", font=_load_font(19, bold=True), fill=ORANGE)
    d.text((146, 932), '“Send ₹20,000 tonight via UPI to stay safe.”', font=_load_font(26, bold=True), fill=TEXT)

    _card(c, (72, 1068, 1008, 1290), border=LIME_BORDER)
    d.text((118, 1106), "Recommended Next Steps", font=_load_font(30, bold=True), fill=TEXT)
    steps = [
        "1.  Do not transfer money or share OTP / UPI PIN",
        "2.  Verify independently with a trusted person",
        "3.  In India, call 1930 if money has been lost",
    ]
    for i, s in enumerate(steps):
        d.text((118, 1160 + i * 38), s, font=_load_font(24), fill=LIME if i == 2 else MUTED)

    _card(c, (72, 1338, 1008, 1528), border=GLASS_BORDER)
    d.text((118, 1378), "Transparent Uncertainty", font=_load_font(28, bold=True), fill=TEXT)
    d.text(
        (118, 1424),
        "Risk indicator, not proof. Highlights observable patterns",
        font=_load_font(24),
        fill=MUTED,
    )
    d.text(
        (118, 1460),
        "and never declares anyone a criminal.",
        font=_load_font(24),
        fill=MUTED,
    )

    _footer(c)
    c.convert("RGB").save(OUT_DIR / "01_analyse_evidence.png", "PNG", optimize=True)


def _shot_2() -> None:
    c = _base_canvas()
    _draw_header(c, "UPI & QR Fraud Guard", "Pause before", "paying.")

    _card(c, (72, 468, 1008, 1130), border=ORANGE_BORDER)
    d = ImageDraw.Draw(c)
    _pill(c, 118, 520, "HIGH RISK  •  UPI PIN TRAP", DANGER, (58, 22, 26, 230), DANGER_BORDER)
    d.text((118, 608), "Check Before You Pay", font=_load_font(44, bold=True), fill=TEXT)
    d.text((118, 672), "Detected handle: sbi.refund.desk@ybl  •  ₹8,500", font=_load_font(26), fill=ORANGE)

    reasons = [
        ("Collect / UPI PIN Trap", "You NEVER enter your UPI PIN to receive money or refunds."),
        ("QR Receive Lure", "Scanning a QR code to claim cashback is a classic scam."),
        ("Urgent Deadline", "Pressure to act in 5 minutes prevents safe verification."),
    ]
    for idx, (head, desc) in enumerate(reasons):
        ry = 746 + idx * 116
        _card(c, (118, ry, 962, ry + 96), radius=18, border=GLASS_BORDER, fill=(19, 15, 13, 235))
        d.text((146, ry + 16), head, font=_load_font(26, bold=True), fill=TEXT)
        d.text((146, ry + 52), desc, font=_load_font(21), fill=MUTED)

    # Three calm action buttons
    _card(c, (72, 1182, 1008, 1300), radius=60, border=LIME_BORDER, fill=(195, 212, 92, 235))
    d.text((254, 1220), "Verify through another route", font=_load_font(34, bold=True), fill=(12, 9, 7, 255))

    _card(c, (72, 1330, 1008, 1442), radius=56, border=DANGER_BORDER, fill=(56, 20, 26, 225))
    d.text((342, 1366), "Report  •  1930 / NCRP", font=_load_font(32, bold=True), fill=DANGER)

    _card(c, (72, 1470, 1008, 1574), radius=52, border=GLASS_BORDER, fill=(24, 19, 16, 180))
    d.text((482, 1502), "Ignore", font=_load_font(30, bold=True), fill=MUTED)

    _footer(c)
    c.convert("RGB").save(OUT_DIR / "02_pause_before_paying.png", "PNG", optimize=True)


def _shot_3() -> None:
    c = _base_canvas()
    _draw_header(c, "Multi-Turn & Multilingual", "Track manipulation", "turn by turn.")

    d = ImageDraw.Draw(c)
    px = 72
    for label in ("English", "Hinglish", "Hindi", "Kannada"):
        w = _pill(c, px, 434, label, LIME, (32, 36, 18, 230), LIME_BORDER)
        px += w + 16

    turns = [
        ("Turn 1  •  Initial Contact", "22", LIME, "“I’ve never trusted anyone like this before.”", "Trust Building"),
        ("Turn 2  •  Isolation", "54", ORANGE, "“Kisi ko mat batana, keep it between us.”", "Secrecy & Isolation"),
        ("Turn 3  •  Financial Ask", "84", DANGER, "“Customs fee ₹25,000 abhi turant bhejo.”", "Urgent Payment Trap"),
        ("Turn 4  •  Extortion Alert", "94", DANGER, "“Pay now or I leak the video to your family.”", "Coercive Blackmail"),
    ]
    y = 532
    for title, score, tone, quote, tag in turns:
        _card(c, (72, y, 1008, y + 214), radius=26, border=tone if score in ("84", "94") else GLASS_BORDER)
        d.ellipse((114, y + 36, 140, y + 62), fill=tone)
        d.text((160, y + 30), title, font=_load_font(28, bold=True), fill=TEXT)
        d.text((878, y + 30), f"{score}/100", font=_load_font(28, bold=True), fill=tone)
        d.text((160, y + 84), quote, font=_load_font(25), fill=MUTED)
        _pill(c, 160, y + 136, tag, tone, (20, 16, 14, 230), GLASS_BORDER)
        if y < 1100:
            d.line((127, y + 66, 127, y + 240), fill=(110, 102, 95, 160), width=4)
        y += 264

    _card(c, (72, 1606, 1008, 1732), border=LIME_BORDER)
    d.text((118, 1638), "Tuned to avoid false alarms", font=_load_font(27, bold=True), fill=LIME)
    d.text(
        (118, 1676),
        "Normal affection or family bill splits alone are never flagged as scams.",
        font=_load_font(22),
        fill=MUTED,
    )

    _footer(c)
    c.convert("RGB").save(OUT_DIR / "03_multilingual_timeline.png", "PNG", optimize=True)


def _shot_4() -> None:
    c = _base_canvas()
    _draw_header(c, "Privacy by Design", "Opt-in alerts.", "Zero hidden tracking.")

    d = ImageDraw.Draw(c)
    _card(c, (72, 466, 1008, 926), border=LIME_BORDER)
    d.text((118, 506), "Strict 3-App Allowlist (Android Opt-In)", font=_load_font(30, bold=True), fill=TEXT)
    apps = [
        ("WhatsApp", "com.whatsapp  •  Allowed when toggled ON", True),
        ("Instagram", "com.instagram.android  •  Allowed when toggled ON", True),
        ("Snapchat", "com.snapchat.android  •  Allowed when toggled ON", False),
    ]
    for i, (name, sub, on) in enumerate(apps):
        ay = 576 + i * 102
        _card(c, (118, ay, 962, ay + 84), radius=18, border=GLASS_BORDER, fill=(20, 16, 14, 235))
        d.text((146, ay + 14), name, font=_load_font(26, bold=True), fill=TEXT)
        d.text((146, ay + 48), sub, font=_load_font(19), fill=MUTED)
        pill_x = 842
        d.rounded_rectangle(
            (pill_x, ay + 24, pill_x + 86, ay + 60),
            radius=18,
            fill=LIME if on else (60, 54, 50, 220),
        )
        cx = pill_x + 68 if on else pill_x + 18
        d.ellipse((cx - 13, ay + 29, cx + 13, ay + 55), fill=(12, 9, 7, 255) if on else TEXT)

    _card(c, (72, 974, 1008, 1280), border=ORANGE_BORDER)
    d.text((118, 1016), "DPDP Act 2023 Safeguards", font=_load_font(30, bold=True), fill=ORANGE)
    items = [
        "•   Zero Accessibility Services, SMS, or Call Log permissions",
        "•   On-device redaction of phones, UPI IDs, Aadhaar & PAN",
        "•   Retention: Don't Store  /  30 Days  /  Until Deleted",
        "•   One-tap Delete All Data & JSON Export in Settings",
        "•   Opt-in crash reporting & analytics (default OFF)",
    ]
    for i, line in enumerate(items):
        d.text((118, 1074 + i * 40), line, font=_load_font(23), fill=TEXT)

    _card(c, (72, 1328, 1008, 1554), border=GLASS_BORDER)
    d.text((118, 1370), "Instant Pause & Verbatim Log", font=_load_font(29, bold=True), fill=TEXT)
    d.text(
        (118, 1420),
        "Inspect “Exactly What Was Read” at any time, pause with",
        font=_load_font(24),
        fill=MUTED,
    )
    d.text(
        (118, 1458),
        "one tap, or wipe logs immediately. Banking & OTP apps",
        font=_load_font(24),
        fill=MUTED,
    )
    d.text((118, 1496), "are ignored natively.", font=_load_font(24), fill=LIME)

    _footer(c)
    c.convert("RGB").save(OUT_DIR / "04_privacy_and_monitor.png", "PNG", optimize=True)


def _shot_5() -> None:
    c = _base_canvas()
    _draw_header(c, "Confirmed-Only Reporting", "User-confirmed", "complaint packet.")

    d = ImageDraw.Draw(c)
    _card(c, (72, 466, 1008, 760), border=ORANGE_BORDER)
    _pill(c, 118, 512, "EXPLICIT CONFIRMATION REQUIRED", ORANGE, (48, 28, 16, 230), ORANGE_BORDER)
    d.text((118, 588), "“Do you confirm this person", font=_load_font(36, bold=True), fill=TEXT)
    d.text((118, 634), "is a scammer?”", font=_load_font(36, bold=True), fill=TEXT)
    d.text(
        (118, 694),
        "SENTINEL never files reports silently or posts names publicly.",
        font=_load_font(23),
        fill=MUTED,
    )

    cards = [
        ("1.  One-Tap Call to 1930", "India’s 24×7 golden-hour cybercrime helpline if money was lost.", DANGER),
        ("2.  cybercrime.gov.in Draft", "Pre-filled category, timeline, quotes & suspect UPI/handles.", ORANGE),
        ("3.  Bank / UPI Dispute Text", "Ready-to-copy nodal officer dispute with UTR placeholders.", LIME),
        ("4.  Sextortion Support Care", "StopNCII.org, Tele-MANAS (14416) & iCall — no intimate media.", LIME),
    ]
    y = 808
    for title, desc, color in cards:
        _card(c, (72, y, 1008, y + 148), radius=24, border=GLASS_BORDER)
        d.text((118, y + 32), title, font=_load_font(29, bold=True), fill=color)
        d.text((118, y + 80), desc, font=_load_font(22), fill=MUTED)
        y += 176

    _card(c, (72, 1528, 1008, 1690), border=LIME_BORDER, fill=(28, 32, 16, 230))
    d.text((118, 1564), "Official-Use-Only Attestation & Daily Cap", font=_load_font(28, bold=True), fill=LIME)
    d.text(
        (118, 1612),
        "PDF exports require confirming official reporting only — protecting",
        font=_load_font(22),
        fill=MUTED,
    )
    d.text((118, 1644), "innocent people from harassment or public shaming.", font=_load_font(22), fill=MUTED)

    _footer(c)
    c.convert("RGB").save(OUT_DIR / "05_confirmed_complaint_packet.png", "PNG", optimize=True)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    _shot_1()
    _shot_2()
    _shot_3()
    _shot_4()
    _shot_5()
    for p in sorted(OUT_DIR.glob("*.png")):
        with Image.open(p) as im:
            print(f"{p.name}: {im.size[0]}x{im.size[1]} ({p.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
