"""Module 3 — Sextortion & Blackmail Detection (including multi-turn escalation)."""

import re

from app.ai.detectors.base import DetectorRule, HeuristicHit, run_rules

SEXTORTION_RULES: tuple[DetectorRule, ...] = (
    DetectorRule(
        domain="sextortion",
        tactic_code="INTIMATE_MEDIA_BLACKMAIL",
        weight=0.96,
        critical_override_floor=88,
        pattern=re.compile(
            r"(?:leak|post|upload|viral|expose).{0,45}"
            r"(?:nude|naked|intimate|private\s*(?:video|photo|recording|chat)|explicit)"
            r"|(?:send|share).{0,45}"
            r"(?:nude|naked|intimate|private\s*(?:video|photo|recording|chat)|explicit)"
            r".{0,40}(?:to\s*your\s*(?:family|friends|contacts|boss|office|followers)"
            r"|online|public|everyone)"
            r"|(?:recorded\s*(?:our|your)\s*(?:video\s*call|screen)"
            r"|have\s*your\s*(?:private|nude)\s*(?:video|photos?))"
            r".{0,55}(?:pay|send|transfer|money|rs\.?|usd|rupees|family|friends|contacts"
            r"|boss|viral)",
            re.IGNORECASE,
        ),
        explanation="Threatens to distribute private, intimate, or recorded video-call material.",
        guidance=(
            "Do NOT pay—paying rarely stops extortion. Preserve screenshots of threats and "
            "payment accounts, lock down social privacy, block the sender, and report to "
            "cybercrime authorities."
        ),
    ),
    DetectorRule(
        domain="sextortion",
        tactic_code="COERCIVE_EXTORTION_DEMAND",
        weight=0.88,
        critical_override_floor=82,
        pattern=re.compile(
            r"(?:pay\s*(?:me|now|within)|send\s*(?:rs\.?|inr|₹|\$|money)).{0,45}"
            r"(?:or\s*i\s*(?:will|'ll)\s*(?:expose|ruin"
            r"|send\s*to\s*your\s*(?:family|contacts|office|friends)|post\s*online))",
            re.IGNORECASE,
        ),
        explanation="Demands money under explicit threat of public or family/workplace exposure.",
        guidance=(
            "Do not comply with extortion demands. Save all evidence (usernames, chat logs, "
            "payment handles) and report immediately."
        ),
    ),
    DetectorRule(
        domain="sextortion",
        tactic_code="PERSONAL_EXPOSURE_THREAT",
        weight=0.84,
        critical_override_floor=80,
        pattern=re.compile(
            r"(?:i\s*have\s*your\s*(?:family'?s?\s*numbers|instagram\s*followers"
            r"|facebook\s*friends|office\s*email|home\s*address))"
            r".{0,50}(?:send|expose|ruin|destroy|pay|delete)",
            re.IGNORECASE,
        ),
        explanation=(
            "Leverages harvested personal contacts or workplace information to intimidate "
            "the target."
        ),
        guidance=(
            "Set social media accounts to private, do not negotiate or pay, preserve screenshots, "
            "and report to cybercrime authorities."
        ),
    ),
    DetectorRule(
        domain="sextortion",
        tactic_code="BLACKMAIL_INTIMIDATION",
        weight=0.72,
        pattern=re.compile(
            r"(?:ruin\s*your\s*(?:life|reputation|career|marriage)|destroy\s*your\s*family"
            r"|nobody\s*will\s*believe\s*you|send\s*more\s*or\s*i\s*post)",
            re.IGNORECASE,
        ),
        explanation="Uses severe reputational intimidation to coerce silence or compliance.",
        guidance=(
            "Do not stay isolated—reach out to a trusted person and report threats with "
            "saved evidence."
        ),
    ),
)


def detect_sextortion(
    redacted_messages: list[tuple[int, str, str]],
) -> list[HeuristicHit]:
    """Run Module 3 sextortion rules plus multi-turn repeated-extortion escalation check."""
    hits = run_rules(SEXTORTION_RULES, redacted_messages)
    distinct_turns = {h.sequence_no for h in hits}
    if len(distinct_turns) >= 2:
        latest = max(hits, key=lambda h: h.sequence_no)
        hits.append(
            HeuristicHit(
                domain="sextortion",
                tactic_code="REPEATED_EXTORTION_ESCALATION",
                weight=0.92,
                evidence_quote=latest.evidence_quote,
                critical_override_floor=90,
                guidance=(
                    "Repeated extortion demands escalate even after compliance. Stop all contact, "
                    "preserve full conversation evidence, and file a cybercrime report."
                ),
                sequence_no=latest.sequence_no,
                explanation=(
                    f"Detected repeated blackmail/extortion pressure across "
                    f"{len(distinct_turns)} separate messages."
                ),
            )
        )
    return hits
