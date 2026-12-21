-- =============================================================================
-- SENTINEL migration 1/5: core schema
--
-- Tables, composite tenant-consistency foreign keys, constraints, indexes and
-- row-level triggers. Every table is created with RLS ENABLED and with ALL
-- privileges revoked from anon/authenticated/service_role. Migration 2 grants
-- back exactly what each role needs. Nothing is reachable between the two.
--
-- Depends on: Supabase `auth.users`.
-- Rollback:   supabase/rollbacks/20261221000001_core_schema.down.sql
-- =============================================================================

-- Private schema for trigger/helper functions. Not exposed through PostgREST.
create schema if not exists sentinel_internal;
revoke all on schema sentinel_internal from public;

-- Future tables/functions must NOT be auto-exposed to API roles. Supabase's
-- default privileges grant ALL to anon/authenticated/service_role on every new
-- public table; undo that so access is always an explicit, reviewed GRANT.
alter default privileges in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Helper trigger functions (all pin search_path; none is exposed as an RPC)
-- -----------------------------------------------------------------------------
create function sentinel_internal.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.updated_at := now();
    return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- profiles: 1:1 with auth.users
-- `role` is a read-only MIRROR of auth.users.raw_app_meta_data->>'role'
-- (server-controlled). It is never writable by end users and never derived
-- from user_metadata.
-- -----------------------------------------------------------------------------
create table public.profiles (
    id uuid primary key references auth.users (id) on delete cascade,
    role text not null default 'user' check (role in ('user', 'analyst_admin')),
    retention_days integer not null default 30 check (retention_days between 1 and 365),
    ephemeral_default boolean not null default false,
    alert_preferences jsonb not null default '{"min_severity": "HIGH", "in_app": true}'::jsonb
        check (jsonb_typeof(alert_preferences) = 'object' and octet_length(alert_preferences::text) <= 2048),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
    before update on public.profiles
    for each row execute function sentinel_internal.set_updated_at();

create function sentinel_internal.sync_profile_from_auth()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_role text := case when new.raw_app_meta_data ->> 'role' = 'analyst_admin'
                        then 'analyst_admin' else 'user' end;
begin
    insert into public.profiles (id, role)
    values (new.id, v_role)
    on conflict (id) do update
        set role = excluded.role
        where public.profiles.role is distinct from excluded.role;
    return new;
end;
$$;
revoke all on function sentinel_internal.sync_profile_from_auth() from public;

create trigger on_auth_user_sync_profile
    after insert or update of raw_app_meta_data on auth.users
    for each row execute function sentinel_internal.sync_profile_from_auth();

-- Users that existed before this migration
insert into public.profiles (id, role)
select u.id,
       case when u.raw_app_meta_data ->> 'role' = 'analyst_admin' then 'analyst_admin' else 'user' end
from auth.users u
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- conversations
-- -----------------------------------------------------------------------------
create table public.conversations (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.profiles (id) on delete cascade,
    title text not null default 'Untitled Conversation' check (char_length(title) between 1 and 200),
    source_channel text not null default 'manual'
        check (source_channel in ('manual', 'whatsapp_export', 'sms', 'email', 'live_ws')),
    status text not null default 'active' check (status in ('active', 'archived', 'deleted')),
    message_count integer not null default 0 check (message_count >= 0),
    latest_risk_score integer not null default 0 check (latest_risk_score between 0 and 100),
    latest_severity text not null default 'LOW'
        check (latest_severity in ('LOW', 'MODERATE', 'HIGH', 'CRITICAL')),
    expires_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    -- Target of the composite (id, user_id) tenant-consistency foreign keys
    constraint conversations_id_user_key unique (id, user_id)
);

create index conversations_user_updated_idx on public.conversations (user_id, updated_at desc);
create index conversations_user_severity_idx on public.conversations (user_id, latest_severity);
create index conversations_expires_at_idx on public.conversations (expires_at) where expires_at is not null;

create trigger conversations_set_updated_at
    before update on public.conversations
    for each row execute function sentinel_internal.set_updated_at();

-- expires_at is derived from the owner's retention preference at creation time.
-- (SECURITY DEFINER only so the owner's profile can be read regardless of RLS;
-- the value is used for the new row and never returned to the caller.)
create function sentinel_internal.set_conversation_expiry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_days integer;
begin
    if new.expires_at is null then
        select retention_days into v_days from public.profiles where id = new.user_id;
        new.expires_at := now() + make_interval(days => coalesce(v_days, 30));
    end if;
    return new;
end;
$$;
revoke all on function sentinel_internal.set_conversation_expiry() from public;

create trigger conversations_set_expiry
    before insert on public.conversations
    for each row execute function sentinel_internal.set_conversation_expiry();

-- -----------------------------------------------------------------------------
-- messages (immutable once written; removed only through their conversation)
-- -----------------------------------------------------------------------------
create table public.messages (
    id uuid primary key default gen_random_uuid(),
    conversation_id uuid not null,
    user_id uuid not null,
    sequence_no integer not null check (sequence_no >= 1),
    sender_role text not null default 'unknown' check (sender_role in ('user', 'counterparty', 'unknown')),
    content_raw text not null check (char_length(content_raw) between 1 and 10000),
    content_redacted text not null check (char_length(content_redacted) between 1 and 20000),
    language_hint text not null default 'unknown' check (char_length(language_hint) <= 16),
    metadata jsonb not null default '{}'::jsonb
        check (jsonb_typeof(metadata) = 'object' and octet_length(metadata::text) <= 4096),
    sent_at timestamptz,
    created_at timestamptz not null default now(),
    -- A message can only belong to a conversation owned by the same user.
    constraint messages_conversation_owner_fk foreign key (conversation_id, user_id)
        references public.conversations (id, user_id) on delete cascade,
    constraint messages_conversation_seq_key unique (conversation_id, user_id, sequence_no),
    constraint messages_id_scope_key unique (id, conversation_id, user_id)
);

-- Race-free, gap-free per-conversation sequence numbers. The row lock taken by
-- the UPDATE serialises concurrent appends (REST + WebSocket) and also works
-- for multi-row inserts. It also keeps message_count / updated_at current.
create function sentinel_internal.assign_message_sequence()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_seq integer;
    v_caller uuid := (select auth.uid());
begin
    -- Fail before touching any other tenant's row.
    if v_caller is not null and new.user_id <> v_caller then
        raise insufficient_privilege using message = 'new row violates row-level security policy';
    end if;

    update public.conversations
       set message_count = message_count + 1
     where id = new.conversation_id
       and user_id = new.user_id
    returning message_count into v_seq;

    if v_seq is null then
        raise foreign_key_violation using message = 'conversation does not exist for this user';
    end if;

    new.sequence_no := v_seq;
    return new;
end;
$$;
revoke all on function sentinel_internal.assign_message_sequence() from public;

create trigger messages_assign_sequence
    before insert on public.messages
    for each row execute function sentinel_internal.assign_message_sequence();

-- -----------------------------------------------------------------------------
-- threat_knowledge_chunks (curated RAG playbooks; the embedding column and the
-- HNSW index are added by the pgvector migration)
-- -----------------------------------------------------------------------------
create table public.threat_knowledge_chunks (
    id uuid primary key default gen_random_uuid(),
    domain text not null
        check (domain in ('financial_scam', 'honey_trap', 'sextortion', 'psychological_manipulation')),
    tactic_code text not null check (tactic_code ~ '^[A-Z][A-Z0-9_]{1,79}$'),
    title text not null check (char_length(title) between 3 and 200),
    content text not null check (char_length(content) between 10 and 4000),
    guidance text not null check (char_length(guidance) between 10 and 2000),
    metadata jsonb not null default '{}'::jsonb
        check (jsonb_typeof(metadata) = 'object' and octet_length(metadata::text) <= 4096),
    version text not null default 'v1' check (char_length(version) between 1 and 32),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint threat_knowledge_chunks_tactic_version_key unique (tactic_code, version)
);

create index threat_knowledge_chunks_domain_idx on public.threat_knowledge_chunks (domain);

create trigger threat_knowledge_chunks_set_updated_at
    before update on public.threat_knowledge_chunks
    for each row execute function sentinel_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- risk_assessments (system-written, immutable snapshots)
-- -----------------------------------------------------------------------------
create table public.risk_assessments (
    id uuid primary key default gen_random_uuid(),
    conversation_id uuid not null,
    user_id uuid not null,
    up_to_sequence_no integer not null check (up_to_sequence_no >= 1),
    overall_score integer not null check (overall_score between 0 and 100),
    severity text not null check (severity in ('LOW', 'MODERATE', 'HIGH', 'CRITICAL')),
    domain_scores jsonb not null
        check (jsonb_typeof(domain_scores) = 'object'
               and domain_scores ?& array['financial_scam', 'honey_trap', 'sextortion', 'psychological_manipulation']),
    escalation_delta double precision not null default 0,
    confidence_band text not null check (confidence_band in ('LOW', 'MEDIUM', 'HIGH')),
    summary_explanation text not null check (char_length(summary_explanation) <= 4000),
    recommended_actions jsonb not null default '[]'::jsonb check (jsonb_typeof(recommended_actions) = 'array'),
    degraded_mode boolean not null default false,
    pipeline_version text not null default 'v1.0.0' check (char_length(pipeline_version) <= 64),
    created_at timestamptz not null default now(),
    constraint risk_assessments_conversation_owner_fk foreign key (conversation_id, user_id)
        references public.conversations (id, user_id) on delete cascade,
    constraint risk_assessments_scope_key unique (id, conversation_id, user_id)
);

create index risk_assessments_conversation_idx
    on public.risk_assessments (conversation_id, user_id, created_at desc);

-- -----------------------------------------------------------------------------
-- message_analyses (per-message detail of an assessment)
-- -----------------------------------------------------------------------------
create table public.message_analyses (
    id uuid primary key default gen_random_uuid(),
    message_id uuid not null,
    assessment_id uuid not null,
    conversation_id uuid not null,
    user_id uuid not null,
    heuristic_hits jsonb not null default '[]'::jsonb check (jsonb_typeof(heuristic_hits) = 'array'),
    classifier_scores jsonb not null default '{}'::jsonb check (jsonb_typeof(classifier_scores) = 'object'),
    highlighted_spans jsonb not null default '[]'::jsonb check (jsonb_typeof(highlighted_spans) = 'array'),
    created_at timestamptz not null default now(),
    -- Message and assessment must belong to the same conversation and user.
    constraint message_analyses_message_fk foreign key (message_id, conversation_id, user_id)
        references public.messages (id, conversation_id, user_id) on delete cascade,
    constraint message_analyses_assessment_fk foreign key (assessment_id, conversation_id, user_id)
        references public.risk_assessments (id, conversation_id, user_id) on delete cascade
);

create index message_analyses_message_idx on public.message_analyses (message_id, conversation_id, user_id);
create index message_analyses_assessment_idx on public.message_analyses (assessment_id, conversation_id, user_id);

-- -----------------------------------------------------------------------------
-- detected_tactics
-- -----------------------------------------------------------------------------
create table public.detected_tactics (
    id uuid primary key default gen_random_uuid(),
    assessment_id uuid not null,
    conversation_id uuid not null,
    user_id uuid not null,
    knowledge_chunk_id uuid references public.threat_knowledge_chunks (id) on delete set null,
    domain text not null
        check (domain in ('financial_scam', 'honey_trap', 'sextortion', 'psychological_manipulation')),
    tactic_code text not null check (char_length(tactic_code) between 1 and 80),
    signal_strength double precision not null check (signal_strength between 0 and 1),
    evidence_quote_redacted text not null check (char_length(evidence_quote_redacted) <= 2000),
    created_at timestamptz not null default now(),
    constraint detected_tactics_assessment_fk foreign key (assessment_id, conversation_id, user_id)
        references public.risk_assessments (id, conversation_id, user_id) on delete cascade
);

create index detected_tactics_assessment_idx on public.detected_tactics (assessment_id, conversation_id, user_id);
create index detected_tactics_chunk_idx on public.detected_tactics (knowledge_chunk_id)
    where knowledge_chunk_id is not null;

-- -----------------------------------------------------------------------------
-- alerts (created by the system; users may only acknowledge / dismiss)
-- -----------------------------------------------------------------------------
create table public.alerts (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null,
    conversation_id uuid not null,
    assessment_id uuid not null,
    severity text not null check (severity in ('HIGH', 'CRITICAL')),
    status text not null default 'open' check (status in ('open', 'acknowledged', 'dismissed')),
    title text not null check (char_length(title) between 1 and 200),
    guidance_summary text not null check (char_length(guidance_summary) <= 2000),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    resolved_at timestamptz,
    constraint alerts_assessment_fk foreign key (assessment_id, conversation_id, user_id)
        references public.risk_assessments (id, conversation_id, user_id) on delete cascade,
    -- At most one alert per assessment.
    constraint alerts_assessment_once_key unique (assessment_id, conversation_id, user_id),
    constraint alerts_resolution_consistent
        check ((status = 'open' and resolved_at is null) or (status <> 'open' and resolved_at is not null))
);

create index alerts_user_status_idx on public.alerts (user_id, status, created_at desc);

create function sentinel_internal.set_alert_resolution()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if new.status = 'open' then
        new.resolved_at := null;
    elsif tg_op = 'UPDATE' then
        if old.status = new.status then
            new.resolved_at := old.resolved_at;
        else
            new.resolved_at := now();
        end if;
    else
        new.resolved_at := now();
    end if;
    return new;
end;
$$;

create trigger alerts_set_resolution
    before insert or update on public.alerts
    for each row execute function sentinel_internal.set_alert_resolution();

create trigger alerts_set_updated_at
    before update on public.alerts
    for each row execute function sentinel_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- evidence_files (metadata registry; objects live in the private `evidence` bucket)
-- -----------------------------------------------------------------------------
create table public.evidence_files (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null,
    conversation_id uuid not null,
    storage_path text not null,
    mime_type text not null
        check (mime_type in ('image/png', 'image/jpeg', 'image/webp', 'text/plain', 'application/json')),
    size_bytes bigint not null check (size_bytes between 1 and 5242880),
    sha256_hash text not null check (sha256_hash ~ '^[0-9a-f]{64}$'),
    created_at timestamptz not null default now(),
    constraint evidence_files_conversation_owner_fk foreign key (conversation_id, user_id)
        references public.conversations (id, user_id) on delete cascade,
    constraint evidence_files_storage_path_key unique (storage_path),
    -- Object keys must be <user_id>/<conversation_id>/<file>
    constraint evidence_files_path_scope check (
        split_part(storage_path, '/', 1) = user_id::text
        and split_part(storage_path, '/', 2) = conversation_id::text
        and split_part(storage_path, '/', 3) <> ''
    )
);

create index evidence_files_conversation_idx on public.evidence_files (conversation_id, user_id);

-- -----------------------------------------------------------------------------
-- audit_logs (append-only; contains no PII by contract)
-- -----------------------------------------------------------------------------
create table public.audit_logs (
    id uuid primary key default gen_random_uuid(),
    user_id uuid references public.profiles (id) on delete set null,
    action text not null check (char_length(action) between 1 and 100),
    resource_type text not null check (char_length(resource_type) between 1 and 100),
    resource_id uuid,
    context_no_pii jsonb not null default '{}'::jsonb
        check (jsonb_typeof(context_no_pii) = 'object' and octet_length(context_no_pii::text) <= 4096),
    created_at timestamptz not null default now()
);

create index audit_logs_user_created_idx on public.audit_logs (user_id, created_at desc);
create index audit_logs_created_idx on public.audit_logs (created_at);

-- -----------------------------------------------------------------------------
-- Lock everything down immediately: RLS on, no API-role privileges yet.
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.threat_knowledge_chunks enable row level security;
alter table public.risk_assessments enable row level security;
alter table public.message_analyses enable row level security;
alter table public.detected_tactics enable row level security;
alter table public.alerts enable row level security;
alter table public.evidence_files enable row level security;
alter table public.audit_logs enable row level security;

revoke all on table
    public.profiles, public.conversations, public.messages, public.threat_knowledge_chunks,
    public.risk_assessments, public.message_analyses, public.detected_tactics,
    public.alerts, public.evidence_files, public.audit_logs
from anon, authenticated, service_role;
