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
            r"|meant\s*to\s*be\s*together\s*forever|fell\s*in\s*love\s*with\s*you\s*so\s*quickly)",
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
            r"|if\s*you\s*(?:really\s*)?(?:love|trust)\s*me)",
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
            r"|move\s*to\s*(?:telegram|whatsapp|private\s*video\s*call)\s*right\s*now)",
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
            r"|promise\s*you\s*won'?t\s*mention\s*this\s*to\s*anyone)",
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
            r".{0,55}(?:send|transfer|upi|crypto|gift\s*card|wire|help\s*me\s*with)",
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
            r"|office\s*contacts|bank\s*statement))",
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
