"""Pytest fixtures for SENTINEL backend tests."""

import time
from collections.abc import Iterator
from uuid import UUID, uuid4

import jwt
import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.db.repository import get_in_memory_repository
from app.main import create_app
from app.services.realtime_session import get_realtime_session_manager

TEST_JWT_SECRET = "sentinel-unit-test-secret-key-32bytes-minimum!"


def mint_test_jwt(
    user_id: UUID,
    *,
    app_role: str = "user",
    user_metadata_role: str | None = None,
    exp_offset_seconds: int = 300,
) -> str:
    """Create a signed HS256 Supabase-shaped JWT for testing."""
    payload: dict[str, object] = {
        "sub": str(user_id),
        "aud": "authenticated",
        "exp": int(time.time()) + exp_offset_seconds,
        "app_metadata": {"role": app_role},
        "user_metadata": {"role": user_metadata_role} if user_metadata_role else {},
    }
    return jwt.encode(payload, TEST_JWT_SECRET, algorithm="HS256")


@pytest.fixture
def test_settings() -> Settings:
    return Settings(
        app_env="test",
        data_backend="memory",
        supabase_jwt_secret=TEST_JWT_SECRET,
        supabase_jwt_audience="authenticated",
        rate_limit_requests_per_minute=200,
    )


@pytest.fixture
def client(test_settings: Settings) -> Iterator[TestClient]:
    repo = get_in_memory_repository()
    repo.reset()
    get_realtime_session_manager().reset()
    app = create_app(test_settings)
    app.dependency_overrides[get_settings] = lambda: test_settings
    with TestClient(app) as test_client:
        yield test_client
    repo.reset()
    get_realtime_session_manager().reset()


@pytest.fixture
def user_a_id() -> UUID:
    return uuid4()


@pytest.fixture
def user_b_id() -> UUID:
    return uuid4()


@pytest.fixture
def admin_id() -> UUID:
    return uuid4()


@pytest.fixture
def user_a_headers(user_a_id: UUID) -> dict[str, str]:
    return {"Authorization": f"Bearer {mint_test_jwt(user_a_id)}"}


@pytest.fixture
def user_b_headers(user_b_id: UUID) -> dict[str, str]:
    return {"Authorization": f"Bearer {mint_test_jwt(user_b_id)}"}


@pytest.fixture
def admin_headers(admin_id: UUID) -> dict[str, str]:
    return {"Authorization": f"Bearer {mint_test_jwt(admin_id, app_role='analyst_admin')}"}
