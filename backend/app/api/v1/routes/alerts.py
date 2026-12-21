"""Alert listing and status update routes."""

from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.core.security import AuthenticatedUser, get_current_user
from app.db.repository import InMemoryRepository, get_repository
from app.schemas.alert import AlertItem, AlertUpdateRequest
from app.schemas.common import AlertStatus

router = APIRouter(prefix="/alerts", tags=["alerts"])


@router.get("", response_model=list[AlertItem])
async def list_alerts(
    status_filter: AlertStatus | None = Query(default=None, alias="status"),
    user: AuthenticatedUser = Depends(get_current_user),
    repo: InMemoryRepository = Depends(get_repository),
) -> list[AlertItem]:
    """List alerts belonging to the authenticated user."""
    return repo.list_alerts(user.user_id, status_filter=status_filter)


@router.patch("/{alert_id}", response_model=AlertItem)
async def update_alert_status(
    alert_id: UUID,
    payload: AlertUpdateRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: InMemoryRepository = Depends(get_repository),
) -> AlertItem:
    """Acknowledge, dismiss, or reopen an owned alert."""
    return repo.update_alert_status(user.user_id, alert_id, payload.status)
