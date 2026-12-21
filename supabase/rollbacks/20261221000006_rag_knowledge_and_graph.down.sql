-- Rollback for 20261221000006_rag_knowledge_and_graph.sql
drop function if exists public.match_knowledge_chunks(
    extensions.vector(384), double precision, integer, text, text, text, text
);
drop table if exists public.fraud_kg_edges;
drop table if exists public.fraud_kg_nodes;
drop table if exists public.knowledge_chunks;
drop table if exists public.knowledge_sources;
