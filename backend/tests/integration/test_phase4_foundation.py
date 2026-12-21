"""Phase 4 Backend Foundation integration, auth, pagination, limits, and DB-failure tests."""

import time
from uuid import UUID, uuid4

import jwt
from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.db.repository import get_in_memory_repository, get_repository, get_ws_repository
from app.main import create_app
from tests.conftest import TEST_JWT_SECRET


def _mint_custom_jwt(
    user_id: UUID,
    *,
    secret: str = TEST_JWT_SECRET,
    aud: str = "authenticated",
    iss: str | None = "https://sentinel-test.supabase.co/auth/v1",
    exp_offset: int = 300,
) -> str:
    payload: dict[str, object] = {
        "sub": str(user_id),
        "aud": aud,
        "exp": int(time.time()) + exp_offset,
        "app_metadata": {"role": "user"},
    }
    if iss is not None:
        payload["iss"] = iss
    return jwt.encode(payload, secret, algorithm="HS256")


def test_root_health_and_ready_endpoints(client: TestClient) -> None:
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    ready = client.get("/ready")
    assert ready.status_code == 200
    assert ready.json()["status"] == "ready"
    assert ready.json()["database"] == "ok"


def test_ready_returns_503_on_database_failure(test_settings: Settings) -> None:
    class _BrokenRepo:
        def ping_health(self) -> bool:
            raise ConnectionError("Simulated PostgreSQL outage")

    app = create_app(test_settings)
    app.dependency_overrides[get_settings] = lambda: test_settings
    app.dependency_overrides[get_ws_repository] = lambda: _BrokenRepo()

    with TestClient(app) as tc:
        res = tc.get("/ready")
        assert res.status_code == 503
        assert res.json()["status"] == "not_ready"
        assert res.json()["database"] == "unavailable"


def test_jwt_issuer_audience_signature_and_expiry_validation() -> None:
    issuer = "https://sentinel-test.supabase.co/auth/v1"
    settings = Settings(
        app_env="test",
        data_backend="memory",
        supabase_jwt_secret=TEST_JWT_SECRET,
        supabase_jwt_audience="authenticated",
        supabase_jwt_issuer=issuer,
    )
    app = create_app(settings)
    app.dependency_overrides[get_settings] = lambda: settings
    uid = uuid4()

    with TestClient(app) as tc:
        # Valid token succeeds
        valid = _mint_custom_jwt(uid, iss=issuer)
        assert (
            tc.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {valid}"}).status_code
            == 200
        )

        # Wrong signature fails
        bad_sig = _mint_custom_jwt(uid, secret="wrong-secret-key-32-bytes-minimum!", iss=issuer)
        assert (
            tc.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {bad_sig}"}).status_code
            == 401
        )

        # Wrong issuer fails
        bad_iss = _mint_custom_jwt(uid, iss="https://evil.example.com/auth/v1")
        assert (
            tc.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {bad_iss}"}).status_code
            == 401
        )

        # Wrong audience fails
        bad_aud = _mint_custom_jwt(uid, aud="wrong-audience", iss=issuer)
        assert (
            tc.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {bad_aud}"}).status_code
            == 401
        )

        # Expired token fails
        expired = _mint_custom_jwt(uid, exp_offset=-30, iss=issuer)
        assert (
            tc.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {expired}"}).status_code
            == 401
        )


def test_profile_endpoints_and_spoof_rejection(
    client: TestClient,
    user_a_id: UUID,
    user_a_headers: dict[str, str],
) -> None:
    me = client.get("/api/v1/auth/me", headers=user_a_headers)
    assert me.status_code == 200
    assert me.json()["id"] == str(user_a_id)
    assert me.json()["retention_days"] == 30

    # Updating allowed field succeeds
    upd = client.patch(
        "/api/v1/auth/me",
        headers=user_a_headers,
        json={"retention_days": 14, "ephemeral_default": True},
    )
    assert upd.status_code == 200
    assert upd.json()["retention_days"] == 14
    assert upd.json()["ephemeral_default"] is True

    # Attempting to inject role or user_id is rejected with 422
    spoof = client.patch(
        "/api/v1/auth/me",
        headers=user_a_headers,
        json={"role": "analyst_admin"},
    )
    assert spoof.status_code == 422


