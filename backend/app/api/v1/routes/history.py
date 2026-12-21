"""Scan history and individual analysis lookup routes."""

from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.core.security import AuthenticatedUser, get_current_user
from app.db.repository import SentinelRepository, get_repository
from app.schemas.conversation import RiskAssessmentResult
from app.schemas.dashboard import PaginatedHistory

router = APIRouter(tags=["history"])


@router.get("/analyses/{analysis_id}", response_model=RiskAssessmentResult)
async def get_analysis_by_id(
    analysis_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
) -> RiskAssessmentResult:
    """Fetch a single owned risk analysis record by ID."""
    return repo.get_assessment(user.user_id, analysis_id)


@router.get("/history", response_model=PaginatedHistory)
async def list_scan_history(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
) -> PaginatedHistory:
    """Return paginated scan history across all of the authenticated user's conversations."""
    items, total = repo.list_history(user.user_id, limit=limit, offset=offset)
    return PaginatedHistory(items=items, total=total, limit=limit, offset=offset)
