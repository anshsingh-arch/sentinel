"""Dashboard aggregation statistics route."""

from fastapi import APIRouter, Depends

from app.core.security import AuthenticatedUser, get_current_user
from app.db.repository import SentinelRepository, get_repository
from app.schemas.dashboard import DashboardStats

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/stats", response_model=DashboardStats)
async def get_dashboard_stats(
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
) -> DashboardStats:
    """Return user-scoped summary metrics across conversations, analyses, and alerts."""
    return repo.get_dashboard_stats(user.user_id)
