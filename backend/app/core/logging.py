"""Structured JSON logging with automatic PII scrubbing."""

import json
import logging
import re
from datetime import UTC, datetime
from typing import Any

_BEARER_RE = re.compile(r"Bearer\s+[A-Za-z0-9\-._~+/]+=*", re.IGNORECASE)
_JWT_RE = re.compile(r"\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b")
_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_UPI_RE = re.compile(r"\b[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}\b")
_AADHAAR_RE = re.compile(r"(?<!\d)\d{4}[\s-]?\d{4}[\s-]?\d{4}(?!\d)")
_PAN_RE = re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b")
_CARD_RE = re.compile(r"(?<!\d)(?:\d[\s-]?){13,19}(?!\d)")
_PHONE_RE = re.compile(r"(?<!\d)(?:\+?\d{1,3}[\s-]?)?\d{10}(?!\d)")
_SECRET_PARAM_RE = re.compile(
    r"(?i)\b(?:api_key|token|secret|password|transcript|message|ocr_text)=[^\s&]+"
)


def scrub_pii(text: str) -> str:
    """Remove tokens, JWTs, emails, UPI handles, Aadhaar, PAN, cards, phones, and secret params."""
    cleaned = _BEARER_RE.sub("Bearer [REDACTED]", text)
    cleaned = _JWT_RE.sub("[JWT_REDACTED]", cleaned)
    cleaned = _SECRET_PARAM_RE.sub("[SECRET_PARAM_REDACTED]", cleaned)
    cleaned = _EMAIL_RE.sub("[EMAIL_REDACTED]", cleaned)
    cleaned = _UPI_RE.sub("[UPI_REDACTED]", cleaned)
    cleaned = _PAN_RE.sub("[PAN_REDACTED]", cleaned)
    cleaned = _CARD_RE.sub("[CARD_REDACTED]", cleaned)
    cleaned = _AADHAAR_RE.sub("[AADHAAR_REDACTED]", cleaned)
    cleaned = _PHONE_RE.sub("[PHONE_REDACTED]", cleaned)
    return cleaned


class JsonPIIScrubbingFormatter(logging.Formatter):
    """Emit structured JSON logs while scrubbing sensitive fields and exception tracebacks."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "ts": datetime.now(UTC).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": scrub_pii(record.getMessage()),
        }
        request_id = getattr(record, "request_id", None)
        if request_id:
            payload["request_id"] = str(request_id)
        if record.exc_info:
            payload["exception"] = scrub_pii(self.formatException(record.exc_info))
        return json.dumps(payload, ensure_ascii=True)


def configure_logging(level: str = "INFO") -> None:
    """Configure root logger for structured PII-safe JSON output."""
    handler = logging.StreamHandler()
    handler.setFormatter(JsonPIIScrubbingFormatter())
    root = logging.getLogger()
    root.handlers.clear()
    root.addHandler(handler)
    root.setLevel(getattr(logging, level.upper(), logging.INFO))
