"""Supabase JWT verification (JWKS / HS256), token revocation, RBAC, and WS tickets."""

import hashlib
import secrets
import time
from dataclasses import dataclass
from functools import lru_cache
from typing import Any, Literal
from uuid import UUID

import jwt
from fastapi import Depends, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import InvalidTokenError, PyJWKClient
from pydantic import BaseModel

from app.core.config import Settings, get_settings
from app.core.exceptions import SentinelAPIError

_bearer_scheme = HTTPBearer(auto_error=False)
MAX_JWT_BYTES = 8192


class TokenRevocationStore:
    """In-memory server-side JWT revocation store for immediate logout & sign-out-all."""

    def __init__(self) -> None:
        self._revoked_hashes: dict[str, float] = {}
        self._user_revoked_before: dict[UUID, float] = {}

    @staticmethod
    def _token_hash(token: str) -> str:
        return hashlib.sha256(token.encode("utf-8")).hexdigest()

    def revoke_token(self, token: str, ttl_seconds: int = 86_400) -> None:
        self._prune()
        self._revoked_hashes[self._token_hash(token)] = time.time() + max(60, ttl_seconds)

    def revoke_all_for_user(self, user_id: UUID) -> float:
        now = time.time()
        self._user_revoked_before[user_id] = now
        return now

    def is_revoked(self, token: str, user_id: UUID, iat: float | None) -> bool:
        self._prune()
        if self._token_hash(token) in self._revoked_hashes:
            return True
        revoked_before = self._user_revoked_before.get(user_id)
        return revoked_before is not None and (iat is None or iat <= revoked_before)

    def clear(self) -> None:
        self._revoked_hashes.clear()
        self._user_revoked_before.clear()

    def _prune(self) -> None:
        now = time.time()
        expired = [k for k, exp in self._revoked_hashes.items() if exp < now]
        for key in expired:
            self._revoked_hashes.pop(key, None)


_token_revocation_store = TokenRevocationStore()


def get_token_revocation_store() -> TokenRevocationStore:
    return _token_revocation_store


class AuthenticatedUser(BaseModel):
    """Verified identity extracted from a Supabase JWT."""

    user_id: UUID
    role: Literal["user", "analyst_admin"] = "user"
    access_token: str


