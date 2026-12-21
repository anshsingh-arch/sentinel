-- =============================================================================
-- ROLLBACK of 20261221000003_retention_and_deletion.sql
-- =============================================================================

drop function if exists public.claim_storage_cleanup_batch(integer);
drop function if exists public.purge_expired_audit_logs(integer);
drop function if exists public.purge_expired_conversations(integer);

drop trigger if exists profiles_sync_conversation_expiry on public.profiles;
drop function if exists sentinel_internal.sync_conversation_expiry_on_retention_change();

drop trigger if exists evidence_files_enqueue_storage_cleanup on public.evidence_files;
drop function if exists sentinel_internal.enqueue_evidence_storage_cleanup();

drop table if exists sentinel_internal.storage_cleanup_queue;
