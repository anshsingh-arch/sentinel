# SENTINEL Production Deployment Guide (Phase 12)

Stack: **Supabase** (PostgreSQL + `pgvector` + Auth + Storage) · **Render** (FastAPI Docker Backend) · **Vercel** (Next.js Frontend) · **GitHub** (`anshsingh-arch/sentinel`).

---

## 1. Supabase Setup (Database, pgvector, Auth & Storage)

1. Create a Supabase project (e.g. `sentinel-prod`, region `ap-southeast-1`).
2. Apply all 6 version-controlled SQL migrations **in exact order**:
   1. `supabase/migrations/20261221000001_core_schema.sql`
   2. `supabase/migrations/20261221000002_grants_rls_storage.sql`
   3. `supabase/migrations/20261221000003_retention_and_deletion.sql`
   4. `supabase/migrations/20261221000004_pgvector_rag.sql`
   5. `supabase/migrations/20261221000005_seed_playbooks.sql`
   6. `supabase/migrations/20261221000006_rag_knowledge_and_graph.sql`
3. Verify RLS, indexes, and schema:
   - Run `supabase/checks/verify_schema_and_rls.sql` in the Supabase SQL Editor.
   - Confirm the private `evidence` Storage bucket exists with owner-scoped RLS policies (`(storage.foldername(name))[1] = auth.uid()::text`).
4. Configure **Authentication → URL Configuration**:
   - **Site URL:** `https://<your-vercel-domain>`
   - **Redirect URLs:** `https://<your-vercel-domain>/**`
5. Verify **Database → Backups** are enabled (daily automated backups).
6. Rollbacks: inverse SQL scripts are in `supabase/rollbacks/*.down.sql`.

---

## 2. Render Backend Deployment (FastAPI + Docker + Tesseract OCR)

Use the repository blueprint [render.yaml](../render.yaml) (points to `backend/Dockerfile`, which installs **Python 3.12**, **Tesseract OCR** with `eng`, `hin`, and `kan` packs, `pytesseract`, and `Pillow` as a non-root user).

### Required Environment Variables (Render Dashboard)

| Variable | Example / Value | Secret? |
| :--- | :--- | :---: |
| `APP_ENV` | `production` | No |
| `DATA_BACKEND` | `supabase` | No |
| `CORS_ALLOWED_ORIGINS` | `https://<your-vercel-domain>` | No |
| `SUPABASE_URL` | `https://<project-ref>.supabase.co` | No |
| `SUPABASE_PUBLISHABLE_KEY` | `<supabase-anon-or-publishable-key>` | No |
| `SUPABASE_SERVICE_ROLE_KEY` | `<supabase-service-role-key>` | **Yes (backend only)** |
| `SUPABASE_JWKS_URL` | `https://<project-ref>.supabase.co/auth/v1/.well-known/jwks.json` | No |
| `SUPABASE_JWT_ISSUER` | `https://<project-ref>.supabase.co/auth/v1` | No |
| `SUPABASE_JWT_AUDIENCE` | `authenticated` | No |
| `LLM_PROVIDER` | `gemini` (or `openai` / `groq`) | No |
| `LLM_API_KEY` | `<provider-api-key>` | **Yes** |
| `LLM_MODEL` | `gemini-2.5-flash` | No |
| `HF_PROVIDER_MODE` | `hf_api` | No |
| `HF_API_TOKEN` | `<hf-inference-token>` | **Yes** |
| `ENABLE_EXTERNAL_THREAT_INTEL` | `true` (URLhaus + Shodan InternetDB) | No |

> **Important:** Antigravity Pro does **not** supply API keys for your deployed backend. Provision independent API keys from Google AI Studio / OpenAI / Groq and Hugging Face.

### Health Checks
- Liveness: `GET /api/v1/health` → `200 {"status": "ok", ...}`
- Readiness (checks Supabase DB): `GET /ready` → `200 {"status": "ready", "database": "ok"}`
- OpenAPI docs: `GET /docs`

---

## 3. Vercel Frontend Deployment (Next.js)

Import `https://github.com/anshsingh-arch/sentinel` into Vercel with **Root Directory: `frontend`**. Security headers including **Content-Security-Policy** and **HSTS** are preconfigured in [frontend/vercel.json](../frontend/vercel.json).

### Required Environment Variables (Vercel Project Settings)

| Variable | Example / Value | Notes |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` | Public URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `<supabase-anon-key>` | Public anon key ONLY |
| `NEXT_PUBLIC_API_URL` | `https://<sentinel-api>.onrender.com` | HTTPS Render URL |
| `NEXT_PUBLIC_WS_URL` | `wss://<sentinel-api>.onrender.com` | Secure WebSocket URL |

> **Never** place `SUPABASE_SERVICE_ROLE_KEY`, `LLM_API_KEY`, or `HF_API_TOKEN` in Vercel `NEXT_PUBLIC_*` variables.

After deploying Vercel, copy the exact production URL back into Render's `CORS_ALLOWED_ORIGINS` and Supabase Auth Redirect URLs.

---

## 4. End-to-End Production Verification Checklist (12 Steps)

Run all 12 checks against the live deployed Vercel URL:

1. **Register** a new user at `/register` and confirm email (if enabled).
2. **Sign In** at `/login` (verify 3D wolf-head loader plays before & after auth).
3. **Open Dashboard** at `/dashboard` (verify liquid-glass bubble sits on `Dashboard` and real stats load from `/api/v1/dashboard/stats`).
4. **Financial Scam Scan** at `/analyse` (Bank OTP / AnyDesk / UPI QR → `HIGH`/`CRITICAL`).
5. **Romance / Honey-Trap Scan** at `/analyse` (trust + secrecy + urgent money ask → `HIGH`).
6. **Sextortion Scan** at `/analyse` (video-call leak threat → `CRITICAL`).
7. **View Analysis Report** at `/analysis/[id]` (tactics, evidence, timeline, RAG sources, KG chains).
8. **Upload Screenshot** (Screenshot OCR tab → verify Tesseract extracts text, user edits, temp file deleted).
9. **Real-Time WebSocket Analysis** (Live WebSocket tab → verify incremental `finding.detected` and `risk.changed` events over `wss://`).
10. **View Scan History** at `/history` (search & filter by category/severity).
11. **Delete Conversation** (verify `204` and cascade removal from `/history` & `/dashboard`).
12. **Sign Out** at `/settings` (verify protected routes require authentication again).
