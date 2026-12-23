# SENTINEL

**Proactive Digital Fraud & Social Engineering Prevention Platform**

SENTINEL analyzes conversational behaviour across four threat domains before financial loss, identity theft, or extortion occurs:

1. **Financial Scam Detection** — bank/KYC impersonation, OTP traps, remote-access apps, reverse-UPI QR fraud, fake employment/prepaid tasks, investment fraud.
2. **Romance & Honey-Trap Detection** — accelerated intimacy, manipulative trust-building, isolation, secrecy, fabricated emergencies, sensitive info harvesting.
3. **Sextortion & Blackmail Detection** — intimate-media threats, coercive demands, contact-list exposure, repeated multi-turn escalation.
4. **Psychological Manipulation Detection** — all 9 PreScam persuasion techniques (Authority, Phantom Riches, Fear & Intimidation, Liking, Urgency & Scarcity, Pretext & Trust, Evoking Social Norms, Consistency, Social Proof).

## Architecture & Monorepo Layout

```text
Sentinel/
├── backend/              # FastAPI REST + WebSocket hub, Hybrid AI/RAG/KG/OCR pipeline, pytest (96 tests)
├── frontend/             # Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, liquid-glass UI
├── supabase/             # Version-controlled PostgreSQL + pgvector migrations (1–6), rollbacks & RLS checks
├── contracts/            # Canonical JSON schemas shared between frontend and backend
├── docs/                 # Deployment guide, troubleshooting, security report, Phase 11 eval & public APIs catalog
├── render.yaml           # Render Docker Blueprint for FastAPI backend
└── .github/workflows/    # CI checks (lint, typecheck, tests, build)
```

## Quick Start (Local Development)

### Backend (FastAPI)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e ".[dev]"
Copy-Item .env.example .env
uvicorn app.main:app --reload --port 8000
```

### Frontend (Next.js)
```powershell
cd frontend
npm install
Copy-Item .env.example .env.local
npm run dev
```

## Production Deployment

See [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md) for step-by-step **Supabase + Render + Vercel** deployment instructions, environment variables, runtime AI provider setup, and the 12-step live E2E verification checklist.

For common issues (CORS, WebSocket `1008`, JWT issuer mismatch, `pgvector`, Tesseract OCR, Render cold starts), see [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md).

## Quality, Security & Evaluation Reports

- [docs/SECURITY_REPORT.md](docs/SECURITY_REPORT.md) — Phase 11 security audit, fixes & remaining risks
- [docs/PHASE11_FINAL_REPORT.md](docs/PHASE11_FINAL_REPORT.md) — Full test coverage, AI evaluation & release-readiness checklist
- [backend/evals/PHASE11_AI_EVAL_REPORT.md](backend/evals/PHASE11_AI_EVAL_REPORT.md) — 3-way model comparison & false-positive evaluation
- [backend/evals/EARLY_WARNING_EVAL_REPORT.md](backend/evals/EARLY_WARNING_EVAL_REPORT.md) — Causal multi-turn early-warning benchmark
- [docs/PUBLIC_APIS_CATALOG.md](docs/PUBLIC_APIS_CATALOG.md) — Extracted `public-apis` threat-intel feeds (URLhaus, Shodan InternetDB)

## Privacy & Safety Notice

SENTINEL is an early-warning and decision-support platform. It is not legal advice, law enforcement, or a 100% guarantee of fraud detection. Raw transcripts are redacted for PII before any external LLM reasoning call, and **Ephemeral Analysis Mode** supports zero-persistence scanning.
