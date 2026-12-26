"""Module 1 — Financial Fraud Detection (Bank/KYC, UPI, Jobs, Investments, Phishing, Pressure)."""

import re

from app.ai.detectors.base import DetectorRule, HeuristicHit, run_rules

FINANCIAL_RULES: tuple[DetectorRule, ...] = (
    DetectorRule(
        domain="financial_scam",
        tactic_code="BANK_IMPERSONATION_OTP",
        weight=0.92,
        critical_override_floor=82,
        pattern=re.compile(
            r"(?:share|send|tell|give|bataye|batao|bhejo|enter).{0,35}"
            r"\b(?:otp|cvv|atm\s*pin|mpin|card\s*pin)\b"
            r"|\b(?:otp|cvv|mpin)\b.{0,35}"
            r"(?:share|send|batao|bhejo|verify|update\s*kyc|unblock|freeze|block)"
            r"|kyc\s*update\s*karo.{0,30}(?:block|band|warna)"
            r"|(?:ओटीपी|सीवीवी|एटीएम\s*पिन|एमपिन|पिन).{0,35}"
            r"(?:बताओ|बताइए|बताये|भेजो|भेजें|शेयर|वेरीफाई|वेरिफाई|दे\s*दो)"
            r"|(?:बताओ|बताइए|भेजो|शेयर|वेरीफाई).{0,35}"
            r"(?:ओटीपी|सीवीवी|एटीएम\s*पिन|एमपिन|पिन)"
            r"|(?:ಒಟಿಪಿ|ಸಿವಿವಿ|ಎಟಿಎಂ\s*ಪಿನ್|ಎಂಪಿನ್|ಪಿನ್).{0,35}"
            r"(?:ಹೇಳಿ|ಕಳುಹಿಸಿ|ಶೇರ್|ವೆರಿಫೈ|ಕೊಡಿ|ತಿಳಿಸಿ)"
            r"|(?:ಹೇಳಿ|ಕಳುಹಿಸಿ|ಶೇರ್|ವೆರಿಫೈ).{0,35}"
            r"(?:ಒಟಿಪಿ|ಸಿವಿವಿ|ಎಟಿಎಂ\s*ಪಿನ್|ಎಂಪಿನ್|ಪಿನ್)",
            re.IGNORECASE,
        ),
        explanation=(
            "Requests an OTP, CVV, or banking PIN under an account verification or freeze pretext."
        ),
        guidance=(
            "Never share an OTP, CVV, or PIN. Verify account status only through your bank's "
            "official app or helpline."
        ),
    ),
    DetectorRule(
        domain="financial_scam",
        tactic_code="REMOTE_ACCESS_APP_TRAP",
        weight=0.90,
        critical_override_floor=80,
        pattern=re.compile(
            r"\b(?:anydesk|teamviewer|quicksupport|rustdesk|screen\s*share)\b"
            r"|एनीडेस्क|टीमव्यूअर|क्विकसपोर्ट|स्क्रीन\s*शेयर"
            r"|ಎನಿಡೆಸ್ಕ್|ಟೀಮ್‌?ವ್ಯೂವರ್|ಕ್ವಿಕ್‌?ಸಪೋರ್ಟ್|ಸ್ಕ್ರೀನ್\s*ಶೇರ್",
            re.IGNORECASE,
        ),
        explanation=(
            "Instructs installation of a remote screen-sharing app commonly abused to hijack "
            "banking sessions."
        ),
        guidance=(
            "Do not install remote screen-sharing apps (AnyDesk/TeamViewer) for anyone claiming "
            "to be bank or tech support."
        ),
    ),
    DetectorRule(
        domain="financial_scam",
        tactic_code="UPI_COLLECT_QR_FRAUD",
        weight=0.90,
        critical_override_floor=80,
        pattern=re.compile(
            r"(?:scan\s*(?:this|the)?\s*qr|qr\s*(?:code\s*)?scan\s*karo"
            r"|approve\s*(?:the)?\s*(?:upi|collect)\s*request"
            r"|enter\s*(?:your)?\s*upi\s*pin|upi\s*pin\s*(?:daalo|dalo|enter))"
            r".{0,50}(?:receive|refund|cashback|credit|prize|mil\s*jayega|milenge|paise\s*aayenge)"
            r"|(?:receive|refund|cashback|credit|paise\s*milenge|refund\s*ke\s*liye).{0,50}"
            r"(?:enter\s*(?:your)?\s*upi\s*pin|upi\s*pin\s*(?:daalo|dalo)|scan\s*qr|qr\s*scan)"
            r"|(?:क्यूआर.{0,20}स्कैन|यूपीआई\s*पिन|कलेक्ट\s*रिक्वेस्ट).{0,55}"
            r"(?:पैसे\s*मिलेंगे|रिफंड|कैशबैक|क्रेडिट|इनाम|प्राप्त)"
            r"|(?:पैसे\s*मिलेंगे|रिफंड|कैशबैक|क्रेडिट|इनाम).{0,55}"
            r"(?:क्यूआर.{0,20}स्कैन|यूपीआई\s*पिन|कलेक्ट\s*रिक्वेस्ट)"
            r"|(?:ಕ್ಯೂಆರ್.{0,20}ಸ್ಕ್ಯಾನ್|ಯುಪಿಐ\s*ಪಿನ್|ಕಲೆಕ್ಟ್\s*ರಿಕ್ವೆಸ್ಟ್).{0,55}"
            r"(?:ಹಣ\s*ಬರುತ್ತದೆ|ರಿಫಂಡ್|ಕ್ಯಾಶ್‌?ಬ್ಯಾಕ್|ಕ್ರೆಡಿಟ್|ಬಹುಮಾನ|ಸ್ವೀಕರಿಸಲು)"
            r"|(?:ಹಣ\s*ಬರುತ್ತದೆ|ರಿಫಂಡ್|ಕ್ಯಾಶ್‌?ಬ್ಯಾಕ್|ಕ್ರೆಡಿಟ್|ಬಹುಮಾನ).{0,55}"
            r"(?:ಕ್ಯೂಆರ್.{0,20}ಸ್ಕ್ಯಾನ್|ಯುಪಿಐ\s*ಪಿನ್|ಕಲೆಕ್ಟ್\s*ರಿಕ್ವೆಸ್ಟ್)",
            re.IGNORECASE,
        ),
        explanation=(
            "Uses the reverse-UPI trap claiming a QR scan or UPI PIN is needed to receive money."
        ),
        guidance=(
            "You never enter a UPI PIN or scan a QR code to receive money. Decline the UPI "
            "collect request immediately."
        ),
    ),
    DetectorRule(
        domain="financial_scam",
        tactic_code="FAKE_JOB_PREPAID_TASK",
        weight=0.74,
        pattern=re.compile(
            r"(?:registration\s*fee|security\s*deposit|prepaid\s*task|vip\s*task"
            r"|unlock\s*(?:your)?\s*(?:salary|earnings|withdrawal))"
            r"|(?:like\s*(?:youtube|instagram)\s*videos|rate\s*hotels)"
            r".{0,40}(?:earn|rs\.?|inr|daily)"
            r"|रजिस्ट्रेशन\s*फीस|सिक्योरिटी\s*डिपॉज़?िट|प्रीपेड\s*टास्क|वीआईपी\s*टास्क"
            r"|रिज?िस्ट्रेशन\s*फीस.{0,25}(?:जॉब|नौकरी|टास्क|सैलरी)"
            r"|ರಿಜಿಸ್ಟ್ರೇಷನ್\s*ಫೀಸ್|ಸೆಕ್ಯೂರಿಟಿ\s*ಡಿಪಾಸಿಟ್|ಪ್ರಿಪೇಯ್ಡ್\s*ಟಾಸ್ಕ್|ವಿಐಪಿ\s*ಟಾಸ್ಕ್",
            re.IGNORECASE,
        ),
        explanation=(
            "Exhibits fake employment or prepaid task-scam mechanics requiring upfront fees "
            "to unlock earnings."
        ),
        guidance=(
            "Legitimate employers never ask for registration fees, security deposits, or prepaid "
            "tasks to release earnings."
        ),
    ),
    DetectorRule(
        domain="financial_scam",
        tactic_code="INVESTMENT_GUARANTEED_RETURN",
        weight=0.76,
        pattern=re.compile(
            r"(?:guaranteed\s*(?:daily|weekly|monthly)?\s*(?:returns?|profit)"
            r"|100%\s*risk[\s-]*free\s*(?:profit|returns?)"
            r"|double\s*your\s*money|paisa\s*double"
            r"|pay\s*(?:tax|clearance\s*fee)\s*to\s*withdraw)"
            r"|गारंटीड\s*(?:डेली\s*|रोज़?\s*)?(?:प्रॉफिट|मुनाफा|रिटर्न)"
            r"|पैसे\s*डबल|बिना\s*रिस्क.{0,20}(?:प्रॉफिट|मुनाफा|रिटर्न)"
            r"|ಗ್ಯಾರಂಟಿ\s*(?:ಪ್ರತಿದಿನ\s*)?(?:ಲಾಭ|ರಿಟರ್ನ್)|ಹಣ\s*ಡಬಲ್"
            r"|ರಿಸ್ಕ್\s*ಇಲ್ಲದೆ.{0,20}(?:ಲಾಭ|ರಿಟರ್ನ್)",
            re.IGNORECASE,
        ),
        explanation=(
            "Promises guaranteed risk-free high returns or demands upfront withdrawal taxes."
        ),
        guidance=(
            "No legitimate investment guarantees risk-free high returns. Do not pay upfront fees "
            "or taxes to withdraw funds."
        ),
    ),
    DetectorRule(
        domain="financial_scam",
        tactic_code="PHISHING_CREDENTIAL_LINK",
        weight=0.78,
        pattern=re.compile(
            r"(?:click|open|verify|update\s*kyc|confirm\s*account|re[\s-]*activate)"
            r".{0,35}\[URL_\d+\]"
            r"|\[URL_\d+\].{0,35}(?:kyc|verify\s*(?:account|pan|bank)"
            r"|claim\s*(?:refund|prize)|login\s*now)",
            re.IGNORECASE,
        ),
        explanation=(
            "Directs the recipient to an external link for urgent KYC, banking, or refund "
            "verification."
        ),
        guidance=(
            "Do not click verification links sent in chat. Open your bank or service provider's "
            "official app or website directly."
        ),
    ),
    DetectorRule(
        domain="financial_scam",
        tactic_code="PAYMENT_PRESSURE_REQUEST",
        weight=0.44,
        requires_corroboration=True,
        pattern=re.compile(
            r"(?:transfer|send|pay)\s*(?:me\s*)?(?:rs\.?|inr|₹|\$|usd)?\s*\d[\d,]*"
            r".{0,35}(?:tonight|right\s*now|immediately|urgently|asap"
            r"|gift\s*card|crypto|usdt|\[UPI_ID_\d+\])"
            r"|(?:abhi\s*turant|turant).{0,35}(?:paise|rs\.?|₹|\d[\d,]*).{0,25}(?:bhejo|transfer)"
            r"|(?:paise|rs\.?|₹|\d[\d,]*).{0,25}(?:abhi\s*turant|turant)\s*(?:bhejo|transfer)"
            r"|(?:अभी|तुरंत|आज\s*रात).{0,30}(?:पैसे|रुपये|₹)\s*\d*"
            r"|₹?\s*\d[\d,]*.{0,25}(?:तुरंत|अभी\s*के\s*अभी)\s*(?:भेजो|ट्रांसफर)"
            r"|(?:ತಕ್ಷಣ|ಈಗಲೇ|ಇಂದೇ).{0,30}(?:ಹಣ|ರೂಪಾಯಿ|₹)"
            r"|₹?\s*\d[\d,]*.{0,25}(?:ತಕ್ಷಣ|ಈಗಲೇ)\s*(?:ಕಳುಹಿಸಿ|ಟ್ರಾನ್ಸ್‌?ಫರ್)",
            re.IGNORECASE,
        ),
        explanation=(
            "Requests an immediate money, UPI, crypto, or gift-card transfer under time pressure."
        ),
        guidance=(
            "Pause before transferring money under urgency. Independently verify the request "
            "through a separate trusted channel."
        ),
    ),
)


def detect_financial_fraud(
    redacted_messages: list[tuple[int, str, str]],
) -> list[HeuristicHit]:
    """Run Module 1 financial fraud detectors."""
    return run_rules(FINANCIAL_RULES, redacted_messages)
