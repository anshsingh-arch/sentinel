"""Evidence upload schemas and strict MIME allowlist."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

ALLOWED_EVIDENCE_MIME_TYPES: frozenset[str] = frozenset(
    {
        "image/png",
        "image/jpeg",
        "image/webp",
        "text/plain",
        "application/json",
    }
)

AllowedEvidenceMime = Literal[
    "image/png",
    "image/jpeg",
    "image/webp",
    "text/plain",
    "application/json",
]


class EvidenceUploadURLRequest(BaseModel):
    conversation_id: UUID
    filename: str = Field(..., min_length=1, max_length=255)
    mime_type: AllowedEvidenceMime
    size_bytes: int = Field(..., gt=0, le=5_242_880)
    sha256_hash: str = Field(..., pattern=r"^[a-fA-F0-9]{64}$")


class EvidenceUploadURLResponse(BaseModel):
    evidence_id: UUID
    storage_path: str
    upload_url: str
    expires_in_seconds: int = 300


class EvidenceItem(BaseModel):
    id: UUID
    conversation_id: UUID
    storage_path: str
    mime_type: str
    size_bytes: int
    sha256_hash: str
    created_at: datetime
