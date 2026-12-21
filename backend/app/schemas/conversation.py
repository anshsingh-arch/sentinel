"""Conversation, message, risk assessment, and incident report schemas."""

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.common import (
    ConfidenceBand,
    ConversationStatus,
    SenderRole,
    Severity,
    SourceChannel,
    ThreatDomain,
)
from app.schemas.multiturn import MultiTurnIntelligence
from app.schemas.rag import RAGIntelligenceResult

DetectedCategory = Literal[
    "financial_scam",
    "honey_trap",
    "sextortion",
    "psychological_manipulation",
    "benign",
]


class MessageCreate(BaseModel):
    sender_role: SenderRole = "unknown"
    content: str = Field(..., min_length=1, max_length=10_000)
    sent_at: datetime | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class MessageItem(BaseModel):
    id: UUID
    conversation_id: UUID
    sequence_no: int = Field(..., ge=1)
    sender_role: SenderRole
    content_redacted: str
    language_hint: str = "unknown"
    sent_at: datetime | None = None
    created_at: datetime


class DomainScores(BaseModel):
    financial_scam: int = Field(default=0, ge=0, le=100)
    honey_trap: int = Field(default=0, ge=0, le=100)
    sextortion: int = Field(default=0, ge=0, le=100)
    psychological_manipulation: int = Field(default=0, ge=0, le=100)


class DetectedTactic(BaseModel):
    domain: ThreatDomain
    tactic_code: str
    signal_strength: float = Field(..., ge=0.0, le=1.0)
    evidence_quote: str
    playbook_ref_id: UUID | None = None


class SupportingMessageEvidence(BaseModel):
    sequence_no: int = Field(..., ge=1)
    domain: ThreatDomain
    tactic_code: str
    evidence_quote: str
    explanation: str
    prescam_tactic: str | None = None


class RiskAssessmentResult(BaseModel):
    assessment_id: UUID
    conversation_id: UUID | None = None
    up_to_sequence_no: int = Field(1, ge=1)
    overall_score: int = Field(..., ge=0, le=100)
    severity: Severity
    detected_category: DetectedCategory = "benign"
    confidence_band: ConfidenceBand
    confidence_score: float = Field(default=0.5, ge=0.0, le=1.0)
    domain_scores: DomainScores
    escalation_delta: float = 0.0
    detected_tactics: list[DetectedTactic] = Field(default_factory=list)
    supporting_messages: list[SupportingMessageEvidence] = Field(default_factory=list)
    psychological_tactics: list[str] = Field(default_factory=list)
    summary_explanation: str
    recommended_actions: list[str] = Field(default_factory=list)
    multiturn: MultiTurnIntelligence | None = None
    rag_intelligence: RAGIntelligenceResult | None = None
    degraded_mode: bool = False
    pipeline_version: str = "v4.0.0-phase7"
    created_at: datetime


class ConversationCreate(BaseModel):
    title: str = Field(default="Untitled Conversation", min_length=1, max_length=200)
    source_channel: SourceChannel = "manual"
    messages: list[MessageCreate] = Field(default_factory=list, max_length=200)


class ConversationSummary(BaseModel):
    id: UUID
    title: str
    source_channel: SourceChannel
    status: ConversationStatus
    latest_risk_score: int = Field(0, ge=0, le=100)
    latest_severity: Severity = "LOW"
    message_count: int = 0
    created_at: datetime
    updated_at: datetime


class PaginatedConversations(BaseModel):
    items: list[ConversationSummary]
    total: int
    limit: int = 20
    offset: int = 0


class ConversationDetail(ConversationSummary):
    messages: list[MessageItem] = Field(default_factory=list)
    latest_assessment: RiskAssessmentResult | None = None


class AppendMessagesRequest(BaseModel):
    messages: list[MessageCreate] = Field(..., min_length=1, max_length=100)
    run_analysis: bool = True


class AppendMessagesResponse(BaseModel):
    conversation_id: UUID
    messages: list[MessageItem]
    assessment: RiskAssessmentResult | None = None


class IncidentReport(BaseModel):
    conversation_id: UUID
    title: str
    generated_at: datetime
    latest_severity: Severity
    latest_risk_score: int
    summary_explanation: str
    recommended_actions: list[str]
    detected_tactics: list[DetectedTactic]
    transcript_redacted: list[MessageItem]
    disclaimer: str = (
        "SENTINEL provides early-warning analysis for decision support only. "
        "It is not legal advice or a substitute for official law enforcement reporting."
    )
