"""Privacy-safe visitor and active-user tracking service (memory + Supabase)."""

from __future__ import annotations

import hashlib
import logging
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Literal

import httpx

from app.core.config import Settings

logger = logging.getLogger("sentinel.metrics")

PlatformType = Literal["web", "mobile"]
EventType = Literal["visit", "signup"]


@dataclass
class _VisitorRecord:
    visitor_id: str
    platform: PlatformType
    is_active_user: bool
    user_hash: str | None
    visit_count: int
    first_seen_at: str
    last_seen_at: str


@dataclass
class TrackResult:
    is_new_visitor: bool
    became_active_user: bool
    summary: dict[str, int]


class UsageMetricsService:
    """Tracks unique visitors and active signed-up users across Web and Mobile."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._memory_store: dict[str, _VisitorRecord] = {}

    @property
    def _use_supabase(self) -> bool:
        return (
            self._settings.data_backend == "supabase"
            and bool(self._settings.supabase_url)
            and bool(self._settings.supabase_service_role_key)
        )

    @staticmethod
    def _hash_user(user_id: str | None) -> str | None:
        if not user_id or not user_id.strip():
            return None
        return hashlib.sha256(user_id.strip().lower().encode("utf-8")).hexdigest()[:32]

    def _summarize_rows(self, rows: Sequence[Mapping[str, object]]) -> dict[str, int]:
        web_visitors = 0
        mobile_visitors = 0
        web_active = 0
        mobile_active = 0

        for row in rows:
            plat = row.get("platform")
            active = bool(row.get("is_active_user"))
            if plat == "web":
                web_visitors += 1
                if active:
                    web_active += 1
            elif plat == "mobile":
                mobile_visitors += 1
                if active:
                    mobile_active += 1

        return {
            "total_visitors": web_visitors + mobile_visitors,
            "web_visitors": web_visitors,
            "mobile_visitors": mobile_visitors,
            "active_users": web_active + mobile_active,
            "web_active_users": web_active,
            "mobile_active_users": mobile_active,
        }

    def _supabase_headers(self) -> dict[str, str]:
        key = self._settings.supabase_service_role_key
        return {
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        }

    async def get_summary(self) -> dict[str, int]:
        """Return live aggregate visitor & active-user counts."""
        if not self._use_supabase:
            rows = [
                {"platform": r.platform, "is_active_user": r.is_active_user}
                for r in self._memory_store.values()
            ]
            return self._summarize_rows(rows)

        url = f"{self._settings.supabase_url.rstrip('/')}/rest/v1/usage_visitors"
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.get(
                    url,
                    headers=self._supabase_headers(),
                    params={"select": "platform,is_active_user"},
                )
                if resp.status_code == 200:
                    data = resp.json()
                    if isinstance(data, list):
                        return self._summarize_rows(data)
        except Exception as exc:  # noqa: BLE001
            logger.warning("Failed to fetch Supabase usage summary: %s", type(exc).__name__)
        return {
            "total_visitors": 0,
            "web_visitors": 0,
            "mobile_visitors": 0,
            "active_users": 0,
            "web_active_users": 0,
            "mobile_active_users": 0,
        }

    async def track(
        self,
        *,
        visitor_id: str,
        platform: PlatformType,
        event: EventType,
        user_id: str | None = None,
    ) -> TrackResult:
        """Record a visit or active-user signup and return whether a notification should fire."""
        now_iso = datetime.now(UTC).isoformat()
        clean_id = visitor_id.strip()[:120]
        user_hash = self._hash_user(user_id)
        mark_active = event == "signup"

        if not self._use_supabase:
            existing = self._memory_store.get(clean_id)
            if existing is None:
                self._memory_store[clean_id] = _VisitorRecord(
                    visitor_id=clean_id,
                    platform=platform,
                    is_active_user=mark_active,
                    user_hash=user_hash,
                    visit_count=1,
                    first_seen_at=now_iso,
                    last_seen_at=now_iso,
                )
                summary = await self.get_summary()
                return TrackResult(
                    is_new_visitor=True,
                    became_active_user=mark_active,
                    summary=summary,
                )

            became_active = mark_active and not existing.is_active_user
            existing.visit_count += 1
            existing.last_seen_at = now_iso
            if mark_active:
                existing.is_active_user = True
            if user_hash:
                existing.user_hash = user_hash
            summary = await self.get_summary()
            return TrackResult(
                is_new_visitor=False,
                became_active_user=became_active,
                summary=summary,
            )

        # Supabase PostgreSQL path via PostgREST service-role API
        base_url = f"{self._settings.supabase_url.rstrip('/')}/rest/v1/usage_visitors"
        headers = self._supabase_headers()
        is_new_visitor = False
        became_active = False

        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                get_resp = await client.get(
                    base_url,
                    headers=headers,
                    params={
                        "visitor_id": f"eq.{clean_id}",
                        "select": "visitor_id,is_active_user,visit_count",
                    },
                )
                rows = get_resp.json() if get_resp.status_code == 200 else []
                if not rows:
                    is_new_visitor = True
                    became_active = mark_active
                    await client.post(
                        base_url,
                        headers=headers,
                        json={
                            "visitor_id": clean_id,
                            "platform": platform,
                            "is_active_user": mark_active,
                            "user_hash": user_hash,
                            "visit_count": 1,
                            "first_seen_at": now_iso,
                            "last_seen_at": now_iso,
                        },
                    )
                else:
                    row = rows[0]
                    was_active = bool(row.get("is_active_user"))
                    became_active = mark_active and not was_active
                    patch_body: dict[str, object] = {
                        "visit_count": int(row.get("visit_count", 1)) + 1,
                        "last_seen_at": now_iso,
                    }
                    if mark_active:
                        patch_body["is_active_user"] = True
                    if user_hash:
                        patch_body["user_hash"] = user_hash
                    await client.patch(
                        base_url,
                        headers=headers,
                        params={"visitor_id": f"eq.{clean_id}"},
                        json=patch_body,
                    )
        except Exception as exc:  # noqa: BLE001
            logger.warning("Failed to record Supabase usage metric: %s", type(exc).__name__)

        summary = await self.get_summary()
        return TrackResult(
            is_new_visitor=is_new_visitor,
            became_active_user=became_active,
            summary=summary,
        )
