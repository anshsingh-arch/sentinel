"""Module 2 — Romance & Honey-Trap Detection (with anti-false-positive corroboration flags)."""

import re

from app.ai.detectors.base import DetectorRule, HeuristicHit, run_rules

ROMANCE_HONEYTRAP_RULES: tuple[DetectorRule, ...] = (
    DetectorRule(
        domain="honey_trap",
        tactic_code="ACCELERATED_INTIMACY_GROOMING",
        weight=0.42,
        requires_corroboration=True,
        pattern=re.compile(
            r"(?:destiny\s*brought\s*us|you\s*are\s*my\s*soulmate"
            r"|never\s*felt\s*this\s*way\s*so\s*fast"
            r"|meant\s*to\s*be\s*together\s*forever|fell\s*in\s*love\s*with\s*you\s*so\s*quickly)"
            r"|itna\s*jaldi\s*pyaar|tum\s*mere\s*soulmate\s*ho|kismat\s*ne\s*milaya"
            r"|सोलमेट|इतनी\s*जल्दी\s*प्यार|किस्मत\s*ने\s*मिलाया"
            r"|ಸೋಲ್‌?ಮೇಟ್|ಇಷ್ಟು\s*ಬೇಗ\s*ಪ್ರೀತಿ|ವಿಧಿ\s*ನಮ್ಮನ್ನು\s*ಸೇರಿಸಿದೆ",
            re.IGNORECASE,
        ),
        explanation=(
            "Displays unusually rapid emotional intensity "
            "(requires corroboration; affection alone is not fraud)."
        ),
        guidance=(
            "Take time to verify online contacts before sharing sensitive personal or "
            "financial details."
        ),
    ),
    DetectorRule(
        domain="honey_trap",
        tactic_code="MANIPULATIVE_TRUST_BUILDING",
        weight=0.40,
        requires_corroboration=True,
        pattern=re.compile(
            r"(?:i'?ve\s*never\s*trusted\s*anyone\s*like\s*this"
            r"|you\s*are\s*the\s*only\s*one\s*who\s*understands\s*me"
            r"|if\s*you\s*(?:really\s*)?(?:love|trust)\s*me)"
            r"|kabhi\s*kisi\s*par\s*itna\s*bharosa\s*nahi|sirf\s*tum\s*hi\s*samajhte\s*ho"
            r"|agar\s*sach\s*mein\s*(?:pyaar|bharosa)\s*karte\s*ho"
            r"|इतना\s*भरोसा\s*किसी\s*पर\s*नहीं|सिर्फ\s*तुम\s*ही\s*समझते\s*हो"
            r"|अगर\s*सच\s*में\s*(?:प्यार|भरोसा)\s*करते\s*हो"
            r"|ಇಷ್ಟು\s*ನಂಬಿಕೆ\s*ಯಾರ\s*ಮೇಲೂ|ನೀನೇ\s*ನನ್ನನ್ನು\s*ಅರ್ಥ"
            r"|ನಿಜವಾಗಿಯೂ\s*(?:ಪ್ರೀತಿ|ನಂಬಿಕೆ)\s*ಇದ್ದರೆ",
            re.IGNORECASE,
        ),
        explanation=(
            "Uses emotional dependency or conditional trust phrasing to lower skepticism."
        ),
        guidance=(
            "Healthy relationships do not use guilt or conditional trust to pressure you "
            "into decisions."
        ),
    ),
    DetectorRule(
        domain="honey_trap",
        tactic_code="ISOLATION_ATTEMPT",
        weight=0.45,
        requires_corroboration=True,
        pattern=re.compile(
            r"(?:don'?t\s*tell\s*(?:anyone|your\s*(?:family|friends|wife|husband|parents))"
            r"|your\s*(?:family|friends)\s*(?:won'?t|wouldn'?t)\s*understand\s*us"
            r"|move\s*to\s*(?:telegram|whatsapp|private\s*video\s*call)\s*right\s*now)"
            r"|kisi\s*ko\s*mat\s*batana|(?:family|ghar\s*walon)\s*ko\s*mat\s*(?:batana|bolna)"
            r"|किसी\s*को\s*मत\s*बताना|परिवार\s*को\s*मत\s*(?:बोलना|बताना)|घर\s*वालों\s*को\s*मत"
            r"|ಯಾರಿಗೂ\s*ಹೇಳಬೇಡ|ಮನೆಯವರಿಗೆ\s*ಹೇಳಬೇಡ|ಕುಟುಂಬದವರಿಗೆ\s*ಹೇಳಬೇಡ",
            re.IGNORECASE,
        ),
        explanation=(
            "Discourages consulting friends/family or pushes rapidly onto unmoderated "
            "private channels."
        ),
        guidance=(
            "Be cautious when a new contact discourages you from talking to trusted friends "
            "or family."
        ),
    ),
    DetectorRule(
        domain="honey_trap",
        tactic_code="SUSPICIOUS_SECRECY_REQUEST",
        weight=0.38,
        requires_corroboration=True,
        pattern=re.compile(
            r"(?:keep\s*(?:our\s*plan|us|this\s*transfer|this\s*conversation)"
            r"\s*(?:strictly\s*)?between\s*us"
            r"|promise\s*you\s*won'?t\s*mention\s*this\s*to\s*anyone)"
            r"|sirf\s*hamare\s*beech\s*rakhna|yeh\s*baat\s*secret\s*rakhna"
            r"|सिर्फ\s*हमारे\s*बीच\s*रखना|यह\s*बात\s*सीक्रेट\s*रखना"
            r"|ನಮ್ಮಿಬ್ಬರ\s*ನಡುವೆ\s*ಮಾತ್ರ\s*ಇರಲಿ|ಈ\s*ವಿಷಯ\s*ಸೀಕ್ರೆಟ್\s*ಇರಲಿ",
            re.IGNORECASE,
        ),
        explanation=(
            "Requests secrecy around plans or conversations "
            "(requires corroborating risk signals)."
        ),
        guidance=(
            "Secrecy paired with urgency or financial requests is a classic "
            "social-engineering red flag."
        ),
    ),
    DetectorRule(
        domain="honey_trap",
        tactic_code="FABRICATED_EMERGENCY_MONEY",
        weight=0.78,
        pattern=re.compile(
            r"(?:stuck\s*at\s*(?:customs|airport)|urgent\s*(?:hospital|medical)\s*bill"
            r"|flight\s*ticket\s*money|frozen\s*overseas\s*account|customs\s*clearance\s*fee)"
            r".{0,55}(?:send|transfer|upi|crypto|gift\s*card|wire|help\s*me\s*with)"
            r"|(?:customs|airport|parcel|overseas).{0,35}(?:fasa|rok|clearance|fine|fee)"
            r".{0,50}(?:bhejo|transfer|upi|paise|rs\.?|₹)"
            r"|(?:कस्टम्स|एयरपोर्ट|विदेश|पार्सल).{0,40}(?:फंस|रोक|फीस|जुर्माना|क्लीयरेंस)"
            r".{0,55}(?:भेजो|भेज\s*दो|ट्रांसफर|यूपीआई|पैसे|रुपये|₹)"
            r"|(?:ಕಸ್ಟಮ್ಸ್|ಏರ್‌?ಪೋರ್ಟ್|ವಿದೇಶ|ಪಾರ್ಸೆಲ್).{0,40}(?:ಸಿಕ್ಕಿ|ತಡೆ|ಫೀಸ್|ದಂಡ|ಕ್ಲಿಯರೆನ್ಸ್)"
            r".{0,55}(?:ಕಳುಹಿಸಿ|ಟ್ರಾನ್ಸ್‌?ಫರ್|ಯುಪಿಐ|ಹಣ|ರೂಪಾಯಿ|₹)",
            re.IGNORECASE,
        ),
        explanation=(
            "Combines a classic overseas/customs/medical emergency story with a direct "
            "request for funds."
        ),
        guidance=(
            "Never send money, UPI transfers, crypto, or gift cards to someone you have "
            "only met online."
        ),
    ),
    DetectorRule(
        domain="honey_trap",
        tactic_code="SENSITIVE_INFO_HARVESTING",
        weight=0.68,
        pattern=re.compile(
            r"(?:send\s*me\s*(?:a\s*)?(?:private|intimate|nude|hot)\s*(?:pic|photo|video)"
            r"|share\s*(?:your\s*)?(?:aadhaar|passport|pan\s*card|home\s*address"
            r"|office\s*contacts|bank\s*statement))"
            r"|(?:प्राइवेट|इंटिमेट|न्यूड).{0,25}(?:फोटो|वीडियो).{0,20}(?:भेजो|शेयर)"
            r"|(?:ಪ್ರೈವೇಟ್|ನ್ಯೂಡ್).{0,25}(?:ಫೋಟೋ|ವಿಡಿಯೋ).{0,20}(?:ಕಳುಹಿಸಿ|ಶೇರ್)",
            re.IGNORECASE,
        ),
        explanation=(
            "Attempts to collect intimate media or sensitive identity/workplace contact details."
        ),
        guidance=(
            "Do not share intimate photos, ID documents, or personal contact lists with "
            "unverified online contacts."
        ),
    ),
)


def detect_romance_honeytrap(
    redacted_messages: list[tuple[int, str, str]],
) -> list[HeuristicHit]:
    """Run Module 2 romance and honey-trap detectors."""
    return run_rules(ROMANCE_HONEYTRAP_RULES, redacted_messages)
