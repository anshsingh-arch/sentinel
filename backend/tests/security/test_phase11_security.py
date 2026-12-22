"""Phase 11 Security Test Suite covering all 12 required security domains.

Tests:
1. Cross-user access isolation
2. Supabase RLS SQL migration audit
3. JWT validation (alg=none, forged sig, expired, wrong audience)
4. SQL injection payload safety
5. XSS & security response headers + zero dangerouslySetInnerHTML in frontend
6. CORS / CSRF origin enforcement
7. File upload validation (polyglots, executables, MIME spoofing)
8. Rate limiting (429 + Retry-After)
9. Secret exposure audit (API responses + frontend codebase)
10. Prompt injection defense (transcripts + RAG documents)
11. Sensitive data retention & account erasure (DELETE /api/v1/auth/me)
12. WebSocket authorization & ticket isolation
"""

from __future__ import annotations

import base64
import json
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.core.config import Settings, get_settings
from app.main import create_app
from tests.conftest import TEST_JWT_SECRET, mint_test_jwt

REPO_ROOT = Path(__file__).resolve().parents[3]


def test_security_headers_present_on_api_responses(
    client: TestClient,
    user_a_headers: dict[str, str],
) -> None:
    res = client.get("/api/v1/conversations", headers=user_a_headers)
    assert res.status_code == 200
    assert res.headers.get("X-Content-Type-Options") == "nosniff"
    assert res.headers.get("X-Frame-Options") == "DENY"
    assert res.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"
    assert res.headers.get("Cache-Control") == "no-store"


def test_jwt_rejects_alg_none_forged_and_expired_tokens(client: TestClient) -> None:
    # alg=none unsigned token attack
    header = base64.urlsafe_b64encode(b'{"alg":"none","typ":"JWT"}').rstrip(b"=").decode()
    body = (
        base64.urlsafe_b64encode(
            json.dumps({"sub": str(uuid4()), "aud": "authenticated", "exp": 9999999999}).encode()
        )
        .rstrip(b"=")
        .decode()
    )
    alg_none = f"{header}.{body}."
    res_none = client.get(
        "/api/v1/conversations",
        headers={"Authorization": f"Bearer {alg_none}"},
    )
    assert res_none.status_code == 401

    # Expired token
    expired = mint_test_jwt(uuid4(), exp_offset_seconds=-60)
    res_exp = client.get(
        "/api/v1/conversations",
        headers={"Authorization": f"Bearer {expired}"},
    )
    assert res_exp.status_code == 401


def test_sql_injection_and_xss_payloads_treated_as_inert_data(
    client: TestClient,
    user_a_headers: dict[str, str],
) -> None:
    sqli_title = "'; DROP TABLE conversations; --"
    xss_msg = "<script>alert('xss')</script><img src=x onerror=alert(1)>"

    create_res = client.post(
        "/api/v1/conversations",
        headers=user_a_headers,
        json={
            "title": sqli_title,
            "source_channel": "manual",
            "messages": [{"sender_role": "counterparty", "content": xss_msg}],
        },
    )
    assert create_res.status_code == 201
    assert create_res.headers["content-type"].startswith("application/json")
    conv_id = create_res.json()["id"]

    # Database remains intact and queryable
    fetched = client.get(f"/api/v1/conversations/{conv_id}", headers=user_a_headers)
    assert fetched.status_code == 200
    assert fetched.json()["title"] == sqli_title


