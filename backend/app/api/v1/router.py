"""Version 1 API router aggregator."""

from fastapi import APIRouter

from app.api.v1.routes import (
    alerts,
    analysis,
    auth,
    conversations,
    dashboard,
    evidence,
    health,
    history,
    knowledge,
    metrics,
    playbooks,
    screenshots,
    sessions,
)

api_v1_router = APIRouter()
api_v1_router.include_router(health.router)
api_v1_router.include_router(auth.router)
api_v1_router.include_router(conversations.router)
api_v1_router.include_router(analysis.router)
api_v1_router.include_router(history.router)
api_v1_router.include_router(dashboard.router)
api_v1_router.include_router(alerts.router)
api_v1_router.include_router(evidence.router)
api_v1_router.include_router(knowledge.router)
api_v1_router.include_router(metrics.router)
api_v1_router.include_router(playbooks.router)
api_v1_router.include_router(screenshots.router)
api_v1_router.include_router(sessions.router)
