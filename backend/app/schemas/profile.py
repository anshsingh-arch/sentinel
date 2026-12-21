"""User profile schemas (strictly forbids client-supplied user_id or role)."""

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class UserProfileItem(BaseModel):
    id: UUID
    role: Literal["user", "analyst_admin"] = "user"
    retention_days: int = Field(default=30, ge=1, le=365)
    ephemeral_default: bool = False
    alert_preferences: dict[str, Any] = Field(
        default_factory=lambda: {"min_severity": "HIGH", "in_app": True}
    )
    created_at: datetime
    updated_at: datetime


class UserProfileUpdate(BaseModel):
    """User-editable profile fields only; rejects role/id injection via extra='forbid'."""

    model_config = ConfigDict(extra="forbid")

    retention_days: int | None = Field(default=None, ge=1, le=365)
    ephemeral_default: bool | None = None
    alert_preferences: dict[str, Any] | None = None
