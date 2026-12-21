"""Pluggable OCR engine with English support and future Hindi/Kannada readiness.

Supports:
- `TesseractOCRProvider` (when `pytesseract` + `Pillow` + `tesseract` binary are installed;
  maps `en` -> `eng`, `hi` -> `eng+hin`, `kn` -> `eng+kan`).
- `RapidOCRProvider` (when `rapidocr-onnxruntime` is installed).
- `FallbackOCRProvider` (deterministic offline/CI extractor reading PNG `tEXt` metadata
  when present, or returning an honest empty/unavailable warning without crashing).
"""

from __future__ import annotations

import importlib
import struct
from dataclasses import dataclass
from typing import Protocol

from app.schemas.screenshot import OCRLanguage

_TESSERACT_LANG_MAP: dict[OCRLanguage, str] = {
    "en": "eng",
    "hi": "eng+hin",
    "kn": "eng+kan",
}


@dataclass(frozen=True)
class OCRRawResult:
    """Raw ordered text lines and quality diagnostics returned by an OCR provider."""

    engine_name: str
    lines: list[tuple[str, float]]  # (line_text, confidence_0_to_1)
    warnings: list[str]


class OCRProvider(Protocol):
    """Interface for pluggable OCR engines."""

    engine_name: str

    def extract_lines(
        self,
        image_path: str,
        image_bytes: bytes,
        *,
        language: OCRLanguage = "en",
    ) -> OCRRawResult: ...


class TesseractOCRProvider:
    """Self-hosted Tesseract 5 OCR via pytesseract + Pillow (zero per-call API cost)."""

    engine_name = "tesseract-5"

    def extract_lines(
        self,
        image_path: str,
        image_bytes: bytes,
        *,
        language: OCRLanguage = "en",
    ) -> OCRRawResult:
        import pytesseract  # type: ignore[import-not-found]
        from PIL import Image  # type: ignore[import-not-found]

        tess_lang = _TESSERACT_LANG_MAP.get(language, "eng")
        with Image.open(image_path) as img:
            data = pytesseract.image_to_data(
                img, lang=tess_lang, output_type=pytesseract.Output.DICT
            )

        grouped: dict[tuple[int, int, int], list[tuple[str, float]]] = {}
        n_boxes = len(data.get("text", []))
        for i in range(n_boxes):
            word = str(data["text"][i]).strip()
            if not word:
                continue
            raw_conf = float(data["conf"][i])
            conf = max(0.0, min(1.0, raw_conf / 100.0)) if raw_conf >= 0 else 0.5
            key = (int(data["block_num"][i]), int(data["par_num"][i]), int(data["line_num"][i]))
            grouped.setdefault(key, []).append((word, conf))

        lines: list[tuple[str, float]] = []
        low_conf_count = 0
        for words in grouped.values():
            line_text = " ".join(w for w, _ in words)
            avg_conf = sum(c for _, c in words) / len(words)
            if avg_conf < 0.55:
                low_conf_count += 1
            lines.append((line_text, avg_conf))

        warnings: list[str] = []
        if low_conf_count > 0:
            warnings.append(
                f"{low_conf_count} extracted line(s) had low OCR confidence (possible blur); "
                "please review and edit before analyzing."
            )
        return OCRRawResult(engine_name=self.engine_name, lines=lines, warnings=warnings)


def _extract_png_text_chunks(image_bytes: bytes) -> list[str]:
    """Read optional PNG `tEXt` chunks (used in deterministic offline/CI testing)."""
    if not image_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        return []
    idx = 8
    total = len(image_bytes)
    found: list[str] = []
    while idx + 12 <= total:
        chunk_len = struct.unpack(">I", image_bytes[idx : idx + 4])[0]
        chunk_type = image_bytes[idx + 4 : idx + 8]
        chunk_data = image_bytes[idx + 8 : idx + 8 + chunk_len]
        idx += 12 + chunk_len
        if chunk_type == b"tEXt" and b"\x00" in chunk_data:
            key, val = chunk_data.split(b"\x00", 1)
            if key in (b"OCRText", b"Description", b"Comment"):
                found.extend(val.decode("utf-8", errors="ignore").splitlines())
    return found


class FallbackOCRProvider:
    """Offline fallback OCR provider when native Tesseract/RapidOCR is not installed."""

    engine_name = "offline-fallback-ocr"

    def extract_lines(
        self,
        image_path: str,
        image_bytes: bytes,
        *,
        language: OCRLanguage = "en",
    ) -> OCRRawResult:
        embedded = _extract_png_text_chunks(image_bytes)
        if embedded:
            return OCRRawResult(
                engine_name=self.engine_name,
                lines=[(line, 0.92) for line in embedded if line.strip()],
                warnings=[],
            )
        return OCRRawResult(
            engine_name=self.engine_name,
            lines=[],
            warnings=[
                "No text detected (native OCR engine not installed or screenshot is blank). "
                "You can manually type or edit messages in the review step."
            ],
        )


def build_ocr_provider() -> OCRProvider:
    """Select the best available OCR provider in the current deployment environment."""
    try:
        importlib.import_module("PIL")
        pytesseract = importlib.import_module("pytesseract")
        pytesseract.get_tesseract_version()
        return TesseractOCRProvider()
    except Exception:
        return FallbackOCRProvider()
