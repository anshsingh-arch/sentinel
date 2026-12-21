"""Structured HTTP access logging without sensitive conversation data or secrets."""

import logging
import time
from collections.abc import Awaitable, Callable

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware

logger = logging.getLogger("sentinel.http")


class RequestLoggingMiddleware(BaseHTTPMiddleware):
    """Log request method, path, status code, latency, and request_id (never bodies/tokens)."""

    async def dispatch(
        self,
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        start = time.perf_counter()
        response = await call_next(request)
        duration_ms = round((time.perf_counter() - start) * 1000.0, 2)
        req_id = getattr(request.state, "request_id", "-")
        logger.info(
            "method=%s path=%s status=%s duration_ms=%.2f",
            request.method,
            request.url.path,
            response.status_code,
            duration_ms,
            extra={"request_id": req_id},
        )
        return response
