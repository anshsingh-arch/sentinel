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
            r"(?:share|send|tell|give|bataye|bhejo|enter).{0,35}"
            r"\b(?:otp|cvv|atm\s*pin|mpin|card\s*pin)\b"
            r"|\b(?:otp|cvv|mpin)\b.{0,35}(?:share|send|verify|update\s*kyc|unblock|freeze)",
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
            r"\b(?:anydesk|teamviewer|quicksupport|rustdesk|screen\s*share)\b",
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
            r"(?:scan\s*(?:this|the)?\s*qr|approve\s*(?:the)?\s*(?:upi|collect)\s*request"
            r"|enter\s*(?:your)?\s*upi\s*pin)"
            r".{0,45}(?:receive|refund|cashback|credit|prize|mil\s*jayega|paise\s*aayenge)"
            r"|(?:receive|refund|cashback|credit).{0,45}"
            r"(?:enter\s*(?:your)?\s*upi\s*pin|scan\s*qr)",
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
            r".{0,40}(?:earn|rs\.?|inr|daily)",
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
            r"|double\s*your\s*money|pay\s*(?:tax|clearance\s*fee)\s*to\s*withdraw)",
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
            r"|gift\s*card|crypto|usdt|\[UPI_ID_\d+\])",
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