class JWTVerifier:
    """Verifies Supabase-issued JWTs via JWKS (RS256/ES256) or configured HS256 secret."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._jwks_client: PyJWKClient | None = None
        if settings.effective_jwks_url:
            self._jwks_client = PyJWKClient(settings.effective_jwks_url, cache_keys=True)

    def verify(self, token: str) -> AuthenticatedUser:
        """Decode and validate a Bearer JWT; never trusts user_metadata for roles."""
        if len(token.encode("utf-8")) > MAX_JWT_BYTES:
            raise SentinelAPIError(
                code="AUTH_INVALID_TOKEN",
                message="Authentication token exceeds maximum allowed size.",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )
        try:
            header = jwt.get_unverified_header(token)
            alg = str(header.get("alg", ""))
            payload: dict[str, Any]

            decode_kwargs: dict[str, Any] = {
                "audience": self._settings.supabase_jwt_audience,
                "options": {"require": ["exp", "sub"]},
            }
            if self._settings.effective_jwt_issuer:
                decode_kwargs["issuer"] = self._settings.effective_jwt_issuer

            if alg in ("RS256", "ES256") and self._jwks_client is not None:
                signing_key = self._jwks_client.get_signing_key_from_jwt(token)
                payload = jwt.decode(
                    token,
                    signing_key.key,
                    algorithms=[alg],
                    **decode_kwargs,
                )
            elif alg == "HS256" and self._settings.supabase_jwt_secret:
                payload = jwt.decode(
                    token,
                    self._settings.supabase_jwt_secret,
                    algorithms=["HS256"],
                    **decode_kwargs,
                )
            else:
                raise SentinelAPIError(
                    code="AUTH_UNSUPPORTED_ALG",
                    message="Token signing algorithm is not supported or verifier is unconfigured.",
                    status_code=status.HTTP_401_UNAUTHORIZED,
                )
        except SentinelAPIError:
            raise
        except InvalidTokenError as exc:
            raise SentinelAPIError(
                code="AUTH_INVALID_TOKEN",
                message="Invalid or expired authentication token.",
                status_code=status.HTTP_401_UNAUTHORIZED,
            ) from exc

        sub = payload.get("sub")
        if not sub:
            raise SentinelAPIError(
                code="AUTH_MISSING_SUBJECT",
                message="Authentication token is missing subject claim.",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )

        try:
            user_id = UUID(str(sub))
        except ValueError as exc:
            raise SentinelAPIError(
                code="AUTH_INVALID_SUBJECT",
                message="Authentication subject is not a valid UUID.",
                status_code=status.HTTP_401_UNAUTHORIZED,
            ) from exc

        # Reject tokens explicitly revoked via /auth/logout or /auth/logout-all
        raw_iat = payload.get("iat")
        iat_val = float(raw_iat) if isinstance(raw_iat, (int, float)) else None
        if _token_revocation_store.is_revoked(token, user_id, iat_val):
            raise SentinelAPIError(
                code="AUTH_TOKEN_REVOKED",
                message="This session has been signed out. Please sign in again.",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )

        # Strictly read role from app_metadata (server-controlled), NEVER user_metadata.
        app_metadata = payload.get("app_metadata")
        raw_role = app_metadata.get("role") if isinstance(app_metadata, dict) else None
        role: Literal["user", "analyst_admin"] = (
            "analyst_admin" if raw_role == "analyst_admin" else "user"
        )

        return AuthenticatedUser(user_id=user_id, role=role, access_token=token)


@dataclass(frozen=True)
class WSTicketRecord:
    user_id: UUID
    conversation_id: UUID
    expires_at: float


class WSTicketStore:
    """Single-use, short-TTL opaque WebSocket tickets to keep JWTs out of URLs."""

    def __init__(self, ttl_seconds: int = 30) -> None:
        self._ttl_seconds = ttl_seconds
        self._tickets: dict[str, WSTicketRecord] = {}

    def issue(self, user_id: UUID, conversation_id: UUID) -> tuple[str, int]:
        self._prune_expired()
        ticket = secrets.token_urlsafe(32)
        self._tickets[ticket] = WSTicketRecord(
            user_id=user_id,
            conversation_id=conversation_id,
            expires_at=time.monotonic() + self._ttl_seconds,
        )
        return ticket, self._ttl_seconds

    def consume(self, ticket: str, conversation_id: UUID) -> UUID | None:
        self._prune_expired()
        record = self._tickets.pop(ticket, None)
        if record is None:
            return None
        if record.expires_at < time.monotonic():
            return None
        if record.conversation_id != conversation_id:
            return None
        return record.user_id

    def _prune_expired(self) -> None:
        now = time.monotonic()
        expired = [k for k, v in self._tickets.items() if v.expires_at < now]
        for key in expired:
            self._tickets.pop(key, None)


_ws_ticket_store = WSTicketStore()


def get_ws_ticket_store() -> WSTicketStore:
    return _ws_ticket_store


@lru_cache(maxsize=8)
def _cached_jwt_verifier(
    jwks_url: str, jwt_secret: str, audience: str, issuer: str
) -> JWTVerifier:
    settings = Settings(
        supabase_jwks_url=jwks_url,
        supabase_jwt_secret=jwt_secret,
        supabase_jwt_audience=audience,
        supabase_jwt_issuer=issuer,
    )
    return JWTVerifier(settings)


def get_jwt_verifier(settings: Settings = Depends(get_settings)) -> JWTVerifier:
    return _cached_jwt_verifier(
        settings.effective_jwks_url,
        settings.supabase_jwt_secret,
        settings.supabase_jwt_audience,
        settings.effective_jwt_issuer,
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    verifier: JWTVerifier = Depends(get_jwt_verifier),
) -> AuthenticatedUser:
    """Extract and verify Bearer JWT from Authorization header."""
    if credentials is None or not credentials.credentials:
        raise SentinelAPIError(
            code="AUTH_REQUIRED",
            message="Missing Authorization Bearer token.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )
    return verifier.verify(credentials.credentials)


def require_admin(user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
    """Ensure the authenticated caller holds the analyst_admin role."""
    if user.role != "analyst_admin":
        raise SentinelAPIError(
            code="FORBIDDEN",
            message="Administrator privileges are required for this action.",
            status_code=status.HTTP_403_FORBIDDEN,
        )
    return user
