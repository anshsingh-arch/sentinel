"""Schemas for pagination, scan history, dashboard stats, /analyse, and /ready."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.conversation import (
    DomainScores,
    MessageCreate,
    MessageItem,
    RiskAssessmentResult,
)


class PaginatedMessages(BaseModel):
    conversation_id: UUID
    items: list[MessageItem]
    total: int
    limit: int
    offset: int


class PaginatedHistory(BaseModel):
    items: list[RiskAssessmentResult]
    total: int
    limit: int
    offset: int


class SeverityBreakdown(BaseModel):
    LOW: int = 0
    MODERATE: int = 0
    HIGH: int = 0
    CRITICAL: int = 0


class DashboardStats(BaseModel):
    total_conversations: int = 0
    total_messages: int = 0
    total_analyses: int = 0
    open_alerts: int = 0
    high_risk_conversations: int = 0
    severity_breakdown: SeverityBreakdown = Field(default_factory=SeverityBreakdown)
    domain_averages: DomainScores = Field(default_factory=DomainScores)
    latest_scan_at: datetime | None = None


class AnalyseRequest(BaseModel):
    """Analyze either an existing owned conversation or an inline transcript."""

    model_config = ConfigDict(extra="forbid")

    conversation_id: UUID | None = None
    messages: list[MessageCreate] | None = Field(default=None, min_length=1, max_length=100)
    window_size: int = Field(default=10, ge=1, le=50)
    persist: bool = True

    @model_validator(mode="after")
    def _require_target(self) -> "AnalyseRequest":
        if self.conversation_id is None and not self.messages:
            raise ValueError("Either 'conversation_id' or non-empty 'messages' must be provided.")
        return self


class ReadinessResponse(BaseModel):
    status: Literal["ready", "not_ready"]
    database: Literal["ok", "unavailable"]
    data_backend: str
