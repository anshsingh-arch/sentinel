<div align="center">

# SENTINEL

**Proactive Digital Fraud & Social Engineering Prevention Platform**

Identify financial scams, romance honey-traps, sextortion, and psychological manipulation *before* financial loss, identity theft, or extortion happens.

<p>
  <a href="https://sentinel-beta-brown.vercel.app"><img src="https://img.shields.io/badge/Live_App-sentinel--beta--brown.vercel.app-FF8C42?style=for-the-badge&logo=vercel&logoColor=white" alt="Live App" /></a>
  <a href="https://sentinel-api-yf4c.onrender.com/docs"><img src="https://img.shields.io/badge/API_Docs-Swagger_UI-C3D45C?style=for-the-badge&logo=fastapi&logoColor=0C0907" alt="API Docs" /></a>
  <a href="https://sentinel-api-yf4c.onrender.com/api/v1/health"><img src="https://img.shields.io/badge/API_Status-Live-22c55e?style=for-the-badge&logo=render&logoColor=white" alt="API Status" /></a>
</p>

<p>
  <img src="https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=nextdotjs" alt="Next.js" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/FastAPI-Python_3.12-009688?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/Supabase-PostgreSQL_%2B_pgvector-3ECF8E?style=flat-square&logo=supabase&logoColor=white" alt="Supabase" />
  <img src="https://img.shields.io/badge/AI-Gemini_%2B_Hugging_Face-FF8C42?style=flat-square" alt="AI Stack" />
  <img src="https://img.shields.io/badge/pytest-96_passed-22c55e?style=flat-square&logo=pytest&logoColor=white" alt="pytest" />
</p>

