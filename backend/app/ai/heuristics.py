"""Stage 1: Deterministic high-signal heuristics across all four SENTINEL threat domains."""

import re
from dataclasses import dataclass

from app.schemas.common import ThreatDomain


@dataclass(frozen=True)
class HeuristicRule:
    """A single compiled pattern rule tied to a threat domain and tactic code."""

    domain: ThreatDomain
    tactic_code: str
    weight: float
    pattern: re.Pattern[str]
    critical_override_floor: int = 0
    guidance: str = ""


@dataclass(frozen=True)
class HeuristicHit:
    """Matched heuristic signal on a specific redacted message."""

    domain: ThreatDomain
    tactic_code: str
    weight: float
    evidence_quote: str
    critical_override_floor: int
    guidance: str
    sequence_no: int


_RULES: tuple[HeuristicRule, ...] = (
    # ------------------------------------------------------------------
    # 1. FINANCIAL SCAM DETECTION
    # ------------------------------------------------------------------
    HeuristicRule(
        domain="financial_scam",
        tactic_code="BANK_IMPERSONATION_OTP",
        weight=0.92,
        critical_override_floor=82,
        pattern=re.compile(
            r"(?:share|send|tell|give|bataye|bhejo|enter).{0,35}\b(?:otp|cvv|atm\s*pin|mpin|card\s*pin)\b"
            r"|\b(?:otp|cvv|mpin)\b.{0,35}(?:share|send|verify|update\s*kyc|unblock|freeze)",
            re.IGNORECASE,
        ),
        guidance=(
            "Never share an OTP, CVV, or PIN. Verify account status only through your bank's "
            "official app or helpline."
        ),
    ),
    HeuristicRule(
        domain="financial_scam",
        tactic_code="REMOTE_ACCESS_APP_TRAP",
        weight=0.90,
        critical_override_floor=80,
        pattern=re.compile(
            r"\b(?:anydesk|teamviewer|quicksupport|rustdesk|screen\s*share)\b",
            re.IGNORECASE,
        ),
        guidance=(
            "Do not install remote screen-sharing apps (AnyDesk/TeamViewer) for anyone claiming "
            "to be bank or tech support."
        ),
    ),
    HeuristicRule(
        domain="financial_scam",
        tactic_code="UPI_COLLECT_QR_FRAUD",
        weight=0.90,
        critical_override_floor=80,
        pattern=re.compile(
            r"(?:scan\s*(?:this|the)?\s*qr|approve\s*(?:the)?\s*(?:upi|collect)\s*request|enter\s*(?:your)?\s*upi\s*pin)"
            r".{0,45}(?:receive|refund|cashback|credit|prize|mil\s*jayega|paise\s*aayenge)"
            r"|(?:receive|refund|cashback|credit).{0,45}(?:enter\s*(?:your)?\s*upi\s*pin|scan\s*qr)",
            re.IGNORECASE,
        ),
        guidance=(
            "You never enter a UPI PIN or scan a QR code to receive money. Decline the UPI "
            "collect request immediately."
        ),
    ),
    HeuristicRule(
        domain="financial_scam",
        tactic_code="FAKE_JOB_PREPAID_TASK",
        weight=0.72,
        critical_override_floor=0,
        pattern=re.compile(
            r"(?:registration\s*fee|security\s*deposit|prepaid\s*task|vip\s*task|unlock\s*(?:your)?\s*(?:salary|earnings|withdrawal))"
            r"|(?:like\s*(?:youtube|instagram)\s*videos|rate\s*hotels).{0,40}(?:earn|rs\.?|inr|daily)",
            re.IGNORECASE,
        ),
        guidance=(
            "Legitimate employers never ask for registration fees, security deposits, or prepaid "
            "tasks to release earnings."
        ),
    ),
    HeuristicRule(
        domain="financial_scam",
        tactic_code="INVESTMENT_GUARANTEED_RETURN",
        weight=0.74,
        critical_override_floor=0,
        pattern=re.compile(
            r"(?:guaranteed\s*(?:daily|weekly|monthly)?\s*(?:returns?|profit)|100%\s*risk[\s-]*free\s*(?:profit|returns?)"
            r"|double\s*your\s*money|pay\s*(?:tax|clearance\s*fee)\s*to\s*withdraw)",
            re.IGNORECASE,
        ),
        guidance=(
            "No legitimate investment guarantees risk-free high returns. Do not pay upfront fees "
            "or taxes to withdraw funds."
        ),
    ),
    # ------------------------------------------------------------------
    # 2. HONEY-TRAP DETECTION
    # ------------------------------------------------------------------
    HeuristicRule(
        domain="honey_trap",
        tactic_code="ACCELERATED_INTIMACY_GROOMING",
        weight=0.58,
        critical_override_floor=0,
        pattern=re.compile(
            r"(?:destiny\s*brought\s*us|you\s*are\s*my\s*soulmate|never\s*felt\s*this\s*way\s*so\s*fast"
            r"|send\s*me\s*(?:a\s*)?(?:private|intimate|nude|hot)\s*(?:pic|photo|video))",
            re.IGNORECASE,
        ),
        guidance=(
            "Slow down emotional and personal sharing with unverified online contacts and avoid "
            "sending private photos or videos."
        ),
    ),
    HeuristicRule(
        domain="honey_trap",
        tactic_code="ISOLATION_PLATFORM_HOPPING",
        weight=0.52,
        critical_override_floor=0,
        pattern=re.compile(
            r"(?:don'?t\s*tell\s*(?:anyone|your\s*(?:family|friends|wife|husband))"
            r"|keep\s*(?:us|this)\s*(?:a\s*)?secret|move\s*to\s*(?:telegram|whatsapp|private\s*video\s*call)\s*right\s*now)",
            re.IGNORECASE,
        ),
        guidance=(
            "Be cautious when a new contact insists on secrecy or quickly pushes you onto private "
            "video/chat apps."
        ),
    ),
    HeuristicRule(
        domain="honey_trap",
        tactic_code="ROMANCE_EMERGENCY_MONEY",
        weight=0.76,
        critical_override_floor=0,
        pattern=re.compile(
            r"(?:stuck\s*at\s*(?:customs|airport)|urgent\s*hospital\s*bill|flight\s*ticket\s*money)"
            r".{0,45}(?:send|transfer|upi|crypto|gift\s*card|wire)",
            re.IGNORECASE,
        ),
        guidance=(
            "Never send money, UPI transfers, crypto, or gift cards to someone you have only "
            "met online."
        ),
    ),
    # ------------------------------------------------------------------
    # 3. SEXTORTION DETECTION
    # ------------------------------------------------------------------
    HeuristicRule(
        domain="sextortion",
        tactic_code="INTIMATE_MEDIA_BLACKMAIL",
        weight=0.96,
        critical_override_floor=88,
        pattern=re.compile(
            r"(?:leak|post|upload|send|share|viral).{0,45}(?:nude|naked|intimate|private\s*(?:video|photo|recording|chat)|explicit)"
            r"|(?:recorded\s*(?:our|your)\s*(?:video\s*call|screen)|have\s*your\s*(?:private|nude)\s*(?:video|photos?))"
            r".{0,55}(?:pay|send|transfer|money|rs\.?|usd|rupees|family|friends|contacts|boss|viral)",
            re.IGNORECASE,
        ),
        guidance=(
            "Do NOT pay—paying rarely stops extortion. Preserve screenshots of threats and "
            "payment accounts, lock down social privacy, block the sender, and report to "
            "cybercrime authorities."
        ),
    ),
    HeuristicRule(
        domain="sextortion",
        tactic_code="COERCIVE_EXTORTION_DEMAND",
        weight=0.88,
        critical_override_floor=82,
        pattern=re.compile(
            r"(?:pay\s*(?:me|now|within)|send\s*(?:rs\.?|inr|\$|money)).{0,45}"
            r"(?:or\s*i\s*(?:will|'ll)\s*(?:expose|ruin|send\s*to\s*your\s*(?:family|contacts|office|friends)|post\s*online))",
            re.IGNORECASE,
        ),
        guidance=(
            "Do not comply with extortion demands. Save all evidence (usernames, chat logs, "
            "payment handles) and report immediately."
        ),
    ),
    # ------------------------------------------------------------------
    # 4. PSYCHOLOGICAL MANIPULATION DETECTION
    # ------------------------------------------------------------------
    HeuristicRule(
        domain="psychological_manipulation",
        tactic_code="ARTIFICIAL_URGENCY_FEAR",
        weight=0.62,
        critical_override_floor=0,
        pattern=re.compile(
            r"(?:account\s*(?:will\s*be|has\s*been)\s*(?:blocked|frozen|suspended)|account\s*block\s*ho\s*jayega"
            r"|within\s*(?:5|10|15|30)\s*minutes|act\s*immediately\s*or|last\s*(?:warning|chance)\s*today|turant\s*(?:karo|bhejo))",
            re.IGNORECASE,
        ),
        guidance=(
            "Pause when someone creates intense time pressure. Legitimate organizations allow "
            "time to verify claims independently."
        ),
    ),
    HeuristicRule(
        domain="psychological_manipulation",
        tactic_code="AUTHORITY_DIGITAL_ARREST",
        weight=0.86,
        critical_override_floor=78,
        pattern=re.compile(
            r"(?:digital\s*arrest|arrest\s*warrant\s*issued|cyber\s*(?:cell|police)\s*case|customs\s*seized\s*your\s*parcel"
            r"|stay\s*on\s*(?:video\s*call|skype|whatsapp)\s*(?:until|or\s*police)|cbi\s*officer|enforcement\s*directorate)",
            re.IGNORECASE,
        ),
        guidance=(
            "Police and courts never conduct 'digital arrests' or demand money transfers over "
            "chat or video calls. Disconnect immediately."
        ),
    ),
    HeuristicRule(
        domain="psychological_manipulation",
        tactic_code="SCARCITY_EXCLUSIVITY_PRESSURE",
        weight=0.48,
        critical_override_floor=0,
        pattern=re.compile(
            r"(?:only\s*(?:1|2|3)\s*spots?\s*left|exclusive\s*offer\s*expires\s*in|don'?t\s*miss\s*this\s*once[\s-]*in[\s-]*a[\s-]*lifetime)",
            re.IGNORECASE,
        ),
        guidance=(
            "Artificial scarcity is a common pressure tactic—take time to verify any financial "
            "or personal offer."
        ),
    ),
)


