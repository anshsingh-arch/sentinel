# SENTINEL — Supabase PostgreSQL Migrations & Rollback Guide

This directory contains the canonical, version-controlled Supabase PostgreSQL schema, Row Level Security (RLS) policies, retention & storage cleanup triggers, `pgvector` RAG configuration, seed playbooks, and verification checks for **SENTINEL**.

## Directory Layout

```text
supabase/
├── migrations/
│   ├── 20261221000001_core_schema.sql              # Tables, composite tenant FKs, triggers, default-deny grants
│   ├── 20261221000002_grants_rls_storage.sql       # Least-privilege column grants, RLS policies, private `evidence` bucket
│   ├── 20261221000003_retention_and_deletion.sql   # Storage cleanup outbox, expiry sync, service_role purge RPCs
│   ├── 20261221000004_pgvector_rag.sql             # extensions.vector(384), HNSW cosine index, match_threat_knowledge_chunks RPC
│   └── 20261221000005_seed_playbooks.sql           # 9 curated threat playbooks across all 4 detection domains
├── rollbacks/
│   ├── 20261221000005_seed_playbooks.down.sql
│   ├── 20261221000004_pgvector_rag.down.sql
│   ├── 20261221000003_retention_and_deletion.down.sql
│   ├── 20261221000002_grants_rls_storage.down.sql
│   └── 20261221000001_core_schema.down.sql
└── checks/
    ├── verify_schema_and_rls.sql                   # Live Postgres assertions (RLS, BOLA, column grants, triggers, purges)
    └── run_local_pg_checks.ps1                     # Ephemeral PostgreSQL 18 test runner (up -> check -> down -> up)
```

---

## Access-Control Model (Defense in Depth)

1. **Default-Deny Privileges:** Migration 1 revokes default `public` privileges and enables RLS on all 10 tables immediately.
2. **Role Separation:**
   - `anon`: **Zero** access to any table, function, or storage bucket.
   - `authenticated` (end-user JWT):
     - `SELECT` own rows only (`(select auth.uid()) = user_id` / `id`).
     - Column-level `UPDATE` only on genuine user-controlled columns (`profiles`: `retention_days`, `ephemeral_default`, `alert_preferences` — never `role`; `conversations`: `title`, `status` — never risk scores; `alerts`: `status` only — `resolved_at` is managed by trigger).
     - Derived AI tables (`risk_assessments`, `message_analyses`, `detected_tactics`, `audit_logs`) and `threat_knowledge_chunks` are **strictly read-only** for `authenticated`.
   - `service_role` (FastAPI backend system client only — **never** shipped in `frontend/`):
     - Holds least-privilege grants for derived AI writes, evidence registration, playbook ingestion, and scheduled retention purge RPCs.
3. **Composite Tenant-Consistency Foreign Keys:** Child tables (`messages`, `risk_assessments`, `message_analyses`, `detected_tactics`, `alerts`, `evidence_files`) reference `(conversation_id, user_id)` or `(assessment_id, conversation_id, user_id)` so cross-tenant attachment is impossible even at the schema level.

---

## Applying Migrations

### Option A: Supabase CLI (Recommended)

```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

### Option B: Direct `psql` (Staging / Production)

Run in strict ascending order inside a single deployment window:

```bash
for f in supabase/migrations/2026122100000*.sql; do
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$f"
done
```

### Option C: Supabase Dashboard SQL Editor

Execute `20261221000001` through `20261221000005` in order.

---

## Scheduled Retention & Storage Cleanup

Configure `pg_cron` (in Supabase) or a Render Cron Job invoking the following RPCs under `service_role`:

```sql
-- Daily at 03:00 UTC: purge expired conversations in batches of 500
SELECT public.purge_expired_conversations(500);

-- Weekly: purge audit logs older than 365 days
SELECT public.purge_expired_audit_logs(365);
```

Run a periodic backend worker calling `public.claim_storage_cleanup_batch(100)` and deleting each returned `(bucket_id, storage_path)` via Supabase Storage API so deleted conversations leave zero orphaned files.

---

## Rollback Procedure

> **WARNING:** `20261221000001_core_schema.down.sql` is **destructive** and drops all SENTINEL tables and user data. Always take a logical backup before rolling back in staging or production.

1. **Take a Backup:**
   ```bash
   pg_dump "$DATABASE_URL" --format=custom --schema=public --schema=sentinel_internal -f sentinel_pre_rollback.dump
   ```
2. **Apply Rollbacks in Reverse Order (`5 -> 1`):**
   - For a partial rollback (e.g., rolling back only `pgvector` or retention), stop after the target `.down.sql` file.
   ```bash
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/rollbacks/20261221000005_seed_playbooks.down.sql
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/rollbacks/20261221000004_pgvector_rag.down.sql
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/rollbacks/20261221000003_retention_and_deletion.down.sql
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/rollbacks/20261221000002_grants_rls_storage.down.sql
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/rollbacks/20261221000001_core_schema.down.sql
   ```
3. **Storage Bucket Cleanup (Manual):** Supabase blocks direct SQL deletes on `storage.buckets` / `storage.objects`. Empty and remove the `evidence` bucket via the Supabase Dashboard or Storage API if performing a full teardown.

---

## Running Local PostgreSQL Verification Checks

Requires local PostgreSQL 15+ (`initdb`, `pg_ctl`, `psql`):

```powershell
powershell -ExecutionPolicy Bypass -File supabase\checks\run_local_pg_checks.ps1
```

This script spins up an ephemeral local PostgreSQL cluster, applies migrations `1, 2, 3, 5`, runs all 7 assertions in `verify_schema_and_rls.sql`, executes the full reverse rollback (`5 -> 1`), confirms `0` tables remain, and cleanly re-applies all migrations before shutting down.
