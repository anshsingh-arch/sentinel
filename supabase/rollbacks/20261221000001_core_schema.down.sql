-- =============================================================================
-- ROLLBACK of 20261221000001_core_schema.sql
--
-- !! DESTRUCTIVE: drops every SENTINEL table and ALL user data in them. !!
-- Take a backup first (see supabase/README.md). Run rollbacks in reverse order
-- (5 -> 1); migrations 2-5 must already have been rolled back.
-- =============================================================================

drop trigger if exists on_auth_user_sync_profile on auth.users;

drop table if exists
    public.audit_logs,
    public.evidence_files,
    public.alerts,
    public.detected_tactics,
    public.message_analyses,
    public.risk_assessments,
    public.threat_knowledge_chunks,
    public.messages,
    public.conversations,
    public.profiles
cascade;

drop schema if exists sentinel_internal cascade;

-- Restore Supabase's stock default privileges for objects created in `public`.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
