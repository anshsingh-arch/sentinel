# SENTINEL

**Proactive Digital Fraud & Social Engineering Prevention Platform**

SENTINEL analyzes conversational behaviour across four threat domains before financial loss, identity theft, or extortion occurs:

1. **Financial Scam Detection** — bank impersonation, UPI/payment manipulation, fake employment, investment fraud.
2. **Honey-Trap Detection** — romance scams, grooming patterns, identity manipulation.
3. **Sextortion Detection** — blackmail, threats involving private media, financial extortion.
4. **Psychological Manipulation Detection** — authority, urgency, fear, scarcity, isolation, and trust-building tactics.

## Monorepo Layout

```text
Sentinel/
├── backend/              # Python FastAPI API, WebSocket hub, Hybrid AI/RAG pipeline, SQL migrations, tests
├── frontend/             # Next.js (App Router), React, TypeScript, Tailwind CSS v4, shadcn/ui (v0 handoff)
├── contracts/            # Canonical JSON schemas shared between frontend and backend
└── .github/workflows/    # CI checks (lint, typecheck, tests, build)
```

## Quick Start (Backend)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e ".[dev]"
Copy-Item .env.example .env
uvicorn app.main:app --reload --port 8000
```

## Privacy & Safety Notice

SENTINEL is an early-warning and decision-support platform. It is not legal advice, law enforcement, or a 100% guarantee of fraud detection. Raw transcripts are redacted for PII before any external LLM reasoning call, and an **Ephemeral Analysis Mode** is supported for zero-persistence analysis.
