-- SENTINEL Migration 002: Row-Level Security (RLS) Policies & Column Hardening
-- Follows Supabase security best practices:
-- - Explicit TO authenticated (never deprecated auth.role())
-- - Wrapped (select auth.uid()) for planner caching
-- - Paired USING + WITH CHECK on all UPDATE policies
-- - Column-level REVOKE on profiles.role to prevent self-escalation

-- Enable RLS on every public table
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.threat_knowledge_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.risk_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.detected_tactics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evidence_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Prevent authenticated users from modifying their own role column
REVOKE UPDATE (role) ON public.profiles FROM authenticated;

-- ---------------------------------------------------------------------------
-- 1. PROFILES
-- ---------------------------------------------------------------------------
CREATE POLICY "profiles_select_own"
    ON public.profiles FOR SELECT
    TO authenticated
    USING ((SELECT auth.uid()) = id);

CREATE POLICY "profiles_update_own"
    ON public.profiles FOR UPDATE
    TO authenticated
    USING ((SELECT auth.uid()) = id)
    WITH CHECK ((SELECT auth.uid()) = id);

-- ---------------------------------------------------------------------------
-- 2. CONVERSATIONS
-- ---------------------------------------------------------------------------
CREATE POLICY "conversations_select_own"
    ON public.conversations FOR SELECT
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "conversations_insert_own"
    ON public.conversations FOR INSERT
    TO authenticated
    WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "conversations_update_own"
    ON public.conversations FOR UPDATE
    TO authenticated
    USING ((SELECT auth.uid()) = user_id)
    WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "conversations_delete_own"
    ON public.conversations FOR DELETE
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 3. MESSAGES
-- ---------------------------------------------------------------------------
CREATE POLICY "messages_select_own"
    ON public.messages FOR SELECT
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "messages_insert_own"
    ON public.messages FOR INSERT
    TO authenticated
    WITH CHECK (
        (SELECT auth.uid()) = user_id
        AND EXISTS (
            SELECT 1 FROM public.conversations c
            WHERE c.id = conversation_id
              AND c.user_id = (SELECT auth.uid())
        )
    );

CREATE POLICY "messages_delete_own"
    ON public.messages FOR DELETE
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 4. RISK ASSESSMENTS
-- ---------------------------------------------------------------------------
CREATE POLICY "risk_assessments_select_own"
    ON public.risk_assessments FOR SELECT
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "risk_assessments_insert_own"
    ON public.risk_assessments FOR INSERT
    TO authenticated
    WITH CHECK (
        (SELECT auth.uid()) = user_id
        AND EXISTS (
            SELECT 1 FROM public.conversations c
            WHERE c.id = conversation_id
              AND c.user_id = (SELECT auth.uid())
        )
    );

CREATE POLICY "risk_assessments_delete_own"
    ON public.risk_assessments FOR DELETE
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 5. MESSAGE ANALYSES
-- ---------------------------------------------------------------------------
CREATE POLICY "message_analyses_select_own"
    ON public.message_analyses FOR SELECT
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "message_analyses_insert_own"
    ON public.message_analyses FOR INSERT
    TO authenticated
    WITH CHECK ((SELECT auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 6. DETECTED TACTICS
-- ---------------------------------------------------------------------------
CREATE POLICY "detected_tactics_select_own"
    ON public.detected_tactics FOR SELECT
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "detected_tactics_insert_own"
    ON public.detected_tactics FOR INSERT
    TO authenticated
    WITH CHECK ((SELECT auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 7. ALERTS
-- ---------------------------------------------------------------------------
CREATE POLICY "alerts_select_own"
    ON public.alerts FOR SELECT
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "alerts_insert_own"
    ON public.alerts FOR INSERT
    TO authenticated
    WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "alerts_update_own"
    ON public.alerts FOR UPDATE
    TO authenticated
    USING ((SELECT auth.uid()) = user_id)
    WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "alerts_delete_own"
    ON public.alerts FOR DELETE
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 8. EVIDENCE FILES
-- ---------------------------------------------------------------------------
CREATE POLICY "evidence_files_select_own"
    ON public.evidence_files FOR SELECT
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "evidence_files_insert_own"
    ON public.evidence_files FOR INSERT
    TO authenticated
    WITH CHECK (
        (SELECT auth.uid()) = user_id
        AND EXISTS (
            SELECT 1 FROM public.conversations c
            WHERE c.id = conversation_id
              AND c.user_id = (SELECT auth.uid())
        )
    );

CREATE POLICY "evidence_files_delete_own"
    ON public.evidence_files FOR DELETE
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 9. THREAT KNOWLEDGE CHUNKS (Read-only for users; writable by analyst_admin)
-- ---------------------------------------------------------------------------
CREATE POLICY "threat_knowledge_select_authenticated"
    ON public.threat_knowledge_chunks FOR SELECT
    TO authenticated
    USING (TRUE);

CREATE POLICY "threat_knowledge_insert_admin"
    ON public.threat_knowledge_chunks FOR INSERT
    TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = (SELECT auth.uid())
              AND p.role = 'analyst_admin'
        )
    );

CREATE POLICY "threat_knowledge_update_admin"
    ON public.threat_knowledge_chunks FOR UPDATE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = (SELECT auth.uid())
              AND p.role = 'analyst_admin'
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = (SELECT auth.uid())
              AND p.role = 'analyst_admin'
        )
    );

CREATE POLICY "threat_knowledge_delete_admin"
    ON public.threat_knowledge_chunks FOR DELETE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = (SELECT auth.uid())
              AND p.role = 'analyst_admin'
        )
    );

-- ---------------------------------------------------------------------------
-- 10. AUDIT LOGS (Users may read own logs; only service_role inserts)
-- ---------------------------------------------------------------------------
CREATE POLICY "audit_logs_select_own"
    ON public.audit_logs FOR SELECT
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);
