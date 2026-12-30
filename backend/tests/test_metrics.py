"""Tests for privacy-safe visitor & active-user metrics tracking and email notifications."""

from __future__ import annotations

from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


def _make_client() -> TestClient:
    settings = Settings(
        app_env="test",
        data_backend="memory",
        notify_email_to="owner@example.com",
    )
    return TestClient(create_app(settings))


def test_metrics_track_visitors_active_users_and_deduplication() -> None:
    client = _make_client()

    with patch(
        "app.api.v1.routes.metrics.send_usage_notification_email",
        new_callable=AsyncMock,
    ) as mock_email:
        # 1. First web visitor -> triggers new_visitor email
        r1 = client.post(
            "/api/v1/metrics/track",
            json={"visitor_id": "web-visitor-001", "platform": "web", "event": "visit"},
        )
        assert r1.status_code == 200
        body1 = r1.json()
        assert body1["is_new_visitor"] is True
        assert body1["became_active_user"] is False
        assert body1["summary"]["total_visitors"] == 1
        assert body1["summary"]["web_visitors"] == 1
        assert body1["summary"]["active_users"] == 0
        assert mock_email.call_count == 1

        # 2. Repeat visit from same web visitor -> no duplicate count, no spam email
        r2 = client.post(
            "/api/v1/metrics/track",
            json={"visitor_id": "web-visitor-001", "platform": "web", "event": "visit"},
        )
        assert r2.status_code == 200
        assert r2.json()["is_new_visitor"] is False
        assert r2.json()["summary"]["total_visitors"] == 1
        assert mock_email.call_count == 1

        # 3. Same visitor signs up -> promoted to active user, triggers new_active_user email
        r3 = client.post(
            "/api/v1/metrics/track",
            json={
                "visitor_id": "web-visitor-001",
                "platform": "web",
                "event": "signup",
                "user_id": "user-123",
            },
        )
        assert r3.status_code == 200
        body3 = r3.json()
        assert body3["became_active_user"] is True
        assert body3["summary"]["active_users"] == 1
        assert body3["summary"]["web_active_users"] == 1
        assert mock_email.call_count == 2

        # 4. New mobile visitor signs up immediately
        r4 = client.post(
            "/api/v1/metrics/track",
            json={
                "visitor_id": "mobile-device-001",
                "platform": "mobile",
                "event": "signup",
                "user_id": "mob-user-1",
            },
        )
        assert r4.status_code == 200
        body4 = r4.json()
        assert body4["summary"]["total_visitors"] == 2
        assert body4["summary"]["mobile_visitors"] == 1
        assert body4["summary"]["active_users"] == 2
        assert body4["summary"]["mobile_active_users"] == 1
        assert mock_email.call_count == 3

        # 5. Summary endpoint returns exact totals
        summary_resp = client.get("/api/v1/metrics/summary")
        assert summary_resp.status_code == 200
        assert summary_resp.json() == {
            "total_visitors": 2,
            "web_visitors": 1,
            "mobile_visitors": 1,
            "active_users": 2,
            "web_active_users": 1,
            "mobile_active_users": 1,
        }
