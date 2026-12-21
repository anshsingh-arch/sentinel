-- SENTINEL Migration 001: Initial Schema & pgvector Setup
-- Target: Supabase PostgreSQL 15+

-- 1. Extensions
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

-- Private schema for internal trigger functions (never exposed via PostgREST)
CREATE SCHEMA IF NOT EXISTS sentinel_internal;
REVOKE ALL ON SCHEMA sentinel_internal FROM PUBLIC;

-- 2. Utility Trigger Function (SECURITY INVOKER, locked search_path)
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

-- 3. User Profiles (1:1 with auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'analyst_admin')),
    retention_days INTEGER NOT NULL DEFAULT 30 CHECK (retention_days BETWEEN 1 AND 365),
    ephemeral_default BOOLEAN NOT NULL DEFAULT FALSE,
    alert_preferences JSONB NOT NULL DEFAULT '{"min_severity": "HIGH", "in_app": true}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-create profile when a new Supabase Auth user signs up
CREATE OR REPLACE FUNCTION sentinel_internal.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    INSERT INTO public.profiles (id)
    VALUES (NEW.id)
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION sentinel_internal.handle_new_user() FROM PUBLIC;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION sentinel_internal.handle_new_user();

-- 4. Conversations
CREATE TABLE IF NOT EXISTS public.conversations (
    id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT 'Untitled Conversation',
    source_channel TEXT NOT NULL DEFAULT 'manual'
        CHECK (source_channel IN ('manual', 'whatsapp_export', 'sms', 'email', 'live_ws')),
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'archived', 'deleted')),
    latest_risk_score INTEGER NOT NULL DEFAULT 0 CHECK (latest_risk_score BETWEEN 0 AND 100),
    latest_severity TEXT NOT NULL DEFAULT 'LOW'
        CHECK (latest_severity IN ('LOW', 'MODERATE', 'HIGH', 'CRITICAL')),
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_conversations_user_updated
    ON public.conversations (user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversations_user_severity
    ON public.conversations (user_id, latest_severity);
CREATE INDEX IF NOT EXISTS idx_conversations_expires_at
    ON public.conversations (expires_at) WHERE expires_at IS NOT NULL;

CREATE TRIGGER trg_conversations_updated_at
    BEFORE UPDATE ON public.conversations
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Messages
CREATE TABLE IF NOT EXISTS public.messages (
    id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    sequence_no INTEGER NOT NULL CHECK (sequence_no >= 1),
    sender_role TEXT NOT NULL DEFAULT 'unknown'
        CHECK (sender_role IN ('user', 'counterparty', 'unknown')),
    content_raw TEXT NOT NULL,
    content_redacted TEXT NOT NULL,
    language_hint TEXT NOT NULL DEFAULT 'unknown',
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (conversation_id, sequence_no)
);

CREATE INDEX IF NOT EXISTS idx_messages_conversation_seq
    ON public.messages (conversation_id, sequence_no ASC);
CREATE INDEX IF NOT EXISTS idx_messages_user_id
    ON public.messages (user_id);

-- 6. Threat Knowledge Chunks (RAG Playbooks + pgvector)
CREATE TABLE IF NOT EXISTS public.threat_knowledge_chunks (
    id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
    domain TEXT NOT NULL
        CHECK (domain IN ('financial_scam', 'honey_trap', 'sextortion', 'psychological_manipulation')),
    tactic_code TEXT NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    guidance TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    embedding extensions.vector(384),
    version TEXT NOT NULL DEFAULT 'v1',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tactic_code, version)
);

CREATE INDEX IF NOT EXISTS idx_threat_knowledge_domain
    ON public.threat_knowledge_chunks (domain);
CREATE INDEX IF NOT EXISTS idx_threat_knowledge_embedding_hnsw
    ON public.threat_knowledge_chunks
    USING hnsw (embedding extensions.vector_cosine_ops);

