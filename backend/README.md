# SENTINEL Backend (FastAPI + Supabase PostgreSQL)

Production-oriented Python FastAPI backend for **SENTINEL** — a proactive digital fraud and social engineering prevention platform.

## Architecture & Module Layout

```text
backend/
├── app/
│   ├── main.py                     # App factory, lifespan hooks, CORS, middleware, /health, /ready
│   ├── core/
│   │   ├── config.py               # Pydantic BaseSettings (env-driven, zero hardcoded secrets)
│   │   ├── security.py             # Supabase JWKS/HS256 JWT verifier (sig, iss, aud, exp, sub) + WS tickets
│   │   ├── logging.py              # PII-scrubbed structured JSON logging
│   │   ├── rate_limit.py           # Sliding-window rate limiter middleware
│   │   └── exceptions.py           # Standardized JSON error envelopes
│   ├── middleware/
│   │   ├── request_limits.py       # Request body size limit (413 PAYLOAD_TOO_LARGE)
│   │   └── request_logging.py      # PII-safe HTTP access logging
│   ├── api/v1/
│   │   ├── router.py               # /api/v1 route aggregator
│   │   ├── routes/                 # auth, conversations, analysis, history, dashboard, alerts, evidence, playbooks, health
│   │   └── ws/stream.py            # /ws/v1/conversations/{id} real-time streaming hub
│   ├── db/
│   │   ├── repository.py           # SentinelRepository protocol + InMemoryRepository (tests/dev)
│   │   └── supabase_repository.py  # Live Supabase two-client adapter (RLS user client + system client)
│   ├── schemas/                    # Pydantic v2 DTOs (strict extra='forbid' on user updates)
│   ├── services/                   # AnalysisOrchestrator
│   └── ai/                         # Stage 0-5 hybrid AI/RAG pipeline
├── evals/                          # Offline AI benchmark suite + EVAL_REPORT.md
├── tests/                          # Unit, integration, adversarial, and WebSocket pytest suites
├── pyproject.toml
├── requirements.txt
└── Dockerfile
```

## REST API Endpoints

Interactive OpenAPI docs are served at `/docs` (Swagger UI) and `/redoc`.

| Method | Path | Auth | Description |
| :--- | :--- | :---: | :--- |
| `GET` | `/health` | Public | Liveness probe |
| `GET` | `/ready` | Public | Readiness probe verifying database connectivity (`503` if unavailable) |
| `GET` / `PATCH` | `/api/v1/auth/me` | Bearer JWT | Read / update authenticated user's profile preferences |
| `POST` | `/api/v1/auth/ws-ticket` | Bearer JWT | Mint single-use 30s WebSocket ticket bound to an owned conversation |
| `POST` / `GET` | `/api/v1/conversations` | Bearer JWT | Create conversation / list owned conversations (`limit`, `offset`, `min_severity`) |
| `GET` / `DELETE` | `/api/v1/conversations/{id}` | Bearer JWT | Fetch conversation detail / hard-delete conversation (cascades + queues storage cleanup) |
| `POST` / `GET` | `/api/v1/conversations/{id}/messages` | Bearer JWT | Append messages / list paginated redacted messages (`limit`, `offset`) |
| `POST` | `/api/v1/analyse` | Bearer JWT | Run risk analysis on an owned `conversation_id` or inline transcript |
| `POST` | `/api/v1/analysis/ephemeral` | Bearer JWT | Zero-persistence in-memory transcript analysis |
| `GET` | `/api/v1/analyses/{id}` | Bearer JWT | Fetch a single owned risk analysis record |
| `GET` | `/api/v1/history` | Bearer JWT | Paginated scan history across all owned conversations |
| `GET` | `/api/v1/dashboard/stats` | Bearer JWT | User-scoped dashboard counts, severity breakdown, and domain averages |
| `GET` / `PATCH` | `/api/v1/alerts` | Bearer JWT | List and acknowledge/dismiss alerts |
| `POST` | `/api/v1/evidence/upload-url` | Bearer JWT | Mint scoped private Supabase Storage upload URL |
| `GET` | `/api/v1/playbooks` | Bearer JWT | Browse curated threat playbooks |

## Security & Privacy Controls

- **Supabase JWT Verification:** Validates signature (JWKS RS256/ES256 or HS256), `exp`, `aud`, `iss`, and UUID `sub`. Never trusts client-supplied `user_id` or `user_metadata.role`.
- **Two-Client RLS Boundary:** `SupabaseRepository` executes all user reads/writes through `_user_client` (`SUPABASE_PUBLISHABLE_KEY` + caller `Bearer` JWT) so PostgreSQL Row Level Security is always enforced. `_system_client` (`SUPABASE_SERVICE_ROLE_KEY`) is restricted to backend-only derived writes and never exposed to the frontend.
- **Request Hardening:** Sliding-window rate limiting, 1 MB request-size cap (`413`), CORS allowlist, and PII-scrubbed structured JSON logs.

## Local Setup & Testing

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e ".[dev]"
Copy-Item .env.example .env

# Run lint, strict typecheck, and full test suite
ruff check app tests evals
mypy app
pytest -v

# Start local dev server
uvicorn app.main:app --reload --port 8000
```
