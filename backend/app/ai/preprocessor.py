"""Stage 0: Text normalization, obfuscation cleanup, and English/Hinglish tagging."""

import re
import unicodedata
from dataclasses import dataclass

# Common obfuscations used by scammers to evade keyword filters (e.g., 0TP, U.P.I, P-I-N)
_ZERO_WIDTH_RE = re.compile(r"[\u200b-\u200f\u202a-\u202e\ufeff]")
_SPACED_ACRONYM_RE = re.compile(r"\b([a-zA-Z0])\s*[.\-_*]\s*([a-zA-Z])\s*[.\-_*]\s*([a-zA-Z])\b")
_MULTI_SPACE_RE = re.compile(r"\s+")

# Common Hinglish / transliterated Hindi markers seen in Indian financial & digital-arrest scams
_HINGLISH_MARKERS: frozenset[str] = frozenset(
    {
        "karo",
        "kijiye",
        "bhejo",
        "bhej",
        "jayega",
        "ho",
        "aapka",
        "aapke",
        "turant",
        "abhi",
        "paisa",
        "paise",
        "rupaye",
        "khata",
        "band",
        "warna",
        "varnah",
        "dhamki",
        "police",
        "giraftar",
        "jaldi",
        "bhai",
        "madam",
        "sirji",
        "kisi",
        "mat",
        "batana",
        "bharosa",
        "pyaar",
        "humare",
        "hamare",
        "beech",
    }
)


@dataclass(frozen=True)
class PreprocessedText:
    """Normalized text representation for downstream deterministic and ML stages."""

    original: str
    normalized: str
    language_hint: str


def _deobfuscate_tokens(text: str) -> str:
    # Collapse patterns like "O.T.P", "0.T.P", "U-P-I", "P.I.N"
    collapsed = _SPACED_ACRONYM_RE.sub(lambda m: f"{m.group(1)}{m.group(2)}{m.group(3)}", text)
    # Normalize common leetspeak for OTP / PIN / UPI
    collapsed = re.sub(r"\b0tp\b", "otp", collapsed, flags=re.IGNORECASE)
    collapsed = re.sub(r"\bp1n\b", "pin", collapsed, flags=re.IGNORECASE)
    collapsed = re.sub(r"\bup1\b", "upi", collapsed, flags=re.IGNORECASE)
    return collapsed


def detect_language_hint(text: str) -> str:
    """Tag text as 'hi' (Devanagari), 'kn' (Kannada), 'hinglish', 'en', or 'unknown'."""
    if not text.strip():
        return "unknown"
    if any("\u0900" <= ch <= "\u097f" for ch in text):
        return "hi"
    if any("\u0c80" <= ch <= "\u0cff" for ch in text):
        return "kn"
    tokens = set(re.findall(r"[a-zA-Z]+", text.lower()))
    if len(tokens & _HINGLISH_MARKERS) >= 2:
        return "hinglish"
    if tokens:
        return "en"
    return "unknown"


def preprocess_text(text: str) -> PreprocessedText:
    """Apply Unicode NFKC normalization, strip zero-width chars, and tag language."""
    nfkc = unicodedata.normalize("NFKC", text)
    cleaned = _ZERO_WIDTH_RE.sub("", nfkc)
    deobfuscated = _deobfuscate_tokens(cleaned)
    normalized = _MULTI_SPACE_RE.sub(" ", deobfuscated).strip()
    return PreprocessedText(
        original=text,
        normalized=normalized,
        language_hint=detect_language_hint(normalized),
    )


def wrap_untrusted_transcript(redacted_lines: list[str]) -> str:
    """Wrap redacted conversation lines in explicit delimiters to mitigate prompt injection."""
    escaped = [
        line.replace("</untrusted_transcript>", "[/untrusted_transcript]")
        for line in redacted_lines
    ]
    body = "\n".join(escaped)
    return f"<untrusted_transcript>\n{body}\n</untrusted_transcript>"
