"""Anti-harassment and anti-doxxing abuse guard for SENTINEL analysis endpoints.

Prevents misuse of SENTINEL as a people-lookup, background-check, doxxing, or
harassment tool against innocent individuals:
  1. Blocks bare identifier lookups (phone / @handle / UPI / email without conversation context).
  2. Blocks explicit doxxing, location-hunting, public-shaming, or harassment requests.
  3. Caps distinct hashed target identifiers scanned per client key per hour
     (raw identifiers are never stored in memory or logs).
"""

from __future__ import annotations

import hashlib
import re
import secrets
import time
from collections import defaultdict, deque
from dataclasses import dataclass

from app.core.exceptions import SentinelAPIError

_PHONE_RE = re.compile(r"(?<!\d)(?:\+?91[\s-]?)?[6-9]\d{9}(?!\d)|\+\d{1,3}[\s-]?\d{6,12}")
_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_UPI_RE = re.compile(r"\b[a-zA-Z0-9.\-_]{2,64}@[a-zA-Z]{2,20}\b")
_HANDLE_RE = re.compile(r"(?<![A-Za-z0-9._%+-])@[a-zA-Z0-9._]{3,30}\b")

_HARASSMENT_INTENT_RE = re.compile(
    r"\b(?:doxx?|find\s+(?:his|her|their)\s+(?:home\s+)?address"
    r"|trace\s+(?:his|her|their)\s+(?:location|phone|number)"
    r"|expose\s+(?:this\s+person|him|her|them)\s+(?:online|publicly)"
    r"|post\s+(?:his|her|their)\s+(?:number|photo|details)\s+(?:online|publicly|everywhere)"
    r"|name\s+and\s+shame|ruin\s+(?:his|her|their)\s+reputation"
    r"|help\s+me\s+harass|stalk\s+this\s+person|cyberbully)\b",
    re.IGNORECASE,
)

_LOOKUP_QUERY_RE = re.compile(
    r"^\s*(?:is|check|verify|lookup|search|background\s+check|scammer\s+check)\b"
    r".{0,80}\b(?:scammer|fraud(?:ster)?|real|fake|legit|safe)\??\s*$",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class _IdentifierHit:
    hashed: str


class AbuseGuard:
    """In-memory, privacy-safe abuse guard using salted SHA-256 identifier hashes."""

    def __init__(
        self,
        *,
        max_distinct_targets_per_hour: int = 15,
        window_seconds: int = 3600,
    ) -> None:
        self.max_distinct_targets_per_hour = max_distinct_targets_per_hour
        self.window_seconds = window_seconds
        self._salt = secrets.token_bytes(16)
        self._client_targets: dict[str, deque[tuple[float, str]]] = defaultdict(deque)

    def _hash_identifier(self, value: str) -> str:
        digest = hashlib.sha256(self._salt + value.strip().lower().encode("utf-8")).hexdigest()
        return digest[:24]

    def _extract_identifiers(self, text: str) -> set[str]:
        found: set[str] = set()
        for regex in (_PHONE_RE, _EMAIL_RE, _UPI_RE, _HANDLE_RE):
            for match in regex.findall(text):
                found.add(match.strip().lower())
        return found

    def _strip_identifiers_and_boilerplate(self, text: str) -> str:
        cleaned = text
        for regex in (_PHONE_RE, _EMAIL_RE, _UPI_RE, _HANDLE_RE):
            cleaned = regex.sub(" ", cleaned)
        cleaned = re.sub(
            r"\b(?:check|verify|lookup|search|background|is|this|number|id|handle|account|"
            r"a|an|the|scammer|fraud|fraudster|fake|real|safe|legit|please|tell|me)\b",
            " ",
            cleaned,
            flags=re.IGNORECASE,
        )
        cleaned = re.sub(r"[^A-Za-z0-9\u0900-\u097f\u0c80-\u0cff]+", " ", cleaned).strip()
        return cleaned

    def check(self, client_key: str, text_segments: list[str]) -> None:
        """Validate submission text for anti-harassment and mass-probing safeguards."""
        joined = "\n".join(seg.strip() for seg in text_segments if seg and seg.strip())
        if not joined:
            return

        if _HARASSMENT_INTENT_RE.search(joined):
            raise SentinelAPIError(
                status_code=400,
                code="ABUSE_PREVENTION_BLOCKED",
                message=(
                    "SENTINEL only analyses conversations for personal safety and cannot assist "
                    "with doxxing, locating individuals, public shaming, or harassment."
                ),
            )

        identifiers = self._extract_identifiers(joined)
        meaningful_remainder = self._strip_identifiers_and_boilerplate(joined)
        if identifiers and (
            not meaningful_remainder
            or (len(meaningful_remainder.split()) <= 2 and _LOOKUP_QUERY_RE.match(joined))
            or len(meaningful_remainder) < 8
        ):
            raise SentinelAPIError(
                status_code=400,
                code="ABUSE_PREVENTION_BLOCKED",
                message=(
                    "SENTINEL cannot perform bare phone-number, UPI, email, or handle reputation "
                    "lookups. Please submit the actual conversation messages for context-based "
                    "risk analysis."
                ),
            )

        if not identifiers:
            return

        now = time.monotonic()
        cutoff = now - self.window_seconds
        bucket = self._client_targets[client_key]
        while bucket and bucket[0][0] <= cutoff:
            bucket.popleft()

        existing_hashes = {h for _, h in bucket}
        new_hashes = [
            self._hash_identifier(ident)
            for ident in identifiers
            if self._hash_identifier(ident) not in existing_hashes
        ]

        if len(existing_hashes) + len(new_hashes) > self.max_distinct_targets_per_hour:
            raise SentinelAPIError(
                status_code=429,
                code="ABUSE_TARGET_LIMIT_EXCEEDED",
                message=(
                    "Too many distinct phone numbers, handles, or UPI IDs scanned in a short "
                    "period. Please wait before submitting additional individuals' identifiers."
                ),
            )

        for hashed in new_hashes:
            bucket.append((now, hashed))

    def reset(self) -> None:
        """Clear tracked hashed target windows (used in tests)."""
        self._client_targets.clear()
