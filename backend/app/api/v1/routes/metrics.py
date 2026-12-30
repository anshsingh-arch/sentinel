"""Public privacy-safe visitor & active-user metrics endpoints."""

from __future__ import annotations

import time
from collections import deque
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, Request
from pydantic import BaseModel, Field

from app.core.config import Settings, get_settings
from app.services.email_notifier import send_usage_notification_email
from app.services.metrics_service import UsageMetricsService

router = APIRouter(prefix="/metrics", tags=["metrics"])

# Guard against email bombing: cap owner notifications to at most 20 emails per rolling hour.
_MAX_EMAILS_PER_HOUR = 20
_EMAIL_WINDOW_SECONDS = 3600.0


def _allow_notification_email(request: Request) -> bool:
    timestamps: deque[float] | None = getattr(request.app.state, "metric_email_timestamps", None)
    if timestamps is None:
        timestamps = deque()
        request.app.state.metric_email_timestamps = timestamps
    now = time.monotonic()
    while timestamps and now - timestamps[0] > _EMAIL_WINDOW_SECONDS:
        timestamps.popleft()
    if len(timestamps) >= _MAX_EMAILS_PER_HOUR:
        return False
    timestamps.append(now)
    return True


class TrackMetricRequest(BaseModel):
    visitor_id: str = Field(..., min_length=6, max_length=120)
    platform: Literal["web", "mobile"]
    event: Literal["visit", "signup"] = "visit"
    user_id: str | None = Field(default=None, max_length=160)


class MetricsSummaryResponse(BaseModel):
    total_visitors: int
    web_visitors: int
    mobile_visitors: int
    active_users: int
    web_active_users: int
    mobile_active_users: int


class TrackMetricResponse(BaseModel):
    recorded: bool
    is_new_visitor: bool
    became_active_user: bool
    summary: MetricsSummaryResponse


def _get_service(request: Request) -> tuple[UsageMetricsService, Settings]:
    settings: Settings = getattr(request.app.state, "settings", None) or get_settings()
    svc: UsageMetricsService | None = getattr(request.app.state, "usage_metrics_service", None)
    if svc is None:
        svc = UsageMetricsService(settings)
        request.app.state.usage_metrics_service = svc
    return svc, settings


@router.post("/track", response_model=TrackMetricResponse)
async def track_usage_metric(
    payload: TrackMetricRequest,
    background_tasks: BackgroundTasks,
    request: Request,
) -> TrackMetricResponse:
    """Record a unique web/mobile visitor or active-user signup and email owner on new arrivals."""
    svc, settings = _get_service(request)
    result = await svc.track(
        visitor_id=payload.visitor_id,
        platform=payload.platform,
        event=payload.event,
        user_id=payload.user_id,
    )

    if result.became_active_user and _allow_notification_email(request):
        background_tasks.add_task(
            send_usage_notification_email,
            settings,
            event_kind="new_active_user",
            platform=payload.platform,
            summary=result.summary,
        )
    elif result.is_new_visitor and _allow_notification_email(request):
        background_tasks.add_task(
            send_usage_notification_email,
            settings,
            event_kind="new_visitor",
            platform=payload.platform,
            summary=result.summary,
        )

    return TrackMetricResponse(
        recorded=True,
        is_new_visitor=result.is_new_visitor,
        became_active_user=result.became_active_user,
        summary=MetricsSummaryResponse(**result.summary),
    )


@router.get("/summary", response_model=MetricsSummaryResponse)
async def get_usage_summary(request: Request) -> MetricsSummaryResponse:
    """Return live aggregate visitor & active-user metrics across Web and Mobile."""
    svc, _ = _get_service(request)
    summary = await svc.get_summary()
    return MetricsSummaryResponse(**summary)
