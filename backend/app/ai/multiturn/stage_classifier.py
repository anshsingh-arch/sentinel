"""Flexible, causal multi-turn conversation stage classifier.

Supports domain-appropriate stages for Financial Scams, Romance/Honey-Trap, and
Sextortion without enforcing a rigid linear state machine (real conversations can
skip stages, jump directly to extortion/exploitation, or cycle between tactics).
"""

from __future__ import annotations

import re

from app.ai.detectors.base import HeuristicHit
from app.schemas.multiturn import ConversationStage

_SEXTORTION_THREAT_TACTICS = frozenset(
    {
        "INTIMATE_MEDIA_BLACKMAIL",
        "COERCIVE_EXTORTION_DEMAND",
        "REPEATED_EXTORTION_ESCALATION",
    }
)
_SEXTORTION_COERCION_TACTICS = frozenset(
    {
        "PERSONAL_EXPOSURE_THREAT",
        "BLACKMAIL_INTIMIDATION",
    }
)
_CONTENT_ACQUISITION_TACTICS = frozenset({"SENSITIVE_INFO_HARVESTING"})

_FINANCIAL_EXPLOITATION_TACTICS = frozenset(
    {
        "BANK_IMPERSONATION_OTP",
        "REMOTE_ACCESS_APP_TRAP",
        "UPI_COLLECT_QR_FRAUD",
        "FAKE_JOB_PREPAID_TASK",
        "INVESTMENT_GUARANTEED_RETURN",
        "PHISHING_CREDENTIAL_LINK",
        "PAYMENT_PRESSURE_REQUEST",
    }
)
_FINANCIAL_ENGAGEMENT_TACTICS = frozenset(
    {
        "PRESCAM_PHANTOM_RICHES",
        "PRESCAM_PRETEXT_TRUST",
        "PRESCAM_SOCIAL_PROOF",
        "PRESCAM_CONSISTENCY",
        "PRESCAM_AUTHORITY",
        "PRESCAM_FEAR_INTIMIDATION",
        "PRESCAM_URGENCY_SCARCITY",
    }
)

_ROMANCE_TRUST_TACTICS = frozenset(
    {
        "ACCELERATED_INTIMACY_GROOMING",
        "MANIPULATIVE_TRUST_BUILDING",
        "PRESCAM_LIKING",
    }
)
_ROMANCE_ISOLATION_TACTICS = frozenset(
    {
        "ISOLATION_ATTEMPT",
        "SUSPICIOUS_SECRECY_REQUEST",
        "PRESCAM_SOCIAL_NORMS",
    }
)
_ROMANCE_EXPLOITATION_TACTICS = frozenset({"FABRICATED_EMERGENCY_MONEY"})

_INITIAL_CONTACT_PATTERN = re.compile(
    r"\b(?:hi|hello|hey|namaste|good\s*(?:morning|evening|afternoon)|"
    r"calling\s*from|i\s*found\s*your\s*(?:profile|number)|nice\s*to\s*meet)\b",
    re.IGNORECASE,
)


def classify_turn_stage(
    turn_hits: list[HeuristicHit],
    cumulative_hits: list[HeuristicHit],
    *,
    sequence_no: int,
    text: str,
) -> ConversationStage:
    """Classify the current conversation stage using ONLY causal evidence up to this turn."""
    turn_codes = {h.tactic_code for h in turn_hits}
    cum_codes = {h.tactic_code for h in cumulative_hits}

    # 1. Sextortion progression (flexible: direct jump to threat or staged acquisition -> coercion)
    if turn_codes & _SEXTORTION_THREAT_TACTICS:
        return "threat_or_extortion_demand"
    if turn_codes & _SEXTORTION_COERCION_TACTICS:
        return "coercion"
    if turn_codes & _CONTENT_ACQUISITION_TACTICS:
        return "personal_info_or_content_acquisition"

    # 2. Romance / Honey-trap progression
    romance_tactics = (
        _ROMANCE_TRUST_TACTICS | _ROMANCE_ISOLATION_TACTICS | _ROMANCE_EXPLOITATION_TACTICS
    )
    has_romance_context = bool(cum_codes & romance_tactics)
    if turn_codes & _ROMANCE_EXPLOITATION_TACTICS:
        return "exploitation_attempt"
    if has_romance_context and (turn_codes & _FINANCIAL_EXPLOITATION_TACTICS):
        return "exploitation_attempt"
    if turn_codes & _ROMANCE_ISOLATION_TACTICS:
        return "isolation_or_manipulation"
    if turn_codes & _ROMANCE_TRUST_TACTICS:
        return "trust_and_intimacy_development"

    # 3. Financial scam progression
    if turn_codes & _FINANCIAL_EXPLOITATION_TACTICS:
        return "termination_exploitation_attempt"
    if turn_codes & _FINANCIAL_ENGAGEMENT_TACTICS:
        return "engagement"

    # 4. No new tactic on this turn: check whether this is initial contact or benign continuation
    if not cum_codes:
        if sequence_no == 1 and _INITIAL_CONTACT_PATTERN.search(text):
            return "initial_contact"
        return "benign_interaction"

    if sequence_no == 1:
        return "initial_contact"

    # Preserve highest-context active stage when user responds neutrally mid-scam
    if cum_codes & _SEXTORTION_THREAT_TACTICS:
        return "threat_or_extortion_demand"
    if cum_codes & _SEXTORTION_COERCION_TACTICS:
        return "coercion"
    if cum_codes & _CONTENT_ACQUISITION_TACTICS:
        return "personal_info_or_content_acquisition"
    exploitation_tactics = _FINANCIAL_EXPLOITATION_TACTICS | _ROMANCE_EXPLOITATION_TACTICS
    if has_romance_context and (cum_codes & exploitation_tactics):
        return "exploitation_attempt"
    if cum_codes & _ROMANCE_ISOLATION_TACTICS:
        return "isolation_or_manipulation"
    if cum_codes & _ROMANCE_TRUST_TACTICS:
        return "trust_and_intimacy_development"
    if cum_codes & _FINANCIAL_EXPLOITATION_TACTICS:
        return "termination_exploitation_attempt"
    return "engagement"
