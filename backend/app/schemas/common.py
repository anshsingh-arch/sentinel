"""Shared enums, literals, health, and WebSocket ticket schemas."""

from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

ThreatDomain = Literal[
    "financial_scam",
    "honey_trap",
    "sextortion",
    "psychological_manipulation",
]
Severity = Literal["LOW", "MODERATE", "HIGH", "CRITICAL"]
AlertSeverity = Literal["HIGH", "CRITICAL"]
ConfidenceBand = Literal["LOW", "MEDIUM", "HIGH"]
SourceChannel = Literal["manual", "whatsapp_export", "sms", "email", "live_ws"]
SenderRole = Literal["user", "counterparty", "unknown"]
ConversationStatus = Literal["active", "archived", "deleted"]
AlertStatus = Literal["open", "acknowledged", "dismissed"]


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    environment: str
    data_backend: str
    llm_provider: str
    hf_provider_mode: str


class WSTicketRequest(BaseModel):
    conversation_id: UUID


class WSTicketResponse(BaseModel):
    ticket: str = Field(..., min_length=16)
    expires_in_seconds: int = Field(..., ge=5)
    ws_path: str
