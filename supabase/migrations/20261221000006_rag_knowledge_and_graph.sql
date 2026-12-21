-- =============================================================================
-- SENTINEL migration 6/6: Phase 7 Fraud Intelligence, RAG Sources & PG Knowledge Graph
--
-- Extends the existing Supabase PostgreSQL + pgvector architecture with:
-- 1. `public.knowledge_sources` (verified source metadata & reliability)
-- 2. `public.knowledge_chunks` (chunked docs, configurable embedding model/dim, dedup hash)
-- 3. `public.fraud_kg_nodes` & `public.fraud_kg_edges` (PostgreSQL Knowledge Graph:
--    Suspicious phrase -> Behavioural signal -> Psychological tactic -> Scam category -> Action)
-- 4. `public.match_knowledge_chunks` SECURITY INVOKER RPC with metadata filtering
--
-- Rollback: supabase/rollbacks/20261221000006_rag_knowledge_and_graph.down.sql
-- =============================================================================

create table if not exists public.knowledge_sources (
    id uuid primary key default gen_random_uuid(),
    source_title text not null,
    url text not null,
    publication_date date,
    retrieval_date date not null default current_date,
    jurisdiction text not null default 'GLOBAL',
    source_version text not null default '1.0',
    source_type text not null check (
        source_type in (
            'government_cybercrime',
            'banking_guideline',
            'research_paper',
            'scam_pattern',
            'psychological_taxonomy',
            'romance_sextortion_guidance'
        )
    ),
    reliability_assessment text not null check (
        reliability_assessment in (
            'official_authority',
            'peer_reviewed',
            'verified_industry',
            'community_advisory'
        )
    ),
    content_hash text not null,
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (source_title, jurisdiction, source_version)
);

create table if not exists public.knowledge_chunks (
    id uuid primary key default gen_random_uuid(),
    source_id uuid not null references public.knowledge_sources(id) on delete cascade,
    chunk_index integer not null check (chunk_index >= 0),
    domain text not null check (
        domain in (
            'financial_scam',
            'honey_trap',
            'sextortion',
            'psychological_manipulation'
        )
    ),
    tactic_code text not null,
    title text not null,
    content text not null,
    guidance text not null,
    content_hash text not null,
    embedding_model text not null default 'intfloat/multilingual-e5-small',
    embedding_dim integer not null default 384 check (embedding_dim > 0),
    embedding extensions.vector(384),
    metadata jsonb not null default '{}'::jsonb,
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (source_id, content_hash)
);

create index if not exists knowledge_chunks_domain_active_idx
    on public.knowledge_chunks (domain, is_active);

create index if not exists knowledge_chunks_embedding_model_idx
    on public.knowledge_chunks (embedding_model, embedding_dim);

create index if not exists knowledge_chunks_embedding_hnsw_idx
    on public.knowledge_chunks
    using hnsw (embedding extensions.vector_cosine_ops)
    with (m = 16, ef_construction = 64);

-- PostgreSQL Knowledge Graph tables (no external graph DB required)
create table if not exists public.fraud_kg_nodes (
    id uuid primary key default gen_random_uuid(),
    node_type text not null check (
        node_type in (
            'suspicious_phrase',
            'behavioural_signal',
            'psychological_tactic',
            'scam_category',
            'safety_action'
        )
    ),
    canonical_key text not null,
    label text not null,
    metadata jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    unique (node_type, canonical_key)
);

create table if not exists public.fraud_kg_edges (
    id uuid primary key default gen_random_uuid(),
    from_node_id uuid not null references public.fraud_kg_nodes(id) on delete cascade,
    to_node_id uuid not null references public.fraud_kg_nodes(id) on delete cascade,
    relation_type text not null check (
        relation_type in (
            'INDICATES_SIGNAL',
            'USES_TACTIC',
            'BELONGS_TO_CATEGORY',
            'RECOMMENDS_ACTION'
        )
    ),
    weight double precision not null default 1.0 check (weight >= 0.0 and weight <= 1.0),
    source_id uuid references public.knowledge_sources(id) on delete set null,
    created_at timestamptz not null default now(),
    unique (from_node_id, to_node_id, relation_type)
);

create index if not exists fraud_kg_edges_from_idx on public.fraud_kg_edges (from_node_id);
create index if not exists fraud_kg_edges_to_idx on public.fraud_kg_edges (to_node_id);

-- Row Level Security: authenticated users read active verified knowledge; service_role writes
alter table public.knowledge_sources enable row level security;
alter table public.knowledge_chunks enable row level security;
alter table public.fraud_kg_nodes enable row level security;
alter table public.fraud_kg_edges enable row level security;

create policy knowledge_sources_read_authenticated on public.knowledge_sources
    for select to authenticated using (is_active = true);

create policy knowledge_chunks_read_authenticated on public.knowledge_chunks
    for select to authenticated using (is_active = true);

create policy fraud_kg_nodes_read_authenticated on public.fraud_kg_nodes
    for select to authenticated using (true);

create policy fraud_kg_edges_read_authenticated on public.fraud_kg_edges
    for select to authenticated using (true);

grant select on public.knowledge_sources, public.knowledge_chunks,
    public.fraud_kg_nodes, public.fraud_kg_edges to authenticated;
grant all on public.knowledge_sources, public.knowledge_chunks,
    public.fraud_kg_nodes, public.fraud_kg_edges to service_role;

-- Vector similarity + metadata-filtered retrieval RPC (SECURITY INVOKER preserves RLS)
create or replace function public.match_knowledge_chunks(
    query_embedding extensions.vector(384),
    match_threshold double precision default 0.30,
    match_count integer default 5,
    filter_domain text default null,
    filter_jurisdiction text default null,
    filter_source_type text default null,
    filter_embedding_model text default null
)
returns table (
    chunk_id uuid,
    source_id uuid,
    source_title text,
    source_url text,
    publication_date date,
    retrieval_date date,
    jurisdiction text,
    source_version text,
    source_type text,
    reliability_assessment text,
    domain text,
    tactic_code text,
    title text,
    content text,
    guidance text,
    similarity double precision
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
    select
        kc.id as chunk_id,
        ks.id as source_id,
        ks.source_title,
        ks.url as source_url,
        ks.publication_date,
        ks.retrieval_date,
        ks.jurisdiction,
        ks.source_version,
        ks.source_type,
        ks.reliability_assessment,
        kc.domain,
        kc.tactic_code,
        kc.title,
        kc.content,
        kc.guidance,
        1 - (kc.embedding <=> query_embedding) as similarity
    from public.knowledge_chunks kc
    join public.knowledge_sources ks on ks.id = kc.source_id
    where kc.is_active = true
      and ks.is_active = true
      and kc.embedding is not null
      and (filter_domain is null or kc.domain = filter_domain)
      and (filter_jurisdiction is null or ks.jurisdiction = filter_jurisdiction or ks.jurisdiction = 'GLOBAL')
      and (filter_source_type is null or ks.source_type = filter_source_type)
      and (filter_embedding_model is null or kc.embedding_model = filter_embedding_model)
      and (1 - (kc.embedding <=> query_embedding)) >= match_threshold
    order by kc.embedding <=> query_embedding asc
    limit greatest(1, least(coalesce(match_count, 5), 20));
$$;

revoke all on function public.match_knowledge_chunks(
    extensions.vector(384), double precision, integer, text, text, text, text
) from public, anon;

grant execute on function public.match_knowledge_chunks(
    extensions.vector(384), double precision, integer, text, text, text, text
) to authenticated, service_role;
