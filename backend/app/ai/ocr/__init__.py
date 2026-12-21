"""Phase 8 Screenshot Validation, OCR Engine, and Chat Parser package."""

from app.ai.ocr.chat_parser import parse_ocr_lines_to_messages
from app.ai.ocr.engine import (
    FallbackOCRProvider,
    OCRProvider,
    OCRRawResult,
    TesseractOCRProvider,
    build_ocr_provider,
)
from app.ai.ocr.validator import (
    ALLOWED_MIME_TYPES,
    MAX_SCREENSHOT_BYTES,
    ValidatedImage,
    validate_screenshot_upload,
)

__all__ = [
    "ALLOWED_MIME_TYPES",
    "FallbackOCRProvider",
    "MAX_SCREENSHOT_BYTES",
    "OCRProvider",
    "OCRRawResult",
    "TesseractOCRProvider",
    "ValidatedImage",
    "build_ocr_provider",
    "parse_ocr_lines_to_messages",
    "validate_screenshot_upload",
]
