"""Sliding-window in-memory rate limiter middleware for FastAPI."""

import time
from collections import defaultdict, deque
from collections.abc import Awaitable, Callable

from fastapi import Request, Response, status
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp


class SlidingWindowRateLimiter:
    """Tracks per-key request timestamps inside a 60-second sliding window."""

    def __init__(self, max_requests: int, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._buckets: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str) -> tuple[bool, int, int]:
        """Return (allowed, remaining, retry_after_seconds)."""
        now = time.monotonic()
        cutoff = now - self.window_seconds
        bucket = self._buckets[key]
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()

        if len(bucket) >= self.max_requests:
            retry_after = max(1, int(self.window_seconds - (now - bucket[0])) + 1)
            return False, 0, retry_after

        bucket.append(now)
        remaining = max(0, self.max_requests - len(bucket))
        return True, remaining, 0

    def reset(self) -> None:
        """Clear all rate limit buckets (used in tests)."""
        self._buckets.clear()


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Apply sliding-window rate limits per client IP (with optional stricter per-path caps)."""

    def __init__(
        self,
        app: ASGIApp,
        limiter: SlidingWindowRateLimiter,
        route_limiters: list[tuple[frozenset[str], SlidingWindowRateLimiter]] | None = None,
    ) -> None:
        super().__init__(app)
        self.limiter = limiter
        self.route_limiters = route_limiters or []

    async def dispatch(
        self,
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        path = request.url.path
        if path.endswith("/health") or path.endswith("/ready"):
            return await call_next(request)

        client_host = request.client.host if request.client else "unknown"

        # Enforce stricter per-route burst/daily limits before the global cap.
        effective_limit = self.limiter.max_requests
        effective_remaining = self.limiter.max_requests
        for paths, route_limiter in self.route_limiters:
            if path in paths:
                r_allowed, r_remaining, r_retry = route_limiter.check(f"{client_host}:{path}")
                if not r_allowed:
                    return JSONResponse(
                        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                        headers={
                            "Retry-After": str(r_retry),
                            "X-RateLimit-Limit": str(route_limiter.max_requests),
                            "X-RateLimit-Remaining": "0",
                        },
                        content={
                            "error": {
                                "code": "RATE_LIMIT_EXCEEDED",
                                "message": (
                                    "Analysis rate limit reached. Please wait a moment "
                                    "before scanning another conversation."
                                ),
                            }
                        },
                    )
                if r_remaining < effective_remaining:
                    effective_limit = route_limiter.max_requests
                    effective_remaining = r_remaining

        allowed, remaining, retry_after = self.limiter.check(client_host)
        if not allowed:
            return JSONResponse(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                headers={
                    "Retry-After": str(retry_after),
                    "X-RateLimit-Limit": str(self.limiter.max_requests),
                    "X-RateLimit-Remaining": "0",
                },
                content={
                    "error": {
                        "code": "RATE_LIMIT_EXCEEDED",
                        "message": "Too many requests. Please slow down and try again.",
                    }
                },
            )

        if remaining < effective_remaining:
            effective_limit = self.limiter.max_requests
            effective_remaining = remaining

        response = await call_next(request)
        response.headers["X-RateLimit-Limit"] = str(effective_limit)
        response.headers["X-RateLimit-Remaining"] = str(effective_remaining)
        return response
