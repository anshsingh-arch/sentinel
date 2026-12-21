-- =============================================================================
-- SENTINEL migration 3/5: retention, cascading storage cleanup, and purge RPCs
--
-- Behaviour:
--   1. Updating `profiles.retention_days` recalculates `expires_at` on the
--      user's active conversations immediately.
--   2. Deleting an `evidence_files` row (directly or via conversation cascade)
--      records the Storage object path in `sentinel_internal.storage_cleanup_queue`
--      so the backend worker removes the underlying file from Supabase Storage.
--   3. `sentinel_internal.purge_expired_conversations(batch_size)` and
--      `sentinel_internal.purge_expired_audit_logs(days)` run on a schedule
--      (pg_cron or Render cron) under `service_role` only.
--
-- Rollback: supabase/rollbacks/20261221000003_retention_and_deletion.down.sql
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Storage cleanup outbox (private internal schema, never PostgREST-exposed)
-- -----------------------------------------------------------------------------
create table sentinel_internal.storage_cleanup_queue (
    id uuid primary key default gen_random_uuid(),
    bucket_id text not null default 'evidence',
    storage_path text not null,
    queued_at timestamptz not null default now(),
    processed_at timestamptz
);

create index storage_cleanup_queue_pending_idx
    on sentinel_internal.storage_cleanup_queue (queued_at)
    where processed_at is null;

create function sentinel_internal.enqueue_evidence_storage_cleanup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into sentinel_internal.storage_cleanup_queue (bucket_id, storage_path)
    values ('evidence', old.storage_path);
    return old;
end;
$$;
revoke all on function sentinel_internal.enqueue_evidence_storage_cleanup() from public;

create trigger evidence_files_enqueue_storage_cleanup
    after delete on public.evidence_files
    for each row execute function sentinel_internal.enqueue_evidence_storage_cleanup();

-- -----------------------------------------------------------------------------
-- 2. Sync conversation expiry when a user changes their retention_days setting
-- -----------------------------------------------------------------------------
create function sentinel_internal.sync_conversation_expiry_on_retention_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if new.retention_days is distinct from old.retention_days then
        update public.conversations
           set expires_at = created_at + make_interval(days => new.retention_days)
         where user_id = new.id
           and status = 'active';
    end if;
    return new;
end;
$$;
revoke all on function sentinel_internal.sync_conversation_expiry_on_retention_change() from public;

create trigger profiles_sync_conversation_expiry
    after update of retention_days on public.profiles
    for each row execute function sentinel_internal.sync_conversation_expiry_on_retention_change();

-- -----------------------------------------------------------------------------
-- 3. Service-role-only retention purge functions (never callable by end users)
-- -----------------------------------------------------------------------------
create function public.purge_expired_conversations(p_batch_size integer default 100)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_deleted integer := 0;
    v_limit integer := greatest(1, least(coalesce(p_batch_size, 100), 1000));
begin
    with expired as (
        select id
          from public.conversations
         where expires_at is not null
           and expires_at <= now()
         order by expires_at asc
         limit v_limit
    ),
    deleted as (
        delete from public.conversations c
         using expired e
         where c.id = e.id
        returning c.id
    )
    select count(*) into v_deleted from deleted;

    if v_deleted > 0 then
        insert into public.audit_logs (user_id, action, resource_type, context_no_pii)
        values (
            null,
            'retention.purge_conversations',
            'conversations',
            jsonb_build_object('deleted_count', v_deleted)
        );
    end if;

    return v_deleted;
end;
$$;

revoke all on function public.purge_expired_conversations(integer) from public, anon, authenticated;
grant execute on function public.purge_expired_conversations(integer) to service_role;

create function public.purge_expired_audit_logs(p_retention_days integer default 365)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_deleted integer := 0;
    v_days integer := greatest(30, least(coalesce(p_retention_days, 365), 3650));
begin
    with deleted as (
        delete from public.audit_logs
         where created_at < now() - make_interval(days => v_days)
        returning id
    )
    select count(*) into v_deleted from deleted;

    return v_deleted;
end;
$$;

revoke all on function public.purge_expired_audit_logs(integer) from public, anon, authenticated;
grant execute on function public.purge_expired_audit_logs(integer) to service_role;

-- Claim pending storage cleanup items for the backend worker (service_role only)
create function public.claim_storage_cleanup_batch(p_batch_size integer default 100)
returns table (id uuid, bucket_id text, storage_path text)
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_limit integer := greatest(1, least(coalesce(p_batch_size, 100), 500));
begin
    return query
    with picked as (
        select q.id
          from sentinel_internal.storage_cleanup_queue q
         where q.processed_at is null
         order by q.queued_at asc
         limit v_limit
         for update skip locked
    )
    update sentinel_internal.storage_cleanup_queue q
       set processed_at = now()
      from picked p
     where q.id = p.id
    returning q.id, q.bucket_id, q.storage_path;
end;
$$;

revoke all on function public.claim_storage_cleanup_batch(integer) from public, anon, authenticated;
grant execute on function public.claim_storage_cleanup_batch(integer) to service_role;
