"""Analysis routes including zero-persistence Ephemeral Analysis Mode."""

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core.security import AuthenticatedUser, get_current_user
from app.db.repository import SentinelRepository, get_repository
from app.schemas.conversation import MessageCreate, RiskAssessmentResult
from app.services.analysis_orchestrator import (
    AnalysisOrchestrator,
    get_analysis_orchestrator,
)

router = APIRouter(prefix="/analysis", tags=["analysis"])


class EphemeralAnalysisRequest(BaseModel):
    messages: list[MessageCreate] = Field(..., min_length=1, max_length=100)
    window_size: int = Field(default=10, ge=1, le=50)


@router.post("/ephemeral", response_model=RiskAssessmentResult)
async def analyze_ephemeral(
    payload: EphemeralAnalysisRequest,
    _user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
    orchestrator: AnalysisOrchestrator = Depends(get_analysis_orchestrator),
) -> RiskAssessmentResult:
    """Analyze a conversation transcript in memory without persisting any data."""
    return await orchestrator.analyze_ephemeral(
        repo, payload.messages, window_size=payload.window_size
    )
