"""Analysis routes: POST /api/v1/analyse and POST /api/v1/analysis/ephemeral."""

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from app.core.abuse_guard import AbuseGuard
from app.core.security import AuthenticatedUser, get_current_user
from app.db.repository import SentinelRepository, get_repository
from app.schemas.conversation import MessageCreate, RiskAssessmentResult
from app.schemas.dashboard import AnalyseRequest
from app.services.analysis_orchestrator import (
    AnalysisOrchestrator,
    get_analysis_orchestrator,
)

router = APIRouter(tags=["analysis"])


class EphemeralAnalysisRequest(BaseModel):
    messages: list[MessageCreate] = Field(..., min_length=1, max_length=100)
    window_size: int = Field(default=10, ge=1, le=50)


@router.post("/analyse", response_model=RiskAssessmentResult)
async def analyse_conversation(
    request: Request,
    payload: AnalyseRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
    orchestrator: AnalysisOrchestrator = Depends(get_analysis_orchestrator),
) -> RiskAssessmentResult:
    """Run risk analysis on an owned conversation_id or an inline transcript."""
    if payload.messages:
        abuse_guard: AbuseGuard | None = getattr(request.app.state, "abuse_guard", None)
        if abuse_guard is not None:
            abuse_guard.check(str(user.user_id), [m.content for m in payload.messages])

    if payload.conversation_id is not None:
        if payload.messages:
            repo.append_messages(user.user_id, payload.conversation_id, payload.messages)
        assessment, _alert = await orchestrator.analyze_conversation(
            repo,
            user.user_id,
            payload.conversation_id,
            window_size=payload.window_size,
        )
        return assessment

    assert payload.messages is not None
    return await orchestrator.analyze_ephemeral(
        repo,
        payload.messages,
        window_size=payload.window_size,
    )


@router.post("/analysis/ephemeral", response_model=RiskAssessmentResult)
async def analyze_ephemeral(
    request: Request,
    payload: EphemeralAnalysisRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
    orchestrator: AnalysisOrchestrator = Depends(get_analysis_orchestrator),
) -> RiskAssessmentResult:
    """Analyze a conversation transcript in memory without persisting any data."""
    abuse_guard: AbuseGuard | None = getattr(request.app.state, "abuse_guard", None)
    if abuse_guard is not None:
        abuse_guard.check(str(user.user_id), [m.content for m in payload.messages])
    return await orchestrator.analyze_ephemeral(
        repo, payload.messages, window_size=payload.window_size
    )
