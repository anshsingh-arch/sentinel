"""Structured chat-message parser over raw OCR lines.

Strictly preserves message order and extracts speakers/timestamps ONLY when
explicitly present in the OCR text — never invents missing speakers or timestamps.
"""

from __future__ import annotations

import re

from app.schemas.common import SenderRole
from app.schemas.screenshot import ExtractedChatMessage

# Matches common mobile chat timestamp patterns (WhatsApp/Telegram/SMS/Instagram)
_BRACKET_PREFIX_RE = re.compile(
    r"^\[(?P<ts>\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?,?\s*\d{1,2}:\d{2}(?:\s*[APap][Mm])?)\]\s*"
    r"(?:(?P<speaker>[^:\n]{1,40}):\s*)?(?P<body>.+)$"
)
_SPEAKER_PREFIX_RE = re.compile(
    r"^(?P<speaker>[A-Za-z][A-Za-z0-9 ._-]{0,30}):\s+(?P<body>.+)$"
)
_TRAILING_TIME_RE = re.compile(
    r"\s+(?P<ts>\d{1,2}:\d{2}(?:\s*[APap][Mm])?)\s*$"
)
_STANDALONE_TIME_RE = re.compile(r"^\d{1,2}:\d{2}(?:\s*[APap][Mm])?$")

_SELF_SPEAKERS = frozenset({"you", "me", "self", "user"})


def _infer_sender_role(speaker_name: str | None) -> SenderRole:
    if speaker_name is None:
        return "unknown"
    if speaker_name.strip().lower() in _SELF_SPEAKERS:
        return "user"
    return "counterparty"


def parse_ocr_lines_to_messages(
    lines: list[tuple[str, float]],
) -> list[ExtractedChatMessage]:
    """Convert ordered `(text_line, confidence)` tuples into `ExtractedChatMessage` records."""
    messages: list[ExtractedChatMessage] = []
    seq = 0

    for raw_line, conf in lines:
        line = raw_line.strip()
        if not line:
            continue

        # Attach standalone timestamp line to the immediately preceding message if it lacks one
        if _STANDALONE_TIME_RE.match(line):
            if messages and messages[-1].timestamp_raw is None:
                messages[-1] = messages[-1].model_copy(update={"timestamp_raw": line})
            continue

        timestamp_raw: str | None = None
        speaker_name: str | None = None
        body = line

        m_bracket = _BRACKET_PREFIX_RE.match(line)
        if m_bracket:
            timestamp_raw = m_bracket.group("ts").strip()
            raw_sp = m_bracket.group("speaker")
            speaker_name = raw_sp.strip() if raw_sp else None
            body = m_bracket.group("body").strip()
        else:
            m_speaker = _SPEAKER_PREFIX_RE.match(line)
            if m_speaker:
                speaker_name = m_speaker.group("speaker").strip()
                body = m_speaker.group("body").strip()

            m_trail = _TRAILING_TIME_RE.search(body)
            if m_trail:
                timestamp_raw = m_trail.group("ts").strip()
                body = body[: m_trail.start()].strip()

        if not body:
            continue

        seq += 1
        messages.append(
            ExtractedChatMessage(
                sequence_no=seq,
                speaker_name=speaker_name,
                sender_role=_infer_sender_role(speaker_name),
                timestamp_raw=timestamp_raw,
                content=body,
                confidence=round(max(0.0, min(1.0, conf)), 3),
            )
        )

    return messages
