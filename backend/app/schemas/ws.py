"""Pydantic v2 WebSocket event schemas for Phase 4 (v1) and Phase 9 (real-time sessions)."""

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, RootModel

from app.schemas.alert import AlertItem
from app.schemas.common import SenderRole, Severity, ThreatDomain
from app.schemas.conversation import RiskAssessmentResult
from app.schemas.multiturn import ConversationStage


class WSClientMessageAppend(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: Literal["message.append"]
    client_msg_id: str = Field(..., min_length=1, max_length=128)
    sender_role: SenderRole
    content: str = Field(..., min_length=1, max_length=10_000)
    sent_at: datetime | None = None


class WSClientAnalysisRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: Literal["analysis.request"]
    window_size: int = Field(default=10, ge=1, le=50)


class WSClientPing(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: Literal["ping"]
    ts: int


WSClientEvent = Annotated[
    WSClientMessageAppend | WSClientAnalysisRequest | WSClientPing,
    Field(discriminator="type"),
]


class WSClientEventEnvelope(RootModel[WSClientEvent]):
    """Strict discriminated-union validator for inbound WebSocket client events."""


# ── Phase 9 & v1 Server Events ───────────────────────────────────────────────
class WSServerMessageReceived(BaseModel):
    type: Literal["message.received"] = "message.received"
    session_id: UUID
    client_msg_id: str
    sequence_no: int = Field(..., ge=1)
    sender_role: SenderRole
    content_redacted: str
    duplicate: bool = False


class WSServerAnalysisStarted(BaseModel):
    type: Literal["analysis.started"] = "analysis.started"
    assessment_id: UUID
    sequence_no: int = Field(..., ge=1)


class WSServerAnalysisPartial(BaseModel):
    type: Literal["analysis.partial"] = "analysis.partial"
    assessment_id: UUID
    stage: Literal["heuristics", "classifier"]
    provisional_score: int = Field(..., ge=0, le=100)
    flags: list[str] = Field(default_factory=list)


class WSServerAnalysisProgress(BaseModel):
    type: Literal["analysis.progress"] = "analysis.progress"
    assessment_id: UUID
    sequence_no: int = Field(..., ge=1)
    step: Literal["heuristics", "multiturn_stage", "ml_and_rag", "scoring"]
    percent_complete: int = Field(..., ge=0, le=100)


class WSServerAnalysisUpdated(BaseModel):
    type: Literal["analysis.updated"] = "analysis.updated"
    assessment_id: UUID
    sequence_no: int = Field(..., ge=1)
    conversation_stage: ConversationStage
    psychological_tactics: list[str] = Field(default_factory=list)
    provisional_score: int = Field(..., ge=0, le=100)


class WSServerRiskChanged(BaseModel):
    type: Literal["risk.changed"] = "risk.changed"
    sequence_no: int = Field(..., ge=1)
    previous_score: int = Field(..., ge=0, le=100)
    new_score: int = Field(..., ge=0, le=100)
    previous_severity: Severity
    new_severity: Severity
    delta: int
    reason: str


class WSServerFindingDetected(BaseModel):
    type: Literal["finding.detected"] = "finding.detected"
    sequence_no: int = Field(..., ge=1)
    domain: ThreatDomain
    tactic_code: str
    evidence_quote: str
    explanation: str
    prescam_tactic: str | None = None


class WSServerAnalysisCompleted(BaseModel):
    type: Literal["analysis.completed"] = "analysis.completed"
    assessment: RiskAssessmentResult


class WSServerAnalysisFailed(BaseModel):
    type: Literal["analysis.failed"] = "analysis.failed"
    assessment_id: UUID
    sequence_no: int = Field(..., ge=1)
    code: str
    message: str
    recoverable: bool = True


class WSServerAlertTriggered(BaseModel):
    type: Literal["alert.triggered"] = "alert.triggered"
    alert: AlertItem


class WSServerError(BaseModel):
    type: Literal["error"] = "error"
    code: str
    message: str


class WSServerPong(BaseModel):
    type: Literal["pong"] = "pong"
    ts: int
