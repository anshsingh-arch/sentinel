"""Real-time WebSocket hub for progressive conversation analysis and alerting."""

from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, Query, WebSocket, WebSocketDisconnect, status
from pydantic import ValidationError

from app.core.exceptions import SentinelAPIError
from app.core.security import WSTicketStore, get_ws_ticket_store
from app.db.repository import SentinelRepository, get_ws_repository
from app.schemas.conversation import MessageCreate
from app.schemas.ws import (
    WSClientAnalysisRequest,
    WSClientEventEnvelope,
    WSClientMessageAppend,
    WSClientPing,
    WSServerAlertTriggered,
    WSServerAnalysisCompleted,
    WSServerAnalysisPartial,
    WSServerAnalysisStarted,
    WSServerError,
    WSServerPong,
)
from app.services.analysis_orchestrator import (
    DEFAULT_SLIDING_WINDOW,
    AnalysisOrchestrator,
    get_analysis_orchestrator,
)

ws_router = APIRouter(tags=["websocket"])


async def _run_and_stream_analysis(
    websocket: WebSocket,
    repo: SentinelRepository,
    orchestrator: AnalysisOrchestrator,
    user_id: UUID,
    conversation_id: UUID,
    *,
    window_size: int = DEFAULT_SLIDING_WINDOW,
) -> None:
    """Emit analysis.started -> analysis.partial -> analysis.completed -> optional alert."""
    latest_seq, provisional_score, flags = orchestrator.compute_fast_preview(
        repo,
        user_id,
        conversation_id,
        window_size=window_size,
    )
    provisional_id = uuid4()

    await websocket.send_json(
        WSServerAnalysisStarted(
            assessment_id=provisional_id,
            sequence_no=latest_seq,
        ).model_dump(mode="json")
    )

    await websocket.send_json(
        WSServerAnalysisPartial(
            assessment_id=provisional_id,
            stage="heuristics",
            provisional_score=provisional_score,
            flags=flags,
        ).model_dump(mode="json")
    )

    assessment, alert = await orchestrator.analyze_conversation(
        repo,
        user_id,
        conversation_id,
        window_size=window_size,
    )

    await websocket.send_json(
        WSServerAnalysisCompleted(assessment=assessment).model_dump(mode="json")
    )

    if alert is not None:
        await websocket.send_json(
            WSServerAlertTriggered(alert=alert).model_dump(mode="json")
        )


@ws_router.websocket("/ws/v1/conversations/{conversation_id}")
async def conversation_stream(
    websocket: WebSocket,
    conversation_id: UUID,
    ticket: str | None = Query(default=None),
    ticket_store: WSTicketStore = Depends(get_ws_ticket_store),
    repo: SentinelRepository = Depends(get_ws_repository),
    orchestrator: AnalysisOrchestrator = Depends(get_analysis_orchestrator),
) -> None:
    """Authenticated live WebSocket channel for real-time conversation risk analysis."""
    if not ticket:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="Missing ticket")
        return

    user_id = ticket_store.consume(ticket, conversation_id)
    if user_id is None:
        await websocket.close(
            code=status.WS_1008_POLICY_VIOLATION,
            reason="Invalid or expired ticket",
        )
        return

    try:
        repo.get_conversation(user_id, conversation_id)
    except SentinelAPIError:
        await websocket.close(
            code=status.WS_1008_POLICY_VIOLATION,
            reason="Conversation not accessible",
        )
        return

    await websocket.accept()

    try:
        while True:
            raw_payload = await websocket.receive_json()
            try:
                event = WSClientEventEnvelope.model_validate(raw_payload).root
            except ValidationError:
                await websocket.send_json(
                    WSServerError(
                        code="INVALID_WS_EVENT",
                        message="Malformed WebSocket event payload.",
                    ).model_dump(mode="json")
                )
                continue

            if isinstance(event, WSClientPing):
                await websocket.send_json(WSServerPong(ts=event.ts).model_dump(mode="json"))
                continue

            if isinstance(event, WSClientMessageAppend):
                repo.append_messages(
                    user_id,
                    conversation_id,
                    [
                        MessageCreate(
                            sender_role=event.sender_role,
                            content=event.content,
                            sent_at=event.sent_at,
                            metadata={"client_msg_id": event.client_msg_id},
                        )
                    ],
                )
                await _run_and_stream_analysis(
                    websocket,
                    repo,
                    orchestrator,
                    user_id,
                    conversation_id,
                )
                continue

            if isinstance(event, WSClientAnalysisRequest):
                await _run_and_stream_analysis(
                    websocket,
                    repo,
                    orchestrator,
                    user_id,
                    conversation_id,
                    window_size=event.window_size,
                )
    except WebSocketDisconnect:
        return
