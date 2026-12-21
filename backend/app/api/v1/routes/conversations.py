"""Conversation CRUD, message ingestion, assessment history, and report export routes."""

from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status

from app.core.security import AuthenticatedUser, get_current_user
from app.db.repository import SentinelRepository, get_repository
from app.schemas.common import Severity
from app.schemas.conversation import (
    AppendMessagesRequest,
    AppendMessagesResponse,
    ConversationCreate,
    ConversationDetail,
    IncidentReport,
    PaginatedConversations,
    RiskAssessmentResult,
)
from app.schemas.dashboard import PaginatedMessages
from app.schemas.multiturn import MultiTurnIntelligence
from app.services.analysis_orchestrator import (
    AnalysisOrchestrator,
    get_analysis_orchestrator,
)

router = APIRouter(prefix="/conversations", tags=["conversations"])


@router.post("", response_model=ConversationDetail, status_code=status.HTTP_201_CREATED)
async def create_conversation(
    payload: ConversationCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
) -> ConversationDetail:
    """Create a new conversation owned by the authenticated user."""
    return repo.create_conversation(user.user_id, payload)


@router.get("", response_model=PaginatedConversations)
async def list_conversations(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    min_severity: Severity | None = Query(default=None),
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
) -> PaginatedConversations:
    """List conversations belonging to the authenticated user with pagination."""
    items = repo.list_conversations(
        user.user_id, limit=limit, offset=offset, min_severity=min_severity
    )
    total = repo.count_conversations(user.user_id, min_severity=min_severity)
    return PaginatedConversations(items=items, total=total, limit=limit, offset=offset)


@router.get("/{conversation_id}", response_model=ConversationDetail)
async def get_conversation(
    conversation_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
) -> ConversationDetail:
    """Fetch a single owned conversation with messages and latest assessment."""
    return repo.get_conversation(user.user_id, conversation_id)


@router.delete("/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_conversation(
    conversation_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
) -> Response:
    """Hard-delete an owned conversation and its cascading records."""
    repo.delete_conversation(user.user_id, conversation_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{conversation_id}/messages", response_model=AppendMessagesResponse)
async def append_messages(
    conversation_id: UUID,
    payload: AppendMessagesRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
    orchestrator: AnalysisOrchestrator = Depends(get_analysis_orchestrator),
) -> AppendMessagesResponse:
    """Append messages to an owned conversation and optionally run risk analysis."""
    added = repo.append_messages(user.user_id, conversation_id, payload.messages)
    assessment: RiskAssessmentResult | None = None
    if payload.run_analysis:
        assessment, _alert = await orchestrator.analyze_conversation(
            repo, user.user_id, conversation_id
        )
    return AppendMessagesResponse(
        conversation_id=conversation_id,
        messages=added,
        assessment=assessment,
    )


@router.get("/{conversation_id}/messages", response_model=PaginatedMessages)
async def list_messages(
    conversation_id: UUID,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
) -> PaginatedMessages:
    """List paginated redacted messages for an owned conversation."""
    items, total = repo.list_messages(
        user.user_id, conversation_id, limit=limit, offset=offset
    )
    return PaginatedMessages(
        conversation_id=conversation_id,
        items=items,
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{conversation_id}/assessments", response_model=list[RiskAssessmentResult])
async def list_assessments(
    conversation_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
) -> list[RiskAssessmentResult]:
    """Return historical risk assessment snapshots for an owned conversation."""
    return repo.list_assessments(user.user_id, conversation_id)


@router.get("/{conversation_id}/timeline", response_model=MultiTurnIntelligence)
async def get_conversation_timeline(
    conversation_id: UUID,
    window_size: int = Query(default=50, ge=1, le=200),
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
    orchestrator: AnalysisOrchestrator = Depends(get_analysis_orchestrator),
) -> MultiTurnIntelligence:
    """Return causal multi-turn risk timeline, stage progression, and early warnings."""
    return orchestrator.compute_conversation_timeline(
        repo, user.user_id, conversation_id, window_size=window_size
    )


@router.get("/{conversation_id}/report", response_model=IncidentReport)
async def export_incident_report(
    conversation_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
) -> IncidentReport:
    """Export a redacted structured incident report for user records."""
    detail = repo.get_conversation(user.user_id, conversation_id)
    latest = detail.latest_assessment
    return IncidentReport(
        conversation_id=detail.id,
        title=detail.title,
        generated_at=datetime.now(UTC),
        latest_severity=detail.latest_severity,
        latest_risk_score=detail.latest_risk_score,
        summary_explanation=(
            latest.summary_explanation
            if latest
            else "No risk assessment has been completed for this conversation yet."
        ),
        recommended_actions=latest.recommended_actions if latest else [],
        detected_tactics=latest.detected_tactics if latest else [],
        transcript_redacted=detail.messages,
    )
