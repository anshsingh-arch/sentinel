-- =============================================================================
-- SENTINEL migration 4/5: pgvector extension, HNSW index, and RAG search RPC
--
-- Configures `extensions.vector(384)` matching `intfloat/multilingual-e5-small`.
-- `match_threat_knowledge_chunks` runs as SECURITY INVOKER so RLS on
-- `public.threat_knowledge_chunks` is always respected.
--
-- Rollback: supabase/rollbacks/20261221000004_pgvector_rag.down.sql
-- =============================================================================

create schema if not exists extensions;
grant usage on schema extensions to authenticated, service_role;

create extension if not exists vector with schema extensions;

alter table public.threat_knowledge_chunks
    add column if not exists embedding extensions.vector(384);

create index if not exists threat_knowledge_chunks_embedding_hnsw_idx
    on public.threat_knowledge_chunks
    using hnsw (embedding extensions.vector_cosine_ops)
    with (m = 16, ef_construction = 64);

create or replace function public.match_threat_knowledge_chunks(
    query_embedding extensions.vector(384),
    match_threshold double precision default 0.45,
    match_count integer default 5,
    filter_domain text default null
)
returns table (
    id uuid,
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
        tkc.id,
        tkc.domain,
        tkc.tactic_code,
        tkc.title,
        tkc.content,
        tkc.guidance,
        1 - (tkc.embedding <=> query_embedding) as similarity
    from public.threat_knowledge_chunks tkc
    where tkc.embedding is not null
      and (filter_domain is null or tkc.domain = filter_domain)
      and (1 - (tkc.embedding <=> query_embedding)) >= match_threshold
    order by tkc.embedding <=> query_embedding asc
    limit greatest(1, least(coalesce(match_count, 5), 20));
$$;

revoke all on function public.match_threat_knowledge_chunks(
    extensions.vector(384), double precision, integer, text
) from public, anon;

grant execute on function public.match_threat_knowledge_chunks(
    extensions.vector(384), double precision, integer, text
) to authenticated, service_role;
