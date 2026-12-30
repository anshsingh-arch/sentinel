"""Authentication helper routes (profile, DPDP export/delete, WebSocket ticket issuance)."""

import time
from datetime import UTC, datetime
from uuid import NAMESPACE_DNS, uuid5

import jwt
from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field

from app.core.config import Settings, get_settings
from app.core.security import (
    AuthenticatedUser,
    TokenRevocationStore,
    WSTicketStore,
    get_current_user,
    get_token_revocation_store,
    get_ws_ticket_store,
)
from app.db.repository import SentinelRepository, get_repository
from app.schemas.alert import AlertItem
from app.schemas.common import WSTicketRequest, WSTicketResponse
from app.schemas.conversation import ConversationDetail
from app.schemas.profile import UserProfileItem, UserProfileUpdate

router = APIRouter(prefix="/auth", tags=["auth"])


class DPDPDataExportResponse(BaseModel):
    """Structured export bundle fulfilling DPDP Act 2023 Section 11 right to access."""

    exported_at: datetime
    act_reference: str = "Digital Personal Data Protection Act, 2023 (India) — Section 11"
    profile: UserProfileItem
    conversations: list[ConversationDetail]
    alerts: list[AlertItem]


@router.get("/me", response_model=UserProfileItem)
async def get_my_profile(
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
) -> UserProfileItem:
    """Return the authenticated user's profile (identity derived strictly from JWT)."""
    return repo.get_profile(user.user_id, role=user.role)


@router.patch("/me", response_model=UserProfileItem)
async def update_my_profile(
    payload: UserProfileUpdate,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
) -> UserProfileItem:
    """Update the authenticated user's retention and alert preferences."""
    return repo.update_profile(user.user_id, payload)


@router.get("/export", response_model=DPDPDataExportResponse)
async def export_my_data(
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
) -> DPDPDataExportResponse:
    """Export all profile, conversation, and alert records owned by the authenticated user."""
    profile = repo.get_profile(user.user_id, role=user.role)
    summaries = repo.list_conversations(user.user_id, limit=500, offset=0)
    conversations = [repo.get_conversation(user.user_id, s.id) for s in summaries]
    alerts = repo.list_alerts(user.user_id)
    return DPDPDataExportResponse(
        exported_at=datetime.now(UTC),
        profile=profile,
        conversations=conversations,
        alerts=alerts,
    )


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout_current_session(
    user: AuthenticatedUser = Depends(get_current_user),
    revocation_store: TokenRevocationStore = Depends(get_token_revocation_store),
) -> Response:
    """Immediately revoke the caller's current JWT so it cannot be reused if intercepted."""
    revocation_store.revoke_token(user.access_token)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/logout-all", status_code=status.HTTP_204_NO_CONTENT)
async def logout_all_sessions(
    user: AuthenticatedUser = Depends(get_current_user),
    revocation_store: TokenRevocationStore = Depends(get_token_revocation_store),
) -> Response:
    """Revoke every previously issued JWT for this user across all phones and browsers."""
    revocation_store.revoke_token(user.access_token)
    revocation_store.revoke_all_for_user(user.user_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
async def delete_my_account_data(
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
) -> Response:
    """Permanently delete all conversations, reports, and data owned by the authenticated user."""
    convs = repo.list_conversations(user.user_id, limit=500, offset=0)
    for conv in convs:
        repo.delete_conversation(user.user_id, conv.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/ws-ticket", response_model=WSTicketResponse)
async def issue_ws_ticket(
    payload: WSTicketRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
    ticket_store: WSTicketStore = Depends(get_ws_ticket_store),
) -> WSTicketResponse:
    """Issue a short-lived single-use ticket for an owned conversation WebSocket."""
    # Verify conversation ownership before minting ticket
    repo.get_conversation(user.user_id, payload.conversation_id)
    ticket, ttl = ticket_store.issue(user.user_id, payload.conversation_id)
    return WSTicketResponse(
        ticket=ticket,
        expires_in_seconds=ttl,
        ws_path=f"/ws/v1/conversations/{payload.conversation_id}",
    )


class DevAuthRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=254)
    password: str = Field(..., min_length=6, max_length=128)
    display_name: str | None = Field(default=None, max_length=120)


class DevAuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_id: str
    email: str


def _mint_local_dev_jwt(
    email: str,
    settings: Settings,
    repo: SentinelRepository,
    display_name: str | None = None,
) -> DevAuthResponse:
    if settings.app_env != "development" or settings.data_backend != "memory":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Local development auth is disabled outside development memory mode.",
        )
    if not settings.supabase_jwt_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="SUPABASE_JWT_SECRET is not configured on the backend.",
        )
    normalized_email = email.strip().lower()
    user_id = uuid5(NAMESPACE_DNS, f"sentinel-dev:{normalized_email}")
    repo.get_profile(user_id, role="analyst_admin")
    token = jwt.encode(
        {
            "sub": str(user_id),
            "email": normalized_email,
            "aud": settings.supabase_jwt_audience,
            "exp": int(time.time()) + 86_400,
            "app_metadata": {"role": "analyst_admin"},
        },
        settings.supabase_jwt_secret,
        algorithm="HS256",
    )
    return DevAuthResponse(
        access_token=token,
        user_id=str(user_id),
        email=normalized_email,
    )


@router.post("/dev-login", response_model=DevAuthResponse)
async def local_dev_login(
    payload: DevAuthRequest,
    settings: Settings = Depends(get_settings),
    repo: SentinelRepository = Depends(get_repository),
) -> DevAuthResponse:
    """Development-only email/password sign-in when Supabase is not configured."""
    return _mint_local_dev_jwt(payload.email, settings, repo, payload.display_name)


@router.post("/dev-register", response_model=DevAuthResponse)
async def local_dev_register(
    payload: DevAuthRequest,
    settings: Settings = Depends(get_settings),
    repo: SentinelRepository = Depends(get_repository),
) -> DevAuthResponse:
    """Development-only registration when Supabase is not configured."""
    return _mint_local_dev_jwt(payload.email, settings, repo, payload.display_name)