CREATE TRIGGER trg_threat_knowledge_updated_at
    BEFORE UPDATE ON public.threat_knowledge_chunks
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 7. Risk Assessments (Versioned Snapshots per Conversation Turn)
CREATE TABLE IF NOT EXISTS public.risk_assessments (
    id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    up_to_sequence_no INTEGER NOT NULL CHECK (up_to_sequence_no >= 1),
    overall_score INTEGER NOT NULL CHECK (overall_score BETWEEN 0 AND 100),
    severity TEXT NOT NULL CHECK (severity IN ('LOW', 'MODERATE', 'HIGH', 'CRITICAL')),
    domain_scores JSONB NOT NULL,
    escalation_delta DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    confidence_band TEXT NOT NULL CHECK (confidence_band IN ('LOW', 'MEDIUM', 'HIGH')),
    summary_explanation TEXT NOT NULL,
    recommended_actions JSONB NOT NULL DEFAULT '[]'::jsonb,
    degraded_mode BOOLEAN NOT NULL DEFAULT FALSE,
    pipeline_version TEXT NOT NULL DEFAULT 'v1.0.0',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_risk_assessments_conv_created
    ON public.risk_assessments (conversation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_risk_assessments_user_id
    ON public.risk_assessments (user_id);

-- 8. Message-Level Analyses
CREATE TABLE IF NOT EXISTS public.message_analyses (
    id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
    message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
    assessment_id UUID NOT NULL REFERENCES public.risk_assessments(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    heuristic_hits JSONB NOT NULL DEFAULT '[]'::jsonb,
    classifier_scores JSONB NOT NULL DEFAULT '{}'::jsonb,
    highlighted_spans JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_message_analyses_assessment
    ON public.message_analyses (assessment_id);
CREATE INDEX IF NOT EXISTS idx_message_analyses_user_id
    ON public.message_analyses (user_id);

-- 9. Detected Tactics
CREATE TABLE IF NOT EXISTS public.detected_tactics (
    id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
    assessment_id UUID NOT NULL REFERENCES public.risk_assessments(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    knowledge_chunk_id UUID REFERENCES public.threat_knowledge_chunks(id) ON DELETE SET NULL,
    domain TEXT NOT NULL
        CHECK (domain IN ('financial_scam', 'honey_trap', 'sextortion', 'psychological_manipulation')),
    tactic_code TEXT NOT NULL,
    signal_strength DOUBLE PRECISION NOT NULL CHECK (signal_strength >= 0.0 AND signal_strength <= 1.0),
    evidence_quote_redacted TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_detected_tactics_assessment
    ON public.detected_tactics (assessment_id);
CREATE INDEX IF NOT EXISTS idx_detected_tactics_user_id
    ON public.detected_tactics (user_id);

-- 10. Alerts
CREATE TABLE IF NOT EXISTS public.alerts (
    id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
    assessment_id UUID NOT NULL REFERENCES public.risk_assessments(id) ON DELETE CASCADE,
    severity TEXT NOT NULL CHECK (severity IN ('HIGH', 'CRITICAL')),
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'dismissed')),
    title TEXT NOT NULL,
    guidance_summary TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_alerts_user_status
    ON public.alerts (user_id, status, created_at DESC);

-- 11. Evidence Files (Metadata for Supabase Storage)
CREATE TABLE IF NOT EXISTS public.evidence_files (
    id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
    storage_path TEXT NOT NULL UNIQUE,
    mime_type TEXT NOT NULL,
    size_bytes BIGINT NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
    sha256_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_evidence_files_conversation
    ON public.evidence_files (conversation_id);
CREATE INDEX IF NOT EXISTS idx_evidence_files_user_id
    ON public.evidence_files (user_id);

-- 12. Audit Logs (No PII Stored)
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id UUID,
    context_no_pii JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_user_created
    ON public.audit_logs (user_id, created_at DESC);

-- 13. Vector Similarity Search RPC (SECURITY INVOKER — respects RLS)
CREATE OR REPLACE FUNCTION public.match_threat_knowledge_chunks(
    query_embedding extensions.vector(384),
    match_threshold DOUBLE PRECISION DEFAULT 0.45,
    match_count INTEGER DEFAULT 5,
    filter_domain TEXT DEFAULT NULL
)
RETURNS TABLE (
    id UUID,
    domain TEXT,
    tactic_code TEXT,
    title TEXT,
    content TEXT,
    guidance TEXT,
    similarity DOUBLE PRECISION
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
    SELECT
        tkc.id,
        tkc.domain,
        tkc.tactic_code,
        tkc.title,
        tkc.content,
        tkc.guidance,
        1 - (tkc.embedding <=> query_embedding) AS similarity
    FROM public.threat_knowledge_chunks tkc
    WHERE tkc.embedding IS NOT NULL
      AND (filter_domain IS NULL OR tkc.domain = filter_domain)
      AND (1 - (tkc.embedding <=> query_embedding)) >= match_threshold
    ORDER BY tkc.embedding <=> query_embedding ASC
    LIMIT GREATEST(1, LEAST(match_count, 20));
$$;
