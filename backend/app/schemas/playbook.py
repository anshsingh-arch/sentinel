"""Threat playbook / RAG knowledge base schemas."""

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.common import ThreatDomain


class PlaybookItem(BaseModel):
    id: UUID
    domain: ThreatDomain
    tactic_code: str
    title: str
    content: str
    guidance: str
    version: str = "v1"
    updated_at: datetime


class PlaybookIngestChunk(BaseModel):
    domain: ThreatDomain
    tactic_code: str = Field(..., min_length=2, max_length=80)
    title: str = Field(..., min_length=3, max_length=200)
    content: str = Field(..., min_length=10, max_length=4000)
    guidance: str = Field(..., min_length=10, max_length=2000)
    metadata: dict[str, Any] = Field(default_factory=dict)
    version: str = "v1"


class PlaybookIngestRequest(BaseModel):
    chunks: list[PlaybookIngestChunk] = Field(..., min_length=1, max_length=100)


class PlaybookIngestResponse(BaseModel):
    ingested_count: int
