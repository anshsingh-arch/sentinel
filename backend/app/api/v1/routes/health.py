"""Health and readiness probe route."""

from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.schemas.common import HealthResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
async def health_check(settings: Settings = Depends(get_settings)) -> HealthResponse:
    """Return service liveness and active provider configuration (non-sensitive)."""
    return HealthResponse(
        status="ok",
        environment=settings.app_env,
        data_backend=settings.data_backend,
        llm_provider=settings.llm_provider,
        hf_provider_mode=settings.hf_provider_mode,
    )
