"""Stage 3: RAG threat playbook retriever over curated knowledge chunks."""

from dataclasses import dataclass
from uuid import UUID

from app.ai.embeddings import EmbeddingProvider, cosine_similarity
from app.db.repository import SentinelRepository
from app.schemas.common import ThreatDomain


@dataclass(frozen=True)
class RetrievedPlaybook:
    """A threat playbook chunk matched via vector similarity."""

    id: UUID
    domain: ThreatDomain
    tactic_code: str
    title: str
    content: str
    guidance: str
    similarity: float


class PlaybookRAGRetriever:
    """Retrieves top-k relevant threat playbooks for a redacted conversation window."""

    def __init__(self, embedder: EmbeddingProvider) -> None:
        self._embedder = embedder
        self._chunk_vectors: dict[tuple[UUID, str], list[float]] = {}

    async def retrieve(
        self,
        repo: SentinelRepository,
        redacted_window_text: str,
        *,
        top_k: int = 3,
        min_similarity: float = 0.08,
        filter_domain: ThreatDomain | None = None,
    ) -> list[RetrievedPlaybook]:
        """Embed the query window and return top-k playbooks via pgvector RPC or cosine scan."""
        if not redacted_window_text.strip():
            return []

        query_vec = await self._embedder.embed(redacted_window_text)

        # Prefer native Supabase pgvector HNSW search when supported by the repository
        vector_rpc = getattr(repo, "match_playbooks_vector", None)
        if callable(vector_rpc):
            rows = vector_rpc(
                query_vec,
                match_threshold=min_similarity,
                match_count=top_k,
                filter_domain=filter_domain,
            )
            return [
                RetrievedPlaybook(
                    id=UUID(str(r["id"])),
                    domain=r["domain"],
                    tactic_code=str(r["tactic_code"]),
                    title=str(r["title"]),
                    content=str(r["content"]),
                    guidance=str(r["guidance"]),
                    similarity=round(float(r["similarity"]), 4),
                )
                for r in rows
            ]

        playbooks = repo.list_playbooks(domain=filter_domain)

        scored: list[RetrievedPlaybook] = []
        for pb in playbooks:
            cache_key = (pb.id, pb.version)
            pb_vec = self._chunk_vectors.get(cache_key)
            if pb_vec is None:
                pb_text = f"{pb.title}. {pb.content} {pb.guidance}"
                pb_vec = await self._embedder.embed(pb_text)
                self._chunk_vectors[cache_key] = pb_vec

            sim = cosine_similarity(query_vec, pb_vec)
            if sim >= min_similarity:
                scored.append(
                    RetrievedPlaybook(
                        id=pb.id,
                        domain=pb.domain,
                        tactic_code=pb.tactic_code,
                        title=pb.title,
                        content=pb.content,
                        guidance=pb.guidance,
                        similarity=round(sim, 4),
                    )
                )

        scored.sort(key=lambda item: item.similarity, reverse=True)
        return scored[: max(1, top_k)]
