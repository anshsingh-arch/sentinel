"""Stage 0: Deterministic typed PII redaction before persistence or external LLM calls."""

import re
from collections.abc import Callable
from dataclasses import dataclass, field

# Ordered from most specific to most general to avoid partial overlaps
_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_URL_RE = re.compile(r"\bhttps?://[^\s<>\"']+\b", re.IGNORECASE)
_UPI_RE = re.compile(
    r"\b[a-zA-Z0-9.\-_]{2,}@(?:ok(?:axis|hdfcbank|icici|sbi)|ybl|ibl|axl|paytm|upi|apl|sbi|hdfcbank|icici|kotak|barodampay)\b",
    re.IGNORECASE,
)
# Generic UPI handle fallback (word@bankhandle without TLD)
_GENERIC_UPI_RE = re.compile(r"\b[a-zA-Z0-9.\-_]{3,}@[a-zA-Z]{2,15}\b(?!\.[a-zA-Z]{2,})")
_CARD_RE = re.compile(r"\b(?:\d{4}[\s-]?){3}\d{4}\b")
_AADHAAR_RE = re.compile(r"\b\d{4}[\s-]\d{4}[\s-]\d{4}\b")
_PAN_RE = re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b")
_PHONE_RE = re.compile(r"(?<!\d)(?:\+?\d{1,3}[\s-]?)?[6-9]\d{9}(?!\d)")
_INTL_PHONE_RE = re.compile(r"(?<!\d)\+\d{1,3}[\s-]?\d{3,4}[\s-]?\d{3,4}[\s-]?\d{3,4}(?!\d)")
_BANK_ACCT_RE = re.compile(r"\b\d{11,18}\b")

# Contextual person-name patterns (salutations, self-introductions, honorifics, speaker prefixes)
_NAME_STOPWORDS = frozenset(
    {
        "sir",
        "madam",
        "maam",
        "calling",
        "from",
        "urgent",
        "speaking",
        "bank",
        "sbi",
        "hdfc",
        "icici",
        "axis",
        "rbi",
        "police",
        "cbi",
        "customs",
        "kyc",
        "officer",
        "manager",
        "team",
        "support",
        "admin",
        "hr",
        "there",
        "everyone",
        "friend",
        "family",
        "mom",
        "dad",
        "brother",
        "sister",
        "please",
        "not",
        "very",
        "so",
        "really",
        "here",
        "sorry",
        "fine",
        "good",
        "ready",
        "outside",
        "free",
        "just",
        "you",
        "me",
        "self",
        "user",
        "sender",
        "caller",
        "counterparty",
        "unknown",
        "dear",
        "hello",
        "hey",
        "hi",
        "your",
        "account",
        "desk",
        "cyber",
        "cell",
        "army",
        "doctor",
    }
)

_CONTEXT_NAME_RE = re.compile(
    r"\b((?i:my name is|i am|i'm|this is|call me|dear|hi|hello|hey|mr\.?|mrs\.?|ms\.?|dr\.?)\s+)"
    r"([A-Z][a-z]{1,20}(?:\s+[A-Z][a-z]{1,20})?)\b"
)
_SPEAKER_NAME_RE = re.compile(
    r"(?m)^([A-Z][a-z]{1,20}(?:\s+[A-Z][a-z]{1,20})?)(:\s+)"
)


def _is_likely_person_name(candidate: str) -> bool:
    tokens = [tok.lower().strip(".,") for tok in candidate.split()]
    if not tokens:
        return False
    return all(tok not in _NAME_STOPWORDS and len(tok) >= 2 for tok in tokens)


@dataclass(frozen=True)
class RedactionResult:
    """Redacted text plus typed placeholder counts (never logs raw values)."""

    redacted_text: str
    entity_counts: dict[str, int] = field(default_factory=dict)


class PIIRedactor:
    """Replaces sensitive PII entities with deterministic typed placeholders."""

    def redact(self, text: str) -> RedactionResult:
        counts: dict[str, int] = {}
        seen: dict[tuple[str, str], str] = {}

        def _token(label: str, raw: str) -> str:
            key = (label, raw.lower())
            if key not in seen:
                counts[label] = counts.get(label, 0) + 1
                seen[key] = f"[{label}_{counts[label]}]"
            return seen[key]

        def _replace(label: str) -> Callable[[re.Match[str]], str]:
            def _sub(match: re.Match[str]) -> str:
                return _token(label, match.group(0))

            return _sub

        def _replace_context_name(match: re.Match[str]) -> str:
            prefix, candidate = match.group(1), match.group(2)
            if not _is_likely_person_name(candidate):
                return match.group(0)
            return f"{prefix}{_token('NAME', candidate)}"

        def _replace_speaker_name(match: re.Match[str]) -> str:
            candidate, colon = match.group(1), match.group(2)
            if not _is_likely_person_name(candidate):
                return match.group(0)
            return f"{_token('NAME', candidate)}{colon}"

        out = text
        # Order matters: URLs and Emails first, then UPI, Cards/IDs, Phones, Bank Accounts, Names
        out = _URL_RE.sub(_replace("URL"), out)
        out = _EMAIL_RE.sub(_replace("EMAIL"), out)
        out = _UPI_RE.sub(_replace("UPI_ID"), out)
        out = _GENERIC_UPI_RE.sub(_replace("UPI_ID"), out)
        out = _CARD_RE.sub(_replace("CARD"), out)
        out = _AADHAAR_RE.sub(_replace("ID_NUM"), out)
        out = _PAN_RE.sub(_replace("ID_NUM"), out)
        out = _INTL_PHONE_RE.sub(_replace("PHONE"), out)
        out = _PHONE_RE.sub(_replace("PHONE"), out)
        out = _BANK_ACCT_RE.sub(_replace("BANK_ACCT"), out)
        out = _SPEAKER_NAME_RE.sub(_replace_speaker_name, out)
        out = _CONTEXT_NAME_RE.sub(_replace_context_name, out)

        return RedactionResult(redacted_text=out, entity_counts=counts)


_default_redactor = PIIRedactor()


def redact_pii(text: str) -> RedactionResult:
    """Convenience helper using the default PIIRedactor."""
    return _default_redactor.redact(text)
