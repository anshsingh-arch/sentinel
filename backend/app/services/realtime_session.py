"""Phase 9 Real-Time Session Manager: lifecycle, deduplication, incremental cache, rate limits."""

from __future__ import annotations

import contextlib
import time
from collections import deque
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from fastapi import WebSocket
from pydantic import BaseModel, Field

from app.ai.detectors.base import HeuristicHit
from app.ai.heuristics import evaluate_heuristics
from app.ai.multiturn.stage_classifier import classify_turn_stage
from app.ai.preprocessor import preprocess_text
from app.ai.risk_scorer import compute_risk_assessment
from app.core.exceptions import SentinelAPIError
from app.core.security import WSTicketStore
from app.db.repository import SentinelRepository
from app.schemas.common import Severity
from app.schemas.conversation import (
    ConversationCreate,
    MessageItem,
    RiskAssessmentResult,
)
from app.schemas.multiturn import ConversationStage

SessionStatus = Literal["active", "ended"]


class SessionCreateRequest(BaseModel):
    title: str = Field(default="Live Analysis Session", min_length=1, max_length=200)


class SessionDetailResponse(BaseModel):
    session_id: UUID
    title: str
    status: SessionStatus
    message_count: int
    latest_risk_score: int = Field(default=0, ge=0, le=100)
    latest_severity: Severity = "LOW"
    current_stage: ConversationStage = "benign_interaction"
    active_connections: int = 0
    messages: list[MessageItem] = Field(default_factory=list)
    latest_assessment: RiskAssessmentResult | None = None
    ws_path: str
    ticket: str | None = None
    ticket_expires_in_seconds: int | None = None
    created_at: datetime
    updated_at: datetime


@dataclass
class RealtimeSessionState:
    """In-memory incremental state for an active real-time conversation session."""

    session_id: UUID
    user_id: UUID
    status: SessionStatus = "active"
    seen_client_msg_ids: dict[str, int] = field(default_factory=dict)  # client_msg_id -> seq_no
    cached_hits_by_seq: dict[int, list[HeuristicHit]] = field(default_factory=dict)
    last_risk_score: int = 0
    last_severity: Severity = "LOW"
    last_stage: ConversationStage = "benign_interaction"
    connections: set[WebSocket] = field(default_factory=set)
    msg_timestamps: deque[float] = field(default_factory=deque)

    def check_rate_limit(self, *, max_per_minute: int = 60) -> bool:
        now = time.monotonic()
        cutoff = now - 60.0
        while self.msg_timestamps and self.msg_timestamps[0] < cutoff:
            self.msg_timestamps.popleft()
        if len(self.msg_timestamps) >= max_per_minute:
            return False
        self.msg_timestamps.append(now)
        return True

    def record_incremental_message(
        self,
        seq_no: int,
        sender_role: str,
        redacted_content: str,
    ) -> tuple[list[HeuristicHit], ConversationStage, list[str], int]:
        """Run Stage 1 detectors ONLY on the newly arrived message and merge with cached hits."""
        normalized = preprocess_text(redacted_content).normalized
        new_turn_hits = evaluate_heuristics([(seq_no, sender_role, normalized)])
        self.cached_hits_by_seq[seq_no] = new_turn_hits

        cumulative_hits = [
            hit for seq in sorted(self.cached_hits_by_seq) for hit in self.cached_hits_by_seq[seq]
        ]
        stage = classify_turn_stage(
            new_turn_hits,
            cumulative_hits,
            sequence_no=seq_no,
            text=normalized,
        )
        psych_tactics = sorted({h.prescam_tactic for h in cumulative_hits if h.prescam_tactic})
        provisional = compute_risk_assessment(
            cumulative_hits,
            up_to_sequence_no=seq_no,
            conversation_id=self.session_id,
            previous_overall_score=self.last_risk_score if seq_no > 1 else None,
        )
        return new_turn_hits, stage, psych_tactics, provisional.overall_score


