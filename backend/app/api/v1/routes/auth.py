"""Authentication helper routes (WebSocket ticket issuance)."""

from fastapi import APIRouter, Depends

from app.core.security import (
    AuthenticatedUser,
    WSTicketStore,
    get_current_user,
    get_ws_ticket_store,
)
from app.db.repository import InMemoryRepository, get_repository
from app.schemas.common import WSTicketRequest, WSTicketResponse

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/ws-ticket", response_model=WSTicketResponse)
async def issue_ws_ticket(
    payload: WSTicketRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: InMemoryRepository = Depends(get_repository),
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
