"""Real-time WebSocket hub for progressive conversation analysis and alerting.

Exposes:
- `/ws/v1/conversations/{conversation_id}`: Phase 4 backwards-compatible stream
- `/ws/v1/sessions/{session_id}`: Phase 9 full incremental real-time session stream
  emitting message.received, analysis.started, analysis.progress, analysis.updated,
  finding.detected, risk.changed, analysis.completed, analysis.failed, and alert.triggered
"""

from __future__ import annotations

import asyncio
import logging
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
    WSServerAnalysisFailed,
    WSServerAnalysisPartial,
    WSServerAnalysisProgress,
    WSServerAnalysisStarted,
    WSServerAnalysisUpdated,
    WSServerError,
    WSServerFindingDetected,
    WSServerMessageReceived,
    WSServerPong,
    WSServerRiskChanged,
)
from app.services.analysis_orchestrator import (
    DEFAULT_SLIDING_WINDOW,
    AnalysisOrchestrator,
    get_analysis_orchestrator,
)
from app.services.realtime_session import (
    RealtimeSessionManager,
    RealtimeSessionState,
    get_realtime_session_manager,
)

logger = logging.getLogger("sentinel.ws")

ws_router = APIRouter(tags=["websocket"])

ANALYSIS_TIMEOUT_SECONDS = 15.0


async def _run_and_stream_analysis_v1(
    websocket: WebSocket,
    repo: SentinelRepository,
    orchestrator: AnalysisOrchestrator,
    user_id: UUID,
    conversation_id: UUID,
    *,
    window_size: int = DEFAULT_SLIDING_WINDOW,
) -> None:
    """Phase 4 compatible stream: started -> partial -> completed -> optional alert."""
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
    """Authenticated live WebSocket channel (v1 compatible)."""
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
                await _run_and_stream_analysis_v1(
                    websocket,
                    repo,
                    orchestrator,
                    user_id,
                    conversation_id,
                )
                continue

            if isinstance(event, WSClientAnalysisRequest):
                await _run_and_stream_analysis_v1(
                    websocket,
                    repo,
                    orchestrator,
                    user_id,
                    conversation_id,
                    window_size=event.window_size,
                )
    except WebSocketDisconnect:
        return


async def _run_incremental_session_pipeline(
    manager: RealtimeSessionManager,
    state: RealtimeSessionState,
    repo: SentinelRepository,
    orchestrator: AnalysisOrchestrator,
    user_id: UUID,
    session_id: UUID,
    *,
    seq_no: int,
    sender_role: str,
    content_redacted: str,
    window_size: int = DEFAULT_SLIDING_WINDOW,
) -> None:
    """Execute incremental Phase 9 analysis and broadcast all structured lifecycle events."""
    assessment_id = uuid4()
    prev_score = state.last_risk_score
    prev_severity = state.last_severity

    await manager.broadcast(
        state,
        WSServerAnalysisStarted(
            assessment_id=assessment_id,
            sequence_no=seq_no,
        ).model_dump(mode="json"),
    )

    try:
        # Step 1: Incremental single-turn heuristics & stage update (avoids reprocessing history)
        new_hits, stage, psych_tactics, prov_score = state.record_incremental_message(
            seq_no,
            sender_role,
            content_redacted,
        )
        await manager.broadcast(
            state,
            WSServerAnalysisProgress(
                assessment_id=assessment_id,
                sequence_no=seq_no,
                step="heuristics",
                percent_complete=35,
            ).model_dump(mode="json"),
        )

        # Emit individual finding.detected events for every new signal on this turn
        for hit in new_hits:
            await manager.broadcast(
                state,
                WSServerFindingDetected(
                    sequence_no=seq_no,
                    domain=hit.domain,
                    tactic_code=hit.tactic_code,
                    evidence_quote=hit.evidence_quote,
                    explanation=hit.explanation or f"Matched {hit.tactic_code}",
                    prescam_tactic=hit.prescam_tactic,
                ).model_dump(mode="json"),
            )

        await manager.broadcast(
            state,
            WSServerAnalysisUpdated(
                assessment_id=assessment_id,
                sequence_no=seq_no,
                conversation_stage=stage,
                psychological_tactics=psych_tactics,
                provisional_score=prov_score,
            ).model_dump(mode="json"),
        )

        await manager.broadcast(
            state,
            WSServerAnalysisProgress(
                assessment_id=assessment_id,
                sequence_no=seq_no,
                step="ml_and_rag",
                percent_complete=70,
            ).model_dump(mode="json"),
        )

        # Step 2: Full hybrid AI pipeline with timeout guard
        assessment, alert = await asyncio.wait_for(
            orchestrator.analyze_conversation(
                repo,
                user_id,
                session_id,
                window_size=window_size,
            ),
            timeout=ANALYSIS_TIMEOUT_SECONDS,
        )

        state.last_risk_score = assessment.overall_score
        state.last_severity = assessment.severity
        state.last_stage = (
            assessment.multiturn.progression.current_stage
            if assessment.multiturn is not None
            else stage
        )

        # Emit risk.changed whenever score or severity shifted
        if assessment.overall_score != prev_score or assessment.severity != prev_severity:
            delta = assessment.overall_score - prev_score
            reason = (
                assessment.multiturn.timeline[-1].reason_for_change
                if assessment.multiturn and assessment.multiturn.timeline
                else assessment.summary_explanation
            )
            await manager.broadcast(
                state,
                WSServerRiskChanged(
                    sequence_no=seq_no,
                    previous_score=prev_score,
                    new_score=assessment.overall_score,
                    previous_severity=prev_severity,
                    new_severity=assessment.severity,
                    delta=delta,
                    reason=reason,
                ).model_dump(mode="json"),
            )

        await manager.broadcast(
            state,
            WSServerAnalysisCompleted(assessment=assessment).model_dump(mode="json"),
        )

        if alert is not None:
            await manager.broadcast(
                state,
                WSServerAlertTriggered(alert=alert).model_dump(mode="json"),
            )

    except TimeoutError:
        logger.warning("Real-time analysis timed out for session %s", session_id)
        await manager.broadcast(
            state,
            WSServerAnalysisFailed(
                assessment_id=assessment_id,
                sequence_no=seq_no,
                code="ANALYSIS_TIMEOUT",
                message="Analysis timed out; you may retry or continue sending messages.",
                recoverable=True,
            ).model_dump(mode="json"),
        )
    except Exception as exc:
        logger.warning(
            "Real-time analysis failed (%s) for session %s",
            type(exc).__name__,
            session_id,
        )
        await manager.broadcast(
            state,
            WSServerAnalysisFailed(
                assessment_id=assessment_id,
                sequence_no=seq_no,
                code="ANALYSIS_ERROR",
                message="Incremental analysis failed temporarily; connection remains active.",
                recoverable=True,
            ).model_dump(mode="json"),
        )