class RealtimeSessionManager:
    """Coordinates session lifecycle, multi-connection broadcast, and cleanup."""

    def __init__(self) -> None:
        self._sessions: dict[UUID, RealtimeSessionState] = {}

    def create_session(
        self,
        repo: SentinelRepository,
        ticket_store: WSTicketStore,
        user_id: UUID,
        title: str,
    ) -> SessionDetailResponse:
        detail = repo.create_conversation(
            user_id,
            ConversationCreate(title=title, source_channel="live_ws"),
        )
        state = RealtimeSessionState(session_id=detail.id, user_id=user_id)
        self._sessions[detail.id] = state
        ticket, ttl = ticket_store.issue(user_id, detail.id)
        return self._to_response(detail, state, ticket=ticket, ttl=ttl)

    def get_or_load_state(
        self,
        repo: SentinelRepository,
        user_id: UUID,
        session_id: UUID,
    ) -> tuple[Any, RealtimeSessionState]:
        detail = repo.get_conversation(user_id, session_id)
        state = self._sessions.get(session_id)
        if state is None:
            state = RealtimeSessionState(
                session_id=session_id,
                user_id=user_id,
                last_risk_score=detail.latest_risk_score,
                last_severity=detail.latest_severity,
            )
            # Hydrate client_msg_id dedup set & cached hits from persisted messages once
            for msg in detail.messages:
                normalized = preprocess_text(msg.content_redacted).normalized
                state.cached_hits_by_seq[msg.sequence_no] = evaluate_heuristics(
                    [(msg.sequence_no, msg.sender_role, normalized)]
                )
            self._sessions[session_id] = state
        return detail, state

    def get_session(
        self,
        repo: SentinelRepository,
        user_id: UUID,
        session_id: UUID,
    ) -> SessionDetailResponse:
        detail, state = self.get_or_load_state(repo, user_id, session_id)
        return self._to_response(detail, state)

    def resume_session(
        self,
        repo: SentinelRepository,
        ticket_store: WSTicketStore,
        user_id: UUID,
        session_id: UUID,
    ) -> SessionDetailResponse:
        detail, state = self.get_or_load_state(repo, user_id, session_id)
        if state.status == "ended":
            raise SentinelAPIError(
                code="SESSION_ENDED",
                message="This session has already ended. Create a new session to continue.",
                status_code=409,
            )
        ticket, ttl = ticket_store.issue(user_id, session_id)
        return self._to_response(detail, state, ticket=ticket, ttl=ttl)

    async def end_session(
        self,
        repo: SentinelRepository,
        user_id: UUID,
        session_id: UUID,
    ) -> SessionDetailResponse:
        detail, state = self.get_or_load_state(repo, user_id, session_id)
        state.status = "ended"
        await self._close_all_connections(state, code=1000, reason="Session ended by user")
        return self._to_response(detail, state)

    async def delete_session(
        self,
        repo: SentinelRepository,
        user_id: UUID,
        session_id: UUID,
    ) -> None:
        # Verify ownership before deleting
        repo.get_conversation(user_id, session_id)
        state = self._sessions.pop(session_id, None)
        if state is not None:
            state.status = "ended"
            await self._close_all_connections(state, code=1000, reason="Session deleted by user")
        repo.delete_conversation(user_id, session_id)

    def register_connection(self, state: RealtimeSessionState, ws: WebSocket) -> None:
        state.connections.add(ws)

    def unregister_connection(self, state: RealtimeSessionState, ws: WebSocket) -> None:
        state.connections.discard(ws)

    async def broadcast(self, state: RealtimeSessionState, payload: dict[str, Any]) -> None:
        """Send an event to every active WebSocket connected to this session."""
        dead: list[WebSocket] = []
        for conn in list(state.connections):
            try:
                await conn.send_json(payload)
            except Exception:
                dead.append(conn)
        for conn in dead:
            state.connections.discard(conn)

    async def _close_all_connections(
        self, state: RealtimeSessionState, *, code: int, reason: str
    ) -> None:
        for conn in list(state.connections):
            with contextlib.suppress(Exception):
                await conn.close(code=code, reason=reason)
        state.connections.clear()

    def reset(self) -> None:
        self._sessions.clear()

    @staticmethod
    def _to_response(
        detail: Any,
        state: RealtimeSessionState,
        *,
        ticket: str | None = None,
        ttl: int | None = None,
    ) -> SessionDetailResponse:
        return SessionDetailResponse(
            session_id=detail.id,
            title=detail.title,
            status=state.status,
            message_count=detail.message_count,
            latest_risk_score=detail.latest_risk_score,
            latest_severity=detail.latest_severity,
            current_stage=state.last_stage,
            active_connections=len(state.connections),
            messages=detail.messages,
            latest_assessment=detail.latest_assessment,
            ws_path=f"/ws/v1/sessions/{detail.id}",
            ticket=ticket,
            ticket_expires_in_seconds=ttl,
            created_at=detail.created_at,
            updated_at=detail.updated_at,
        )


_SESSION_MANAGER = RealtimeSessionManager()


def get_realtime_session_manager() -> RealtimeSessionManager:
    """FastAPI dependency returning the process-wide RealtimeSessionManager."""
    return _SESSION_MANAGER