def _extract_quote(text: str, start: int, end: int, radius: int = 30) -> str:
    left = max(0, start - radius)
    right = min(len(text), end + radius)
    snippet = text[left:right].strip()
    if left > 0:
        snippet = f"...{snippet}"
    if right < len(text):
        snippet = f"{snippet}..."
    return snippet


def evaluate_heuristics(
    redacted_messages: list[tuple[int, str, str]],
) -> list[HeuristicHit]:
    """Run all deterministic rules against (sequence_no, sender_role, redacted_text) items.

    Focuses primarily on counterparty/unknown messages to reduce false positives when
    the user themselves quotes or asks about a scam term, while still checking unknown roles.
    """
    hits: list[HeuristicHit] = []
    for seq_no, sender_role, text in redacted_messages:
        # Skip user's own messages unless sender_role is unknown/counterparty
        if sender_role == "user":
            continue
        for rule in _RULES:
            match = rule.pattern.search(text)
            if match:
                hits.append(
                    HeuristicHit(
                        domain=rule.domain,
                        tactic_code=rule.tactic_code,
                        weight=rule.weight,
                        evidence_quote=_extract_quote(text, match.start(), match.end()),
                        critical_override_floor=rule.critical_override_floor,
                        guidance=rule.guidance,
                        sequence_no=seq_no,
                    )
                )
    return hits
