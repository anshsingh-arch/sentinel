"""Shared rule and hit dataclasses for SENTINEL modular detectors."""

import re
from dataclasses import dataclass

from app.schemas.common import ThreatDomain


@dataclass(frozen=True)
class DetectorRule:
    """Single interpretable pattern rule belonging to one of the four SENTINEL modules."""

    domain: ThreatDomain
    tactic_code: str
    weight: float
    pattern: re.Pattern[str]
    explanation: str
    guidance: str = ""
    critical_override_floor: int = 0
    requires_corroboration: bool = False
    prescam_tactic: str | None = None


@dataclass(frozen=True)
class HeuristicHit:
    """Matched behavioural signal anchored to a specific redacted message sequence."""

    domain: ThreatDomain
    tactic_code: str
    weight: float
    evidence_quote: str
    critical_override_floor: int
    guidance: str
    sequence_no: int
    explanation: str = ""
    requires_corroboration: bool = False
    prescam_tactic: str | None = None


def extract_quote(text: str, start: int, end: int, radius: int = 32) -> str:
    """Extract a concise redacted snippet around a regex match."""
    left = max(0, start - radius)
    right = min(len(text), end + radius)
    snippet = text[left:right].strip()
    if left > 0:
        snippet = f"...{snippet}"
    if right < len(text):
        snippet = f"{snippet}..."
    return snippet


def run_rules(
    rules: tuple[DetectorRule, ...],
    redacted_messages: list[tuple[int, str, str]],
) -> list[HeuristicHit]:
    """Evaluate compiled rules across counterparty/unknown messages."""
    hits: list[HeuristicHit] = []
    for seq_no, sender_role, text in redacted_messages:
        if sender_role == "user":
            continue
        for rule in rules:
            match = rule.pattern.search(text)
            if match:
                hits.append(
                    HeuristicHit(
                        domain=rule.domain,
                        tactic_code=rule.tactic_code,
                        weight=rule.weight,
                        evidence_quote=extract_quote(text, match.start(), match.end()),
                        critical_override_floor=rule.critical_override_floor,
                        guidance=rule.guidance,
                        sequence_no=seq_no,
                        explanation=rule.explanation,
                        requires_corroboration=rule.requires_corroboration,
                        prescam_tactic=rule.prescam_tactic,
                    )
                )
    return hits
