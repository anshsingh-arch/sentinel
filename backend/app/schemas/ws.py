"""Pydantic v2 WebSocket event schemas aligned with contracts/ws-events.schema.json."""

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, RootModel

from app.schemas.alert import AlertItem
from app.schemas.common import SenderRole
from app.schemas.conversation import RiskAssessmentResult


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


class WSServerAnalysisCompleted(BaseModel):
    type: Literal["analysis.completed"] = "analysis.completed"
    assessment: RiskAssessmentResult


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
