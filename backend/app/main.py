"""SENTINEL FastAPI application factory."""

import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from uuid import uuid4

from fastapi import Depends, FastAPI, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1.router import api_v1_router
from app.api.v1.routes.mobile_analyse import router as mobile_analyse_router
from app.api.v1.ws.stream import ws_router
from app.core.abuse_guard import AbuseGuard
from app.core.config import Settings, get_settings
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging
from app.core.rate_limit import RateLimitMiddleware, SlidingWindowRateLimiter
from app.db.repository import SentinelRepository, get_ws_repository
from app.middleware.request_limits import RequestSizeLimitMiddleware
from app.middleware.request_logging import RequestLoggingMiddleware
from app.schemas.common import HealthResponse
from app.schemas.dashboard import ReadinessResponse

logger = logging.getLogger("sentinel.lifecycle")


@asynccontextmanager
async def _lifespan(app: FastAPI) -> AsyncIterator[None]:
    cfg: Settings = app.state.settings
    logger.info(
        "SENTINEL API starting (env=%s backend=%s version=%s)",
        cfg.app_env,
        cfg.data_backend,
        app.version,
    )
    yield
    logger.info("SENTINEL API shutting down cleanly")


def create_app(settings: Settings | None = None) -> FastAPI:
    """Build and configure the FastAPI application."""
    cfg = settings or get_settings()
    configure_logging(cfg.log_level)

    app = FastAPI(
        title=cfg.app_name,
        description="Proactive digital fraud and social engineering prevention API.",
        version="0.1.0",
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=_lifespan,
    )
    app.state.settings = cfg

    register_exception_handlers(app)

    @app.middleware("http")
    async def attach_request_id(
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        req_id = request.headers.get("X-Request-ID") or str(uuid4())
        request.state.request_id = req_id
        response = await call_next(request)
        response.headers["X-Request-ID"] = req_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Strict-Transport-Security"] = (
            "max-age=63072000; includeSubDomains; preload"
        )
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    app.add_middleware(RequestLoggingMiddleware)
    app.add_middleware(RequestSizeLimitMiddleware, max_body_bytes=cfg.max_request_body_bytes)

    limiter = SlidingWindowRateLimiter(max_requests=cfg.rate_limit_requests_per_minute)
    analyse_burst_limiter = SlidingWindowRateLimiter(
        max_requests=cfg.analyse_rate_limit_per_minute, window_seconds=60
    )
    analyse_daily_limiter = SlidingWindowRateLimiter(
        max_requests=cfg.analyse_rate_limit_per_day, window_seconds=86_400
    )
    analyse_paths = frozenset(
        {
            "/analyse",
            f"{cfg.api_v1_prefix}/analyse",
            f"{cfg.api_v1_prefix}/analysis/ephemeral",
        }
    )
    app.state.rate_limiter = limiter
    app.state.analyse_rate_limiter = analyse_burst_limiter
    app.state.analyse_daily_limiter = analyse_daily_limiter
    app.state.abuse_guard = AbuseGuard(
        max_distinct_targets_per_hour=cfg.abuse_max_distinct_targets_per_hour
    )
    app.add_middleware(
        RateLimitMiddleware,
        limiter=limiter,
        route_limiters=[
            (analyse_paths, analyse_burst_limiter),
            (analyse_paths, analyse_daily_limiter),
        ],
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origins_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
    )

    @app.get("/health", response_model=HealthResponse, tags=["health"])
    async def root_health(
        active_settings: Settings = Depends(get_settings),
    ) -> HealthResponse:
        """Liveness probe (does not hit external dependencies)."""
        return HealthResponse(
            status="ok",
            environment=active_settings.app_env,
            data_backend=active_settings.data_backend,
            llm_provider=active_settings.llm_provider,
            hf_provider_mode=active_settings.hf_provider_mode,
        )

    @app.get(
        "/ready",
        response_model=ReadinessResponse,
        responses={503: {"model": ReadinessResponse}},
        tags=["health"],
    )
    async def root_ready(
        active_settings: Settings = Depends(get_settings),
        repo: SentinelRepository = Depends(get_ws_repository),
    ) -> JSONResponse:
        """Readiness probe verifying database connectivity."""
        try:
            db_ok = repo.ping_health()
        except Exception:
            db_ok = False
        if not db_ok:
            body = ReadinessResponse(
                status="not_ready",
                database="unavailable",
                data_backend=active_settings.data_backend,
            )
            return JSONResponse(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                content=body.model_dump(mode="json"),
            )
        body = ReadinessResponse(
            status="ready",
            database="ok",
            data_backend=active_settings.data_backend,
        )
        return JSONResponse(status_code=status.HTTP_200_OK, content=body.model_dump(mode="json"))

    app.include_router(mobile_analyse_router)
    app.include_router(api_v1_router, prefix=cfg.api_v1_prefix)
    app.include_router(ws_router)
    return app


app = create_app()