[Live App](https://sentinel-beta-brown.vercel.app) · [API Swagger Docs](https://sentinel-api-yf4c.onrender.com/docs) · [Health Check](https://sentinel-api-yf4c.onrender.com/api/v1/health) · [Deployment Guide](docs/DEPLOYMENT_GUIDE.md) · [Security Report](docs/SECURITY_REPORT.md)

</div>

---

## Live Deployment

| Service | Platform | Live Endpoint | Notes |
| --- | --- | --- | --- |
| **Web Application** | Vercel | [sentinel-beta-brown.vercel.app](https://sentinel-beta-brown.vercel.app) | Next.js 15 App Router, HSTS + strict CSP |
| **REST & WebSocket API** | Render (Docker) | [sentinel-api-yf4c.onrender.com](https://sentinel-api-yf4c.onrender.com) | FastAPI + Tesseract OCR (`eng` / `hin` / `kan`) |
| **Interactive API Docs** | Render (Swagger) | [/docs](https://sentinel-api-yf4c.onrender.com/docs) | Typed OpenAPI 3 specification |
| **Health & Readiness** | Render | [/api/v1/health](https://sentinel-api-yf4c.onrender.com/api/v1/health) · [/ready](https://sentinel-api-yf4c.onrender.com/ready) | Reports DB + AI provider status |
| **Database, Auth & Storage** | Supabase (`ap-south-1`) | PostgreSQL + `pgvector` | 14/14 tables with RLS, private `evidence` bucket |

> **Note:** The API runs on Render's free tier, so the first request after inactivity may take ~50 seconds to wake up. Subsequent requests respond normally.

---

## Core Detection Capabilities

| Module | What It Detects |
| --- | --- |
| **Financial Scam Detection** | Bank/KYC impersonation, OTP harvesting, remote-access apps, reverse-UPI QR & collect fraud, fake jobs/prepaid tasks, investment & crypto fraud |
| **Romance & Honey-Trap Detection** | Rapid emotional intimacy, manipulative trust-building, isolation, secrecy demands, fabricated emergencies, sensitive info harvesting |
| **Sextortion & Blackmail Detection** | Intimate-media threats, coercive monetary demands, contact-list exposure threats, intimidation, repeated multi-turn escalation |
| **Psychological Manipulation** | All 9 **PreScam** persuasion tactics: *Authority*, *Phantom Riches*, *Fear & Intimidation*, *Liking*, *Urgency & Scarcity*, *Pretext & Trust*, *Evoking Social Norms*, *Consistency*, *Social Proof* |

> SENTINEL evaluates **combinations of coercion, manipulation, and exploitation** across multiple turns — it does not flag legitimate affection, genuine emergencies, or ordinary financial requests in isolation.

---

## Key Features

- **Hybrid AI Detection Engine** — Combines interpretable rule-based signals, Hugging Face classification/embeddings, and Gemini contextual reasoning with per-message evidence explanations and transparent risk scoring.
- **Multi-Turn Conversation Intelligence** — Tracks progression stages (e.g., *Initial Contact → Trust Building → Isolation → Exploitation*), tactic shifts, risk timelines, and causal early-warning estimates.
- **Fraud Intelligence & RAG** — Supabase `pgvector` similarity search (HNSW cosine index) paired with a PostgreSQL Knowledge Graph (`phrase → signal → tactic → category → safety action`) for zero-retraining playbook updates.
- **Screenshot Analysis & OCR** — Secure PNG/JPG/JPEG/WebP upload with Tesseract OCR (`eng`/`hin`/`kan`), human-in-the-loop text/order review, and user-controlled retention.
- **Real-Time WebSocket Analysis** — Authenticated streaming sessions with incremental message evaluation and 8 typed lifecycle events (`message.received` → `analysis.completed` / `risk.changed`).
- **Privacy & Security by Design** — Supabase Auth JWT verification, strict Row Level Security (14/14 tables), PII redaction before external LLM calls, Ephemeral Analysis Mode, rate limiting, and CSP/HSTS headers.
- **External Threat Intel Integration** — URLhaus and Shodan InternetDB lookups extracted from `public-apis` for suspicious links/hosts.

---

## System Architecture

```mermaid
flowchart LR
    U[User Browser] -->|HTTPS + WSS| FE["Next.js 15 Frontend<br/>(Vercel)"]
    FE -->|Supabase Auth| SA["Supabase Auth"]
    FE -->|REST + WebSocket| BE["FastAPI Backend<br/>(Render Docker)"]
    BE --> PIPE["Hybrid AI Pipeline<br/>Rules + HF + Gemini"]
    BE --> MT["Multi-Turn Stage &<br/>Early-Warning Engine"]
    BE --> OCR["Tesseract OCR<br/>(eng / hin / kan)"]
    BE --> RAG["RAG + PG Knowledge Graph"]
    PIPE --> LLM["Gemini & Hugging Face APIs"]
    BE --> DB[("Supabase PostgreSQL<br/>+ pgvector (RLS Enabled)")]
    BE --> ST[("Private Storage<br/>evidence bucket")]
```

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, custom liquid-glass UI |
| **Backend** | Python 3.12, FastAPI, Pydantic v2, WebSockets, Tesseract OCR (`pytesseract`, `Pillow`), Docker |
| **AI / ML** | Hybrid Rules Engine, Google Gemini (`gemini-2.5-flash`), Hugging Face Inference API (`intfloat/multilingual-e5-small`, `facebook/bart-large-mnli`), RAG |
| **Database & Auth** | Supabase PostgreSQL, `pgvector` (HNSW indexes), Supabase Auth (JWT/JWKS), Supabase Storage, RLS |
| **Quality & CI** | `pytest`, `mypy --strict`, `ruff`, Playwright E2E, GitHub Actions |
| **Deployment** | Vercel, Render, Supabase, GitHub |

---

## Verified Quality & Security Snapshot

| Check | Result |
| --- | --- |
| Backend tests (`pytest`) | **96 passed, 0 failed** |
| Backend static typing (`mypy app --strict`) | **0 issues across 80 files** |
| Backend linting (`ruff check`) | **0 errors** |
| Frontend production build (`next build`) | **0 errors across all 14 routes** |
| Supabase Row Level Security | **14 / 14 public tables enabled** |
| Supabase Security Advisor | **0 lints** |
| Live auth & CORS enforcement | **401** on unauth/invalid JWT, **400** on disallowed CORS origin |
| Live security headers (Vercel) | `CSP`, `HSTS`, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` |

---

## Repository Structure

```text
sentinel/
├── backend/              # FastAPI REST + WebSocket hub, Hybrid AI/RAG/KG/OCR pipeline, pytest (96 tests)
├── frontend/             # Next.js 15 App Router UI (/, /login, /register, /dashboard, /analyse, /history, /intelligence, /settings)
├── supabase/             # Version-controlled PostgreSQL + pgvector migrations (1–6), rollbacks & RLS verification
├── contracts/            # Canonical JSON schemas shared between frontend and backend
├── docs/                 # Deployment guide, troubleshooting, security report, Phase 11 eval & public APIs catalog
├── render.yaml           # Render Docker Blueprint for FastAPI backend
└── .github/workflows/    # CI checks (lint, typecheck, tests, build)
```

---

## Quick Start (Local Development)

### 1. Backend (FastAPI)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e ".[dev]"
Copy-Item .env.example .env
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (Next.js)
```powershell
cd frontend
npm install
Copy-Item .env.example .env.local
npm run dev
```

### 3. Run Verification
```powershell
# Backend
cd backend
ruff check app tests evals datasets
mypy app
pytest -q

# Frontend
cd ../frontend
npm run build
```

---

## API Highlights

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/v1/health` | Service & AI provider health status |
| `GET` | `/ready` | Database readiness probe |
| `POST` | `/api/v1/conversations` | Create a new conversation session |
| `GET` | `/api/v1/conversations` | List authenticated user's conversations |
| `POST` | `/api/v1/conversations/{id}/messages` | Append a message to a conversation |
| `POST` | `/api/v1/analyse` | Run hybrid AI + multi-turn + RAG analysis |
| `GET` | `/api/v1/analyses/{id}` | Retrieve full report, tactics, evidence & timeline |
| `GET` | `/api/v1/history` | Paginated scan history |
| `GET` | `/api/v1/dashboard/stats` | Aggregated risk & category metrics |
| `DELETE` | `/api/v1/conversations/{id}` | Delete conversation and cascade linked records |

Full interactive documentation: **[sentinel-api-yf4c.onrender.com/docs](https://sentinel-api-yf4c.onrender.com/docs)**

---

## Documentation & Reports

- [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md) — Supabase + Render + Vercel deployment guide & env vars
- [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) — CORS, WebSocket `1008`, JWT issuer, `pgvector`, OCR & cold-start fixes
- [docs/SECURITY_REPORT.md](docs/SECURITY_REPORT.md) — Phase 11 security audit, fixes & remaining risks
- [docs/PHASE11_FINAL_REPORT.md](docs/PHASE11_FINAL_REPORT.md) — Test coverage, AI evaluation & release checklist
- [backend/evals/PHASE11_AI_EVAL_REPORT.md](backend/evals/PHASE11_AI_EVAL_REPORT.md) — 3-way model comparison & false-positive evaluation
- [backend/evals/EARLY_WARNING_EVAL_REPORT.md](backend/evals/EARLY_WARNING_EVAL_REPORT.md) — Causal multi-turn early-warning benchmark
- [docs/PUBLIC_APIS_CATALOG.md](docs/PUBLIC_APIS_CATALOG.md) — Threat-intel feeds (URLhaus, Shodan InternetDB)

---

## Privacy & Safety Notice

SENTINEL is an early-warning and decision-support platform. It is not legal advice, law enforcement, or a 100% guarantee of fraud detection. It only analyzes conversations explicitly provided by the user. Raw transcripts are redacted for PII before external LLM reasoning calls, and **Ephemeral Analysis Mode** supports zero-persistence scanning.
