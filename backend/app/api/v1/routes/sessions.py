"""Phase 9 REST routes for real-time conversation session lifecycle."""

from uuid import UUID

from fastapi import APIRouter, Depends, Response, status

from app.core.security import (
    AuthenticatedUser,
    WSTicketStore,
    get_current_user,
    get_ws_ticket_store,
)
from app.db.repository import SentinelRepository, get_repository
from app.schemas.conversation import AppendMessagesRequest, AppendMessagesResponse
from app.services.analysis_orchestrator import (
    AnalysisOrchestrator,
    get_analysis_orchestrator,
)
from app.services.realtime_session import (
    RealtimeSessionManager,
    SessionCreateRequest,
    SessionDetailResponse,
    get_realtime_session_manager,
)

router = APIRouter(prefix="/sessions", tags=["realtime-sessions"])


@router.post("", response_model=SessionDetailResponse, status_code=status.HTTP_201_CREATED)
async def create_realtime_session(
    payload: SessionCreateRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
    ticket_store: WSTicketStore = Depends(get_ws_ticket_store),
    manager: RealtimeSessionManager = Depends(get_realtime_session_manager),
) -> SessionDetailResponse:
    """Create and authenticate a new real-time conversation analysis session."""
    return manager.create_session(repo, ticket_store, user.user_id, payload.title)


@router.get("/{session_id}", response_model=SessionDetailResponse)
async def get_realtime_session(
    session_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
    manager: RealtimeSessionManager = Depends(get_realtime_session_manager),
) -> SessionDetailResponse:
    """Retrieve an owned real-time session, its transcript, and latest assessment."""
    return manager.get_session(repo, user.user_id, session_id)


@router.post("/{session_id}/resume", response_model=SessionDetailResponse)
async def resume_realtime_session(
    session_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
    ticket_store: WSTicketStore = Depends(get_ws_ticket_store),
    manager: RealtimeSessionManager = Depends(get_realtime_session_manager),
) -> SessionDetailResponse:
    """Resume an active session after disconnect, issuing a fresh single-use WS ticket."""
    return manager.resume_session(repo, ticket_store, user.user_id, session_id)


@router.post("/{session_id}/messages", response_model=AppendMessagesResponse)
async def add_session_messages(
    session_id: UUID,
    payload: AppendMessagesRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
    orchestrator: AnalysisOrchestrator = Depends(get_analysis_orchestrator),
    manager: RealtimeSessionManager = Depends(get_realtime_session_manager),
) -> AppendMessagesResponse:
    """Append messages to an owned session over REST and run incremental analysis."""
    _, state = manager.get_or_load_state(repo, user.user_id, session_id)
    added = repo.append_messages(user.user_id, session_id, payload.messages)
    for msg in added:
        state.record_incremental_message(msg.sequence_no, msg.sender_role, msg.content_redacted)
    assessment = None
    if payload.run_analysis:
        assessment, _ = await orchestrator.analyze_conversation(repo, user.user_id, session_id)
        state.last_risk_score = assessment.overall_score
        state.last_severity = assessment.severity
    return AppendMessagesResponse(
        conversation_id=session_id,
        messages=added,
        assessment=assessment,
    )


@router.post("/{session_id}/end", response_model=SessionDetailResponse)
async def end_realtime_session(
    session_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
    manager: RealtimeSessionManager = Depends(get_realtime_session_manager),
) -> SessionDetailResponse:
    """End a real-time session and cleanly close all active WebSocket connections."""
    return await manager.end_session(repo, user.user_id, session_id)


@router.delete("/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_realtime_session(
    session_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
    manager: RealtimeSessionManager = Depends(get_realtime_session_manager),
) -> Response:
    """Delete a real-time session, close active sockets, and purge conversation records."""
    await manager.delete_session(repo, user.user_id, session_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