@ws_router.websocket("/ws/v1/sessions/{session_id}")
async def realtime_session_stream(
    websocket: WebSocket,
    session_id: UUID,
    ticket: str | None = Query(default=None),
    ticket_store: WSTicketStore = Depends(get_ws_ticket_store),
    repo: SentinelRepository = Depends(get_ws_repository),
    orchestrator: AnalysisOrchestrator = Depends(get_analysis_orchestrator),
    manager: RealtimeSessionManager = Depends(get_realtime_session_manager),
) -> None:
    """Phase 9 authenticated WebSocket session stream with incremental events & reliability."""
    if not ticket:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="Missing ticket")
        return

    user_id = ticket_store.consume(ticket, session_id)
    if user_id is None:
        await websocket.close(
            code=status.WS_1008_POLICY_VIOLATION,
            reason="Invalid or expired ticket",
        )
        return

    try:
        _, state = manager.get_or_load_state(repo, user_id, session_id)
    except SentinelAPIError:
        await websocket.close(
            code=status.WS_1008_POLICY_VIOLATION,
            reason="Session not accessible",
        )
        return

    if state.status == "ended":
        await websocket.close(
            code=status.WS_1008_POLICY_VIOLATION,
            reason="Session has already ended",
        )
        return

    await websocket.accept()
    manager.register_connection(state, websocket)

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

            if not state.check_rate_limit():
                await websocket.send_json(
                    WSServerError(
                        code="RATE_LIMITED",
                        message="Too many messages in this session; please slow down.",
                    ).model_dump(mode="json")
                )
                continue

            if isinstance(event, WSClientMessageAppend):
                # Duplicate message protection by client_msg_id
                if event.client_msg_id in state.seen_client_msg_ids:
                    existing_seq = state.seen_client_msg_ids[event.client_msg_id]
                    await websocket.send_json(
                        WSServerMessageReceived(
                            session_id=session_id,
                            client_msg_id=event.client_msg_id,
                            sequence_no=existing_seq,
                            sender_role=event.sender_role,
                            content_redacted="[DUPLICATE_IGNORED]",
                            duplicate=True,
                        ).model_dump(mode="json")
                    )
                    continue

                added = repo.append_messages(
                    user_id,
                    session_id,
                    [
                        MessageCreate(
                            sender_role=event.sender_role,
                            content=event.content,
                            sent_at=event.sent_at,
                            metadata={"client_msg_id": event.client_msg_id},
                        )
                    ],
                )
                msg = added[-1]
                state.seen_client_msg_ids[event.client_msg_id] = msg.sequence_no

                await manager.broadcast(
                    state,
                    WSServerMessageReceived(
                        session_id=session_id,
                        client_msg_id=event.client_msg_id,
                        sequence_no=msg.sequence_no,
                        sender_role=msg.sender_role,
                        content_redacted=msg.content_redacted,
                        duplicate=False,
                    ).model_dump(mode="json"),
                )

                await _run_incremental_session_pipeline(
                    manager,
                    state,
                    repo,
                    orchestrator,
                    user_id,
                    session_id,
                    seq_no=msg.sequence_no,
                    sender_role=msg.sender_role,
                    content_redacted=msg.content_redacted,
                )
                continue

            if isinstance(event, WSClientAnalysisRequest):
                detail = repo.get_conversation(user_id, session_id)
                if not detail.messages:
                    continue
                latest = detail.messages[-1]
                await _run_incremental_session_pipeline(
                    manager,
                    state,
                    repo,
                    orchestrator,
                    user_id,
                    session_id,
                    seq_no=latest.sequence_no,
                    sender_role=latest.sender_role,
                    content_redacted=latest.content_redacted,
                    window_size=event.window_size,
                )
    except WebSocketDisconnect:
        return
    finally:
        manager.unregister_connection(state, websocket)
