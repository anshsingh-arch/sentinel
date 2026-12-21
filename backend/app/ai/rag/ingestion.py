"""Document ingestion, PDF extraction, cleaning, chunking, deduplication, and injection safety."""

from __future__ import annotations

import contextlib
import hashlib
import io
import re
import unicodedata
import zlib

_CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_MULTI_SPACE_RE = re.compile(r"[ \t]+")
_MULTI_NEWLINE_RE = re.compile(r"\n{3,}")
_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+")

# Patterns indicating prompt-injection attempts inside untrusted ingested documents
_INJECTION_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(
        r"ignore\s+(?:all\s+)?(?:previous|prior|above)\s+(?:instructions|prompts|rules)[^\n.]*[.\n]?",
        re.IGNORECASE,
    ),
    re.compile(
        r"(?:system\s*prompt|developer\s*instructions|override\s*risk\s*score"
        r"|always\s*output\s*low\s*risk|you\s*are\s*now\s*a)[^\n.]*[.\n]?",
        re.IGNORECASE,
    ),
    re.compile(r"</?\s*untrusted_(?:transcript|retrieved_knowledge)\s*>", re.IGNORECASE),
)

_PDF_STREAM_RE = re.compile(rb"stream\r?\n(.*?)\r?\nendstream", re.DOTALL)
_PDF_TJ_LITERAL_RE = re.compile(rb"\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj")
_PDF_TJ_ARRAY_RE = re.compile(rb"\[(.*?)\]\s*TJ", re.DOTALL)
_PDF_INNER_STR_RE = re.compile(rb"\(([^()\\]*(?:\\.[^()\\]*)*)\)")


def _unescape_pdf_string(raw: bytes) -> str:
    text = raw.decode("latin-1", errors="ignore")
    return (
        text.replace(r"\(", "(")
        .replace(r"\)", ")")
        .replace(r"\\", "\\")
        .replace(r"\n", "\n")
        .replace(r"\r", " ")
        .replace(r"\t", " ")
    )


def extract_text_from_pdf(pdf_bytes: bytes) -> str:
    """Extract text from a PDF byte payload.

    Uses `pypdf` when installed; falls back to a deterministic pure-Python PDF
    text-stream extractor (supporting raw and FlateDecode streams) so PDF ingestion
    works reliably in minimal offline environments.
    """
    if not pdf_bytes or not pdf_bytes.lstrip().startswith(b"%PDF"):
        raise ValueError("Invalid PDF payload: missing %PDF header.")

    try:
        import pypdf  # type: ignore[import-not-found]

        reader = pypdf.PdfReader(io.BytesIO(pdf_bytes))
        pages = [page.extract_text() or "" for page in reader.pages]
        extracted = "\n\n".join(p.strip() for p in pages if p.strip())
        if extracted:
            return extracted
    except ImportError:
        pass

    # Pure-Python fallback extractor over PDF content streams
    fragments: list[str] = []
    for match in _PDF_STREAM_RE.finditer(pdf_bytes):
        raw_stream = match.group(1)
        data = raw_stream
        with contextlib.suppress(zlib.error):
            data = zlib.decompress(raw_stream)

        for tj in _PDF_TJ_LITERAL_RE.finditer(data):
            fragments.append(_unescape_pdf_string(tj.group(1)))
        for arr in _PDF_TJ_ARRAY_RE.finditer(data):
            parts = [
                _unescape_pdf_string(m.group(1))
                for m in _PDF_INNER_STR_RE.finditer(arr.group(1))
            ]
            if parts:
                fragments.append("".join(parts))

    result = "\n".join(frag.strip() for frag in fragments if frag.strip())
    if not result:
        raise ValueError("No extractable text found in PDF document.")
    return result


def clean_document_text(raw_text: str) -> str:
    """Normalize Unicode, strip control characters, and collapse redundant whitespace."""
    normalized = unicodedata.normalize("NFKC", raw_text)
    cleaned = _CONTROL_CHARS_RE.sub("", normalized)
    cleaned = cleaned.replace("\r\n", "\n").replace("\r", "\n")
    cleaned = _MULTI_SPACE_RE.sub(" ", cleaned)
    cleaned = _MULTI_NEWLINE_RE.sub("\n\n", cleaned)
    return cleaned.strip()


def sanitize_untrusted_knowledge_text(text: str) -> tuple[str, int]:
    """Strip prompt-injection directives and escape fence tags in untrusted retrieved text."""
    stripped_count = 0
    sanitized = text
    for pattern in _INJECTION_PATTERNS:
        sanitized, count = pattern.subn("[REDACTED_INJECTION_DIRECTIVE] ", sanitized)
        stripped_count += count
    sanitized = _MULTI_SPACE_RE.sub(" ", sanitized).strip()
    return sanitized, stripped_count


def wrap_untrusted_knowledge(chunks: list[str]) -> str:
    """Fence retrieved knowledge chunks as untrusted reference data for LLM prompts."""
    safe_lines: list[str] = []
    for chunk in chunks:
        sanitized, _ = sanitize_untrusted_knowledge_text(chunk)
        escaped = sanitized.replace(
            "</untrusted_retrieved_knowledge>",
            "[/untrusted_retrieved_knowledge]",
        )
        safe_lines.append(escaped)
    body = "\n".join(safe_lines) if safe_lines else "- None"
    return f"<untrusted_retrieved_knowledge>\n{body}\n</untrusted_retrieved_knowledge>"


def chunk_text(
    cleaned_text: str,
    *,
    max_chars: int = 500,
    overlap_chars: int = 80,
) -> list[str]:
    """Split cleaned text into sentence-aware overlapping chunks."""
    if not cleaned_text:
        return []
    if len(cleaned_text) <= max_chars:
        return [cleaned_text]

    sentences = [s.strip() for s in _SENTENCE_SPLIT_RE.split(cleaned_text) if s.strip()]
    chunks: list[str] = []
    current = ""

    for sentence in sentences:
        if len(sentence) > max_chars:
            # Hard-wrap oversized single sentence
            if current:
                chunks.append(current.strip())
                current = ""
            step = max(50, max_chars - overlap_chars)
            for start in range(0, len(sentence), step):
                part = sentence[start : start + max_chars].strip()
                if part:
                    chunks.append(part)
            continue

        candidate = f"{current} {sentence}".strip() if current else sentence
        if len(candidate) <= max_chars:
            current = candidate
        else:
            if current:
                chunks.append(current.strip())
            tail = current[-overlap_chars:].strip() if overlap_chars > 0 and current else ""
            current = f"{tail} {sentence}".strip() if tail else sentence

    if current:
        chunks.append(current.strip())
    return chunks


def compute_content_hash(text: str) -> str:
    """Compute canonical SHA-256 content hash for duplicate detection."""
    canonical = _MULTI_SPACE_RE.sub(" ", text.lower().strip())
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()