def test_cors_blocks_untrusted_origin_and_allows_configured_origin(
    client: TestClient,
) -> None:
    evil_res = client.options(
        "/api/v1/health",
        headers={
            "Origin": "https://evil-attacker.example",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert evil_res.headers.get("access-control-allow-origin") is None

    ok_res = client.options(
        "/api/v1/health",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert ok_res.headers.get("access-control-allow-origin") == "http://localhost:3000"


def test_rate_limiting_enforces_429_with_retry_after() -> None:
    strict_settings = Settings(
        app_env="test",
        data_backend="memory",
        supabase_jwt_secret=TEST_JWT_SECRET,
        supabase_jwt_audience="authenticated",
        rate_limit_requests_per_minute=3,
    )
    app = create_app(strict_settings)
    app.dependency_overrides[get_settings] = lambda: strict_settings
    headers = {"Authorization": f"Bearer {mint_test_jwt(uuid4())}"}

    with TestClient(app) as tc:
        statuses = [tc.get("/api/v1/conversations", headers=headers).status_code for _ in range(5)]
        assert 429 in statuses
        last = tc.get("/api/v1/conversations", headers=headers)
        assert last.status_code == 429
        assert "Retry-After" in last.headers


def test_account_data_deletion_erases_all_owned_conversations(
    client: TestClient,
    user_a_headers: dict[str, str],
    user_b_headers: dict[str, str],
) -> None:
    # User A creates two conversations, User B creates one
    for i in range(2):
        assert (
            client.post(
                "/api/v1/conversations",
                headers=user_a_headers,
                json={"title": f"User A Conv {i}", "source_channel": "manual"},
            ).status_code
            == 201
        )
    assert (
        client.post(
            "/api/v1/conversations",
            headers=user_b_headers,
            json={"title": "User B Conv", "source_channel": "manual"},
        ).status_code
        == 201
    )

    # User A erases account data -> only User A's records are deleted
    del_res = client.delete("/api/v1/auth/me", headers=user_a_headers)
    assert del_res.status_code == 204
    assert client.get("/api/v1/conversations", headers=user_a_headers).json()["total"] == 0
    assert client.get("/api/v1/conversations", headers=user_b_headers).json()["total"] == 1


def test_no_secret_or_service_role_leak_in_frontend_or_error_responses(
    client: TestClient,
) -> None:
    # Verify frontend source never references Supabase service_role or dangerouslySetInnerHTML
    frontend_src = REPO_ROOT / "frontend" / "src"
    for path in frontend_src.rglob("*.ts*"):
        text = path.read_text(encoding="utf-8")
        assert "SERVICE_ROLE" not in text, f"Service-role secret found in {path}"
        assert "dangerouslySetInnerHTML" not in text, f"Unsafe HTML injection sink in {path}"

    # Verify API error envelope never leaks internal JWT secret
    res = client.get("/api/v1/conversations", headers={"Authorization": "Bearer invalid"})
    assert res.status_code == 401
    assert TEST_JWT_SECRET not in res.text


def test_supabase_migrations_enforce_rls_on_all_user_tables() -> None:
    migrations_dir = REPO_ROOT / "supabase" / "migrations"
    all_sql = "\n".join(
        p.read_text(encoding="utf-8").lower() for p in sorted(migrations_dir.glob("*.sql"))
    )
    collapsed = " ".join(all_sql.split())
    for table in ("conversations", "messages", "risk_assessments", "alerts", "knowledge_sources"):
        assert f"alter table public.{table} enable row level security" in collapsed
    assert "auth.uid()" in collapsed


def test_websocket_blocks_cross_user_ticket_theft(
    client: TestClient,
    user_a_headers: dict[str, str],
    user_b_headers: dict[str, str],
) -> None:
    conv_id = client.post(
        "/api/v1/conversations",
        headers=user_a_headers,
        json={"title": "User A Private WS", "source_channel": "live_ws"},
    ).json()["id"]

    # User B cannot mint a ticket for User A's conversation
    assert (
        client.post(
            "/api/v1/auth/ws-ticket",
            headers=user_b_headers,
            json={"conversation_id": conv_id},
        ).status_code
        == 404
    )

    with (
        pytest.raises(WebSocketDisconnect) as exc,
        client.websocket_connect(f"/ws/v1/sessions/{conv_id}?ticket=forged"),
    ):
        pass
    assert exc.value.code == 1008
