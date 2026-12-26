"""Structured JSON contract for the mobile/public POST /analyse endpoint."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.common import ConfidenceBand, SenderRole, ThreatDomain

OcrSource = Literal["text_paste", "on_device_ocr", "server_ocr", "share_sheet"]
MobileRiskLevel = Literal["LOW", "MEDIUM", "HIGH"]
ConfidenceLabel = Literal["Low Confidence", "Medium Confidence", "High Confidence"]
RISK_DISCLAIMER = (
    "Risk indicator, not proof. SENTINEL highlights observable behavioural patterns "
    "and cannot establish legal guilt, intent, or identity."
)
MobileCategory = Literal[
    "Financial Fraud",
    "Romance Scam",
    "Sextortion",
    "Impersonation",
    "Psychological Manipulation",
    "Benign",
]


class MobileMessageInput(BaseModel):
    """Single chronological conversation turn submitted from mobile."""

    model_config = ConfigDict(extra="forbid")

    sender_role: SenderRole = "unknown"
    content: str = Field(..., min_length=1, max_length=5_000)
    sent_at: datetime | None = None


class MobileAnalyseRequest(BaseModel):
    """Request payload for POST /analyse (accepts raw transcript or structured turns)."""

    model_config = ConfigDict(extra="forbid")

    transcript: str | None = Field(default=None, min_length=1, max_length=25_000)
    messages: list[MobileMessageInput] | None = Field(default=None, min_length=1, max_length=50)
    ocr_source: OcrSource = "text_paste"
    language_hint: str = Field(default="en", max_length=16)
    ephemeral: bool = True

    @model_validator(mode="after")
    def _require_input(self) -> "MobileAnalyseRequest":
        has_transcript = bool(self.transcript and self.transcript.strip())
        has_messages = bool(self.messages)
        if not has_transcript and not has_messages:
            raise ValueError("Provide either a non-empty 'transcript' or 'messages'.")
        return self


class MessageEvidenceItem(BaseModel):
    """Message-by-message quoted evidence explaining which phrase triggered which tactic."""

    sequence_no: int = Field(..., ge=1)
    sender_role: SenderRole
    quoted_phrase: str = Field(..., min_length=1)
    tactic: str = Field(..., min_length=1)
    trigger_label: str = Field(..., min_length=1)
    explanation: str = Field(..., min_length=1)
    domain: ThreatDomain


class TimelinePointItem(BaseModel):
    """Chronological risk progression step across the analyzed conversation."""

    sequence_no: int = Field(..., ge=1)
    sender_role: SenderRole
    stage: str
    risk_score: int = Field(..., ge=0, le=100)
    risk_level: MobileRiskLevel
    risk_delta: int = 0
    detected_tactics: list[str] = Field(default_factory=list)
    reason_for_change: str


class MobileAnalyseResponse(BaseModel):
    """Strict, uncertainty-aware structured JSON response for POST /analyse."""

    analysis_id: UUID
    risk_level: MobileRiskLevel
    risk_score: int = Field(..., ge=0, le=100)
    category: MobileCategory
    manipulation_tactics: list[str] = Field(default_factory=list)
    message_evidence: list[MessageEvidenceItem] = Field(default_factory=list)
    timeline: list[TimelinePointItem] = Field(default_factory=list)
    recommended_actions: list[str] = Field(default_factory=list)
    summary: str
    uncertainty_note: str
    disclaimer: str = RISK_DISCLAIMER
    confidence_band: ConfidenceBand
    confidence_label: ConfidenceLabel
    confidence_score: float = Field(..., ge=0.0, le=1.0)
    ocr_source: OcrSource
    degraded_mode: bool = False
    model_version: str
    created_at: datetime
