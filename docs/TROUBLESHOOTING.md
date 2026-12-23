# SENTINEL Troubleshooting Guide

## 1. CORS Error Blocking API Calls from Vercel
- **Symptom:** Browser console shows `Access to fetch ... blocked by CORS policy`.
- **Fix:** Ensure Render's `CORS_ALLOWED_ORIGINS` includes the **exact** Vercel origin with no trailing slash (e.g., `https://sentinel-app.vercel.app`). Restart/redeploy the Render service after changing env vars.

## 2. `401 Unauthorized` on All Authenticated Endpoints
- **Symptom:** Logged-in user gets `401` on `/api/v1/conversations` or `/api/v1/dashboard/stats`.
- **Fix:** Verify on Render that `SUPABASE_URL`, `SUPABASE_JWKS_URL`, and `SUPABASE_JWT_ISSUER` (`https://<ref>.supabase.co/auth/v1`) match the exact Supabase project configured in Vercel's `NEXT_PUBLIC_SUPABASE_URL`, and that `SUPABASE_JWT_AUDIENCE=authenticated`.

## 3. WebSocket Closes Immediately with Code `1008`
- **Symptom:** Live WebSocket tab disconnects immediately.
- **Fix:** Check that `NEXT_PUBLIC_WS_URL` uses `wss://` (not `ws://`) on HTTPS production deployments, the ticket was freshly issued for the same `session_id`/`conversation_id` (tickets are single-use and expire after 30s), and the user owns that session.

## 4. `503 Service Unavailable` from `/ready`
- **Symptom:** Render backend starts (`/api/v1/health` returns `200`) but `/ready` returns `503`.
- **Fix:** Confirm `DATA_BACKEND=supabase`, `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are valid on Render, and migrations `1–6` have been applied to Supabase.

## 5. `pgvector` Extension Error When Applying Migration 4
- **Symptom:** `ERROR: extension "vector" is not available`.
- **Fix:** On hosted Supabase, enable `vector` under **Database → Extensions** first (or let migration 4 create it in `extensions` schema). Local Windows PostgreSQL without the `vector` C binary can test migrations `1, 2, 3, 5` via `supabase/checks/run_local_pg_checks.ps1`.

## 6. Screenshot OCR Returns Empty Text
- **Symptom:** Uploaded screenshot returns warning `"No text detected"`.
- **Fix:** Confirm the Render backend was built with the updated `backend/Dockerfile` (which installs `tesseract-ocr`, `tesseract-ocr-eng`, `tesseract-ocr-hin`, `tesseract-ocr-kan`, `pytesseract`, and `Pillow`). Low-resolution or heavily compressed screenshots can also trigger blur warnings — edit extracted text manually in Step 2 before analyzing.

## 7. Slow First Request on Render Free Tier
- **Symptom:** First login/scan takes 30–50 seconds after inactivity.
- **Fix:** Render free-tier web services spin down when idle. Upgrade to a Starter plan or keep a lightweight uptime ping on `GET /api/v1/health`.

## 8. `dev-login` Returns `403 Forbidden`
- **Expected in production.** Local dev auth (`POST /api/v1/auth/dev-login`) is strictly disabled whenever `APP_ENV != "development"` or `DATA_BACKEND != "memory"`. Production authentication must use Supabase Auth.
