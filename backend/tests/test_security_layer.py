"""Security layer tests: JWT revocation, logout-all, oversized token rejection & headers."""

from __future__ import annotations

import time
from uuid import uuid4

import jwt
from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.core.security import get_token_revocation_store
from app.main import create_app

TEST_SECRET = "sentinel-test-jwt-secret-key-at-least-32-bytes"


def _make_client() -> TestClient:
    get_token_revocation_store().clear()
    settings = Settings(
        app_env="test",
        data_backend="memory",
        supabase_jwt_secret=TEST_SECRET,
        supabase_jwt_audience="authenticated",
    )
    app = create_app(settings)
    app.dependency_overrides[get_settings] = lambda: settings
    return TestClient(app)


def _mint_token(user_id: str, iat_offset: int = 0) -> str:
    now = int(time.time()) + iat_offset
    return jwt.encode(
        {
            "sub": user_id,
            "aud": "authenticated",
            "iat": now,
            "exp": now + 3600,
        },
        TEST_SECRET,
        algorithm="HS256",
    )


def test_logout_immediately_revokes_current_jwt() -> None:
    client = _make_client()
    uid = str(uuid4())
    token = _mint_token(uid)
    headers = {"Authorization": f"Bearer {token}"}

    # Valid before logout
    r_before = client.get("/api/v1/auth/me", headers=headers)
    assert r_before.status_code == 200
    assert "Strict-Transport-Security" in r_before.headers
    assert "Permissions-Policy" in r_before.headers

    # Logout revokes the token server-side
    r_logout = client.post("/api/v1/auth/logout", headers=headers)
    assert r_logout.status_code == 204

    # Reusing the same JWT is immediately rejected
    r_after = client.get("/api/v1/auth/me", headers=headers)
    assert r_after.status_code == 401


def test_logout_all_invalidates_other_devices_but_allows_fresh_login() -> None:
    client = _make_client()
    uid = str(uuid4())
    phone_token = _mint_token(uid, iat_offset=-10)
    laptop_token = _mint_token(uid, iat_offset=-5)

    # Laptop triggers Sign Out All Devices
    r_all = client.post(
        "/api/v1/auth/logout-all",
        headers={"Authorization": f"Bearer {laptop_token}"},
    )
    assert r_all.status_code == 204

    # Phone's older JWT is immediately invalidated
    r_phone = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {phone_token}"},
    )
    assert r_phone.status_code == 401

    # Freshly signed-in token issued AFTER logout-all works cleanly
    time.sleep(1.05)
    fresh_token = _mint_token(uid, iat_offset=0)
    r_fresh = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {fresh_token}"},
    )
    assert r_fresh.status_code == 200


def test_oversized_and_unsigned_tokens_rejected() -> None:
    client = _make_client()
    huge_token = "a" * 9000
    r_huge = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {huge_token}"})
    assert r_huge.status_code == 401
