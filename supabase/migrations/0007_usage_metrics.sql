-- 0007_usage_metrics.sql
-- Privacy-safe visitor & active user counters for SENTINEL Web + Mobile.
-- Stores only anonymous visitor IDs and optional SHA-256 user hashes (zero raw PII).

CREATE TABLE IF NOT EXISTS public.usage_visitors (
  visitor_id TEXT PRIMARY KEY,
  platform TEXT NOT NULL CHECK (platform IN ('web', 'mobile')),
  is_active_user BOOLEAN NOT NULL DEFAULT FALSE,
  user_hash TEXT,
  visit_count INTEGER NOT NULL DEFAULT 1,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_usage_visitors_platform
  ON public.usage_visitors (platform);

CREATE INDEX IF NOT EXISTS idx_usage_visitors_active
  ON public.usage_visitors (is_active_user)
  WHERE is_active_user = TRUE;

ALTER TABLE public.usage_visitors ENABLE ROW LEVEL SECURITY;
-- No public/anon policies: strictly accessed server-side via FastAPI service role.
