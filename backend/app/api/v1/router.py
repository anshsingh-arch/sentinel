"""Version 1 API router aggregator."""

from fastapi import APIRouter

from app.api.v1.routes import alerts, analysis, auth, conversations, evidence, health, playbooks

api_v1_router = APIRouter()
api_v1_router.include_router(health.router)
api_v1_router.include_router(auth.router)
api_v1_router.include_router(conversations.router)
api_v1_router.include_router(analysis.router)
api_v1_router.include_router(alerts.router)
api_v1_router.include_router(evidence.router)
api_v1_router.include_router(playbooks.router)
