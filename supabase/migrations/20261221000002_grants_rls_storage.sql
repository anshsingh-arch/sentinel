-- =============================================================================
-- SENTINEL migration 2/5: grants, Row Level Security, evidence storage
--
-- Access model
--   anon            nothing, anywhere.
--   authenticated   end-user JWT (reachable by anyone holding the public key via
--                   PostgREST, so it is treated as hostile):
--                     * SELECT own rows,
--                     * write only genuine user intent, column by column.
--                   Derived data (assessments, tactics, alerts, evidence rows,
--                   audit logs, knowledge) is read-only for users.
--   service_role    FastAPI "system" client only (never shipped to a browser).
--                   Least privilege: only the writes the backend performs on
--                   derived data. It has BYPASSRLS, so its grants ARE its limits.
--
-- RLS is enabled on every table and is never disabled or bypassed by policy.
-- Rollback: supabase/rollbacks/20261221000002_grants_rls_storage.down.sql
-- =============================================================================

grant usage on schema public to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- authenticated: table / column privileges
-- -----------------------------------------------------------------------------
grant select on public.profiles to authenticated;
grant update (retention_days, ephemeral_default, alert_preferences) on public.profiles to authenticated;

grant select, delete on public.conversations to authenticated;
grant insert (user_id, title, source_channel) on public.conversations to authenticated;
grant update (title, status) on public.conversations to authenticated;

grant select on public.messages to authenticated;
grant insert (conversation_id, user_id, sender_role, content_raw, content_redacted,
              language_hint, metadata, sent_at)
    on public.messages to authenticated;

grant select on public.message_analyses to authenticated;
grant select on public.risk_assessments to authenticated;
grant select on public.detected_tactics to authenticated;

grant select on public.alerts to authenticated;
grant update (status) on public.alerts to authenticated;

grant select, delete on public.evidence_files to authenticated;
grant select on public.audit_logs to authenticated;
grant select on public.threat_knowledge_chunks to authenticated;

-- -----------------------------------------------------------------------------
-- service_role: least-privilege system writes
-- -----------------------------------------------------------------------------
grant select on public.profiles to service_role;
grant select on public.messages to service_role;
grant select on public.conversations to service_role;
grant update (latest_risk_score, latest_severity) on public.conversations to service_role;

grant select, insert on public.risk_assessments to service_role;
grant select, insert on public.message_analyses to service_role;
grant select, insert on public.detected_tactics to service_role;
grant select, insert on public.alerts to service_role;
grant select, insert, delete on public.evidence_files to service_role;
grant select, insert on public.audit_logs to service_role;
grant select, insert, update, delete on public.threat_knowledge_chunks to service_role;

-- -----------------------------------------------------------------------------
-- RLS policies (authenticated only; (select auth.uid()) is cached per statement)
-- -----------------------------------------------------------------------------
-- profiles
create policy profiles_select_own on public.profiles
    for select to authenticated
    using ((select auth.uid()) = id);

create policy profiles_update_own on public.profiles
    for update to authenticated
    using ((select auth.uid()) = id)
    with check ((select auth.uid()) = id);

-- conversations
create policy conversations_select_own on public.conversations
    for select to authenticated
    using ((select auth.uid()) = user_id);

create policy conversations_insert_own on public.conversations
    for insert to authenticated
    with check ((select auth.uid()) = user_id);

create policy conversations_update_own on public.conversations
    for update to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

create policy conversations_delete_own on public.conversations
    for delete to authenticated
    using ((select auth.uid()) = user_id);

-- messages: append-only for users. (The composite FK already guarantees the
-- conversation belongs to the same user; the policy states it independently.)
create policy messages_select_own on public.messages
    for select to authenticated
    using ((select auth.uid()) = user_id);

create policy messages_insert_own on public.messages
    for insert to authenticated
    with check ((select auth.uid()) = user_id);

-- derived analysis data: read-only
create policy message_analyses_select_own on public.message_analyses
    for select to authenticated
    using ((select auth.uid()) = user_id);

create policy risk_assessments_select_own on public.risk_assessments
    for select to authenticated
    using ((select auth.uid()) = user_id);

create policy detected_tactics_select_own on public.detected_tactics
    for select to authenticated
    using ((select auth.uid()) = user_id);

-- alerts: read, and acknowledge/dismiss (status column only)
create policy alerts_select_own on public.alerts
    for select to authenticated
    using ((select auth.uid()) = user_id);

create policy alerts_update_own on public.alerts
    for update to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

-- evidence metadata: read and remove only (rows are registered by the backend)
create policy evidence_files_select_own on public.evidence_files
    for select to authenticated
    using ((select auth.uid()) = user_id);

create policy evidence_files_delete_own on public.evidence_files
    for delete to authenticated
    using ((select auth.uid()) = user_id);

-- audit trail: users can read their own entries
create policy audit_logs_select_own on public.audit_logs
    for select to authenticated
    using ((select auth.uid()) = user_id);

-- curated knowledge: readable by any signed-in user, writable by nobody via RLS
-- (no write grants exist; ingestion goes through the backend's system client)
create policy threat_knowledge_chunks_select_authenticated on public.threat_knowledge_chunks
    for select to authenticated
    using (true);

-- -----------------------------------------------------------------------------
-- Private evidence bucket + per-user folder isolation
-- Object key convention: <user_id>/<conversation_id>/<file>
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
    'evidence', 'evidence', false, 5242880,
    array['image/png', 'image/jpeg', 'image/webp', 'text/plain', 'application/json']
)
on conflict (id) do update set
    public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy evidence_objects_select_own on storage.objects
    for select to authenticated
    using (bucket_id = 'evidence' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy evidence_objects_insert_own on storage.objects
    for insert to authenticated
    with check (bucket_id = 'evidence' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Storage upsert needs INSERT + SELECT + UPDATE.
create policy evidence_objects_update_own on storage.objects
    for update to authenticated
    using (bucket_id = 'evidence' and (storage.foldername(name))[1] = (select auth.uid())::text)
    with check (bucket_id = 'evidence' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy evidence_objects_delete_own on storage.objects
    for delete to authenticated
    using (bucket_id = 'evidence' and (storage.foldername(name))[1] = (select auth.uid())::text);