def test_conversations_and_messages_pagination(
    client: TestClient,
    user_a_headers: dict[str, str],
) -> None:
    conv_ids: list[str] = []
    for i in range(3):
        c = client.post(
            "/api/v1/conversations",
            headers=user_a_headers,
            json={"title": f"Thread {i}", "source_channel": "manual"},
        ).json()
        conv_ids.append(c["id"])

    page1 = client.get("/api/v1/conversations?limit=2&offset=0", headers=user_a_headers).json()
    page2 = client.get("/api/v1/conversations?limit=2&offset=2", headers=user_a_headers).json()
    assert page1["total"] == 3
    assert len(page1["items"]) == 2
    assert len(page2["items"]) == 1

    # Insert 3 messages and paginate GET /conversations/{id}/messages
    target = conv_ids[0]
    client.post(
        f"/api/v1/conversations/{target}/messages",
        headers=user_a_headers,
        json={
            "messages": [
                {"sender_role": "counterparty", "content": "Msg 1"},
                {"sender_role": "user", "content": "Msg 2"},
                {"sender_role": "counterparty", "content": "Msg 3"},
            ],
            "run_analysis": False,
        },
    )
    m_page = client.get(
        f"/api/v1/conversations/{target}/messages?limit=2&offset=1",
        headers=user_a_headers,
    )
    assert m_page.status_code == 200
    body = m_page.json()
    assert body["total"] == 3
    assert len(body["items"]) == 2
    assert body["items"][0]["sequence_no"] == 2
    assert body["items"][1]["sequence_no"] == 3


def test_analyse_history_analysis_lookup_and_dashboard_stats_isolation(
    client: TestClient,
    user_a_headers: dict[str, str],
    user_b_headers: dict[str, str],
) -> None:
    conv_id = client.post(
        "/api/v1/conversations",
        headers=user_a_headers,
        json={
            "title": "UPI Fraud Attempt",
            "source_channel": "manual",
            "messages": [
                {
                    "sender_role": "counterparty",
                    "content": (
                        "Scan this QR code and enter your UPI PIN to receive Rs 5000 refund."
                    ),
                }
            ],
        },
    ).json()["id"]

    # POST /api/v1/analyse on owned conversation
    analyse_res = client.post(
        "/api/v1/analyse",
        headers=user_a_headers,
        json={"conversation_id": conv_id},
    )
    assert analyse_res.status_code == 200
    assessment = analyse_res.json()
    analysis_id = assessment["assessment_id"]
    assert assessment["severity"] == "CRITICAL"

    # GET /api/v1/analyses/{id} succeeds for User A, 404 for User B
    assert client.get(f"/api/v1/analyses/{analysis_id}", headers=user_a_headers).status_code == 200
    assert client.get(f"/api/v1/analyses/{analysis_id}", headers=user_b_headers).status_code == 404

    # GET /api/v1/history returns 1 item for User A, 0 for User B
    hist_a = client.get("/api/v1/history", headers=user_a_headers).json()
    hist_b = client.get("/api/v1/history", headers=user_b_headers).json()
    assert hist_a["total"] == 1
    assert hist_b["total"] == 0

    # GET /api/v1/dashboard/stats reflects User A only
    stats_a = client.get("/api/v1/dashboard/stats", headers=user_a_headers).json()
    stats_b = client.get("/api/v1/dashboard/stats", headers=user_b_headers).json()
    assert stats_a["total_conversations"] == 1
    assert stats_a["total_messages"] == 1
    assert stats_a["total_analyses"] == 1
    assert stats_a["open_alerts"] == 1
    assert stats_a["high_risk_conversations"] == 1
    assert stats_a["severity_breakdown"]["CRITICAL"] == 1
    assert stats_b["total_conversations"] == 0
    assert stats_b["total_analyses"] == 0


def test_request_size_limit_returns_413() -> None:
    tiny_settings = Settings(
        app_env="test",
        data_backend="memory",
        supabase_jwt_secret=TEST_JWT_SECRET,
        max_request_body_bytes=1024,
    )
    app = create_app(tiny_settings)
    app.dependency_overrides[get_settings] = lambda: tiny_settings
    token = _mint_custom_jwt(uuid4(), iss=None)

    with TestClient(app) as tc:
        res = tc.post(
            "/api/v1/conversations",
            headers={"Authorization": f"Bearer {token}"},
            json={"title": "Big", "messages": [{"sender_role": "user", "content": "x" * 2048}]},
        )
        assert res.status_code == 413
        assert res.json()["error"]["code"] == "PAYLOAD_TOO_LARGE"


def test_database_error_returns_safe_envelope(
    test_settings: Settings,
    user_a_headers: dict[str, str],
) -> None:
    class _FailingRepo:
        def list_conversations(self, *_args: object, **_kwargs: object) -> list[object]:
            raise RuntimeError("psycopg: sensitive internal db connection string")

    app = create_app(test_settings)
    app.dependency_overrides[get_settings] = lambda: test_settings
    app.dependency_overrides[get_repository] = lambda: _FailingRepo()

    with TestClient(app, raise_server_exceptions=False) as tc:
        res = tc.get("/api/v1/conversations", headers=user_a_headers)
        assert res.status_code == 500
        body = res.json()
        assert body["error"]["code"] == "INTERNAL_SERVER_ERROR"
        assert "sensitive internal" not in body["error"]["message"]
        assert body["error"]["request_id"]

    get_in_memory_repository().reset()
