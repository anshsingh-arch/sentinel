-- =============================================================================
-- ROLLBACK of 20261221000002_grants_rls_storage.sql
--
-- Removes policies and grants (tables stay, fully locked down again).
-- The `evidence` bucket itself is NOT deleted here: Supabase blocks direct SQL
-- deletes from storage tables. Empty and delete it through the Storage API or
-- dashboard if you really want it gone.
-- =============================================================================

drop policy if exists evidence_objects_delete_own on storage.objects;
drop policy if exists evidence_objects_update_own on storage.objects;
drop policy if exists evidence_objects_insert_own on storage.objects;
drop policy if exists evidence_objects_select_own on storage.objects;

drop policy if exists threat_knowledge_chunks_select_authenticated on public.threat_knowledge_chunks;
drop policy if exists audit_logs_select_own on public.audit_logs;
drop policy if exists evidence_files_delete_own on public.evidence_files;
drop policy if exists evidence_files_select_own on public.evidence_files;
drop policy if exists alerts_update_own on public.alerts;
drop policy if exists alerts_select_own on public.alerts;
drop policy if exists detected_tactics_select_own on public.detected_tactics;
drop policy if exists risk_assessments_select_own on public.risk_assessments;
drop policy if exists message_analyses_select_own on public.message_analyses;
drop policy if exists messages_insert_own on public.messages;
drop policy if exists messages_select_own on public.messages;
drop policy if exists conversations_delete_own on public.conversations;
drop policy if exists conversations_update_own on public.conversations;
drop policy if exists conversations_insert_own on public.conversations;
drop policy if exists conversations_select_own on public.conversations;
drop policy if exists profiles_update_own on public.profiles;
drop policy if exists profiles_select_own on public.profiles;

revoke all on table
    public.profiles, public.conversations, public.messages, public.threat_knowledge_chunks,
    public.risk_assessments, public.message_analyses, public.detected_tactics,
    public.alerts, public.evidence_files, public.audit_logs
from authenticated, service_role;

revoke usage on schema public from service_role;
