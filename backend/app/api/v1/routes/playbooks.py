"""Threat playbook browsing and admin-only ingestion routes."""

from fastapi import APIRouter, Depends, Query

from app.core.security import AuthenticatedUser, get_current_user, require_admin
from app.db.repository import SentinelRepository, get_repository
from app.schemas.common import ThreatDomain
from app.schemas.playbook import PlaybookIngestRequest, PlaybookIngestResponse, PlaybookItem

router = APIRouter(tags=["playbooks"])


@router.get("/playbooks", response_model=list[PlaybookItem])
async def list_playbooks(
    domain: ThreatDomain | None = Query(default=None),
    _user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
) -> list[PlaybookItem]:
    """Browse curated threat playbooks optionally filtered by threat domain."""
    return repo.list_playbooks(domain=domain)


@router.post("/admin/playbooks/ingest", response_model=PlaybookIngestResponse)
async def ingest_playbooks(
    payload: PlaybookIngestRequest,
    _admin: AuthenticatedUser = Depends(require_admin),
    repo: SentinelRepository = Depends(get_repository),
) -> PlaybookIngestResponse:
    """Admin-only endpoint to ingest or update threat knowledge chunks."""
    count = repo.upsert_playbooks(payload.chunks)
    return PlaybookIngestResponse(ingested_count=count)
