"""Alert schemas."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel

from app.schemas.common import AlertSeverity, AlertStatus


class AlertItem(BaseModel):
    id: UUID
    conversation_id: UUID
    assessment_id: UUID
    severity: AlertSeverity
    status: AlertStatus
    title: str
    guidance_summary: str
    created_at: datetime
    resolved_at: datetime | None = None


class AlertUpdateRequest(BaseModel):
    status: AlertStatus
