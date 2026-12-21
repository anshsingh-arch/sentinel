"""Phase 7 RAG Pipeline: Retrieves verified knowledge, traverses PG KG, separates AI narrative."""

from __future__ import annotations

from app.ai.heuristics import HeuristicHit
from app.ai.rag.ingestion import sanitize_untrusted_knowledge_text
from app.ai.rag.knowledge_graph import FraudKnowledgeGraph
from app.ai.rag.knowledge_store import FraudKnowledgeStore
from app.schemas.common import ThreatDomain
from app.schemas.rag import (
    RAGIntelligenceResult,
    VerifiedSourceReference,
)


class FraudRAGPipeline:
    """Connects detection findings -> vector retrieval -> KG chains -> safe explanation."""

    def __init__(
        self,
        store: FraudKnowledgeStore,
        graph: FraudKnowledgeGraph,
    ) -> None:
        self._store = store
        self._graph = graph

    @property
    def store(self) -> FraudKnowledgeStore:
        return self._store

    @property
    def graph(self) -> FraudKnowledgeGraph:
        return self._graph

    async def enrich_analysis(
        self,
        hits: list[HeuristicHit],
        *,
        detected_category: str,
        redacted_window_text: str,
        jurisdiction: str | None = None,
        top_k: int = 3,
    ) -> RAGIntelligenceResult:
        """Retrieve verified sources and graph chains, strictly separating facts from AI prose."""
        tactic_codes = list(dict.fromkeys(h.tactic_code for h in hits))
        quotes_by_tactic = {h.tactic_code: h.evidence_quote for h in hits}

        # Build targeted retrieval query from detected findings + redacted conversation window
        query_parts = [redacted_window_text]
        if tactic_codes:
            query_parts.append(" ".join(tactic_codes))
        query = " ".join(p for p in query_parts if p).strip()

        filter_domain: ThreatDomain | None = None
        if detected_category in (
            "financial_scam",
            "honey_trap",
            "sextortion",
            "psychological_manipulation",
        ):
            filter_domain = detected_category  # type: ignore[assignment]

        retrieved = await self._store.search(
            query,
            top_k=top_k,
            min_similarity=0.05,
            domain=filter_domain,
            jurisdiction=jurisdiction,
            boost_tactics=set(tactic_codes),
        )
        # Fallback without domain filter if strict domain filter returned nothing
        if not retrieved and query:
            retrieved = await self._store.search(
                query,
                top_k=top_k,
                min_similarity=0.05,
                jurisdiction=jurisdiction,
                boost_tactics=set(tactic_codes),
            )

        verified_refs: list[VerifiedSourceReference] = []
        for rec in retrieved:
            safe_excerpt, _ = sanitize_untrusted_knowledge_text(rec.content)
            safe_guidance, _ = sanitize_untrusted_knowledge_text(rec.guidance)
            verified_refs.append(
                VerifiedSourceReference(
                    chunk_id=rec.chunk_id,
                    source_title=rec.source.source_title,
                    url=rec.source.url,
                    publication_date=rec.source.publication_date,
                    retrieval_date=rec.source.retrieval_date,
                    jurisdiction=rec.source.jurisdiction,
                    source_version=rec.source.source_version,
                    source_type=rec.source.source_type,
                    reliability_assessment=rec.source.reliability_assessment,
                    domain=rec.domain,
                    tactic_code=rec.tactic_code,
                    verified_excerpt=safe_excerpt,
                    official_guidance=safe_guidance,
                    similarity=rec.similarity,
                )
            )

        chains = self._graph.query_chains(
            tactic_codes=tactic_codes if tactic_codes else None,
            scam_category=filter_domain if not tactic_codes else None,
            observed_quotes_by_tactic=quotes_by_tactic,
        )

        # AI-generated interpretation strictly separated from verified_sources
        if verified_refs and tactic_codes:
            source_titles = ", ".join(dict.fromkeys(r.source_title for r in verified_refs[:2]))
            top_tactics = ", ".join(tactic_codes[:3])
            ai_explanation = (
                f"[AI Interpretation] Detected behavioural pattern(s) ({top_tactics}) "
                f"align with documented fraud guidance from {source_titles}. "
                "Review the separated verified source excerpts and knowledge-graph chains "
                "for official protective steps."
            )
        elif verified_refs:
            ai_explanation = (
                "[AI Interpretation] No high-confidence scam indicators were triggered, "
                f"though general reference guidance from {verified_refs[0].source_title} "
                "is attached for awareness."
            )
        else:
            ai_explanation = (
                "[AI Interpretation] No matching verified fraud advisories were retrieved "
                "for this conversation window."
            )

        return RAGIntelligenceResult(
            verified_sources=verified_refs,
            ai_contextual_explanation=ai_explanation,
            knowledge_graph_chains=chains[:5],
            retrieval_model=self._store.embedding_model,
            embedding_dimension=self._store.embedding_dimension,
            prompt_injection_sanitized=True,
        )
