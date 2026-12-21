-- =============================================================================
-- ROLLBACK of 20261221000004_pgvector_rag.sql
--
-- Drops the RAG search RPC, HNSW index, and embedding column. Leaves the
-- `vector` extension installed in case other schemas use it.
-- =============================================================================

drop function if exists public.match_threat_knowledge_chunks(
    extensions.vector(384), double precision, integer, text
);

drop index if exists public.threat_knowledge_chunks_embedding_hnsw_idx;

alter table public.threat_knowledge_chunks
    drop column if exists embedding;
