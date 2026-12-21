"""Phase 8 schemas: Screenshot upload, OCR extraction review, and analysis."""

from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.common import SenderRole
from app.schemas.conversation import RiskAssessmentResult

OCRLanguage = Literal["en", "hi", "kn"]


class ExtractedChatMessage(BaseModel):
    """A single chat message extracted from a screenshot (never invents missing fields)."""

    sequence_no: int = Field(..., ge=1)
    speaker_name: str | None = Field(default=None, max_length=120)
    sender_role: SenderRole = "unknown"
    timestamp_raw: str | None = Field(default=None, max_length=64)
    content: str = Field(..., min_length=1, max_length=10_000)
    confidence: float = Field(default=1.0, ge=0.0, le=1.0)


class ScreenshotExtractResponse(BaseModel):
    """OCR extraction output presented to the user for review and editing before analysis."""

    upload_id: UUID
    mime_type: str
    width: int = Field(..., ge=1)
    height: int = Field(..., ge=1)
    file_size_bytes: int = Field(..., ge=1)
    ocr_engine: str
    language: OCRLanguage = "en"
    raw_extracted_text: str
    messages: list[ExtractedChatMessage] = Field(default_factory=list)
    quality_warnings: list[str] = Field(default_factory=list)
    retained: bool = False
    temp_file_deleted: bool = True
    storage_path: str | None = None
    retention_policy: str = (
        "Temporary screenshot was deleted immediately after OCR extraction."
    )


class ScreenshotAnalyseRequest(BaseModel):
    """User-confirmed and optionally edited OCR messages submitted to the SENTINEL AI engine."""

    upload_id: UUID | None = None
    raw_extracted_text: str = Field(default="", max_length=100_000)
    messages: list[ExtractedChatMessage] = Field(..., min_length=1, max_length=100)
    retain_image: bool = False
    conversation_id: UUID | None = None


class ScreenshotAnalyseResponse(BaseModel):
    """Combined screenshot review record and standard SENTINEL RiskAssessmentResult."""

    upload_id: UUID | None = None
    raw_extracted_text: str
    corrected_messages: list[ExtractedChatMessage]
    assessment: RiskAssessmentResult
    retained: bool = False
    temp_file_deleted: bool = True
