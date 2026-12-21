"""Phase 7 schemas: Verified fraud knowledge sources, ingestion, RAG, and Knowledge Graph."""

from datetime import date
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.common import ThreatDomain

SourceType = Literal[
    "government_cybercrime",
    "banking_guideline",
    "research_paper",
    "scam_pattern",
    "psychological_taxonomy",
    "romance_sextortion_guidance",
]

ReliabilityAssessment = Literal[
    "official_authority",
    "peer_reviewed",
    "verified_industry",
    "community_advisory",
]

KGNodeType = Literal[
    "suspicious_phrase",
    "behavioural_signal",
    "psychological_tactic",
    "scam_category",
    "safety_action",
]

KGRelationType = Literal[
    "INDICATES_SIGNAL",
    "USES_TACTIC",
    "BELONGS_TO_CATEGORY",
    "RECOMMENDS_ACTION",
]


class KnowledgeSourceMetadata(BaseModel):
    """Required provenance metadata for every verified knowledge source."""

    source_id: UUID | None = None
    source_title: str = Field(..., min_length=2, max_length=250)
    url: str = Field(..., min_length=5, max_length=500)
    publication_date: date | None = None
    retrieval_date: date
    jurisdiction: str = Field(default="GLOBAL", min_length=2, max_length=64)
    source_version: str = Field(default="1.0", min_length=1, max_length=32)
    source_type: SourceType
    reliability_assessment: ReliabilityAssessment


class KnowledgeChunkRecord(BaseModel):
    """Stored & retrievable knowledge chunk with configurable embedding provenance."""

    chunk_id: UUID
    source: KnowledgeSourceMetadata
    chunk_index: int = Field(default=0, ge=0)
    domain: ThreatDomain
    tactic_code: str = Field(..., min_length=2, max_length=80)
    title: str = Field(..., min_length=2, max_length=200)
    content: str = Field(..., min_length=10, max_length=4000)
    guidance: str = Field(..., min_length=5, max_length=1500)
    content_hash: str
    embedding_model: str
    embedding_dim: int = Field(..., ge=8)
    similarity: float = Field(default=0.0, ge=0.0, le=1.0)
    rank_score: float = Field(default=0.0, ge=0.0, le=1.5)


class IngestDocumentRequest(BaseModel):
    """Zero-retraining text document ingestion payload."""

    source: KnowledgeSourceMetadata
    domain: ThreatDomain
    tactic_code: str = Field(..., min_length=2, max_length=80)
    title: str = Field(..., min_length=2, max_length=200)
    raw_text: str = Field(..., min_length=20, max_length=200_000)
    guidance: str = Field(..., min_length=10, max_length=1500)
    chunk_size: int = Field(default=500, ge=120, le=2000)
    chunk_overlap: int = Field(default=80, ge=0, le=400)


class IngestDocumentResponse(BaseModel):
    """Summary returned after ingesting or updating a knowledge document."""

    source_id: UUID
    source_title: str
    source_version: str
    chunks_created: int
    duplicates_skipped: int
    superseded_chunks: int
    embedding_model: str
    embedding_dim: int
    injection_patterns_stripped: int = 0


class KnowledgeSearchRequest(BaseModel):
    """Metadata-filtered vector similarity search query."""

    query: str = Field(..., min_length=2, max_length=2000)
    top_k: int = Field(default=5, ge=1, le=20)
    min_similarity: float = Field(default=0.05, ge=0.0, le=1.0)
    domain: ThreatDomain | None = None
    jurisdiction: str | None = None
    source_type: SourceType | None = None
    reliability_assessment: ReliabilityAssessment | None = None


class KnowledgeGraphNode(BaseModel):
    node_type: KGNodeType
    canonical_key: str
    label: str


class KnowledgeGraphEdge(BaseModel):
    from_key: str
    to_key: str
    relation_type: KGRelationType
    weight: float = Field(default=1.0, ge=0.0, le=1.0)


class KnowledgeGraphChain(BaseModel):
    """5-step explainable chain from suspicious phrase to recommended safety action."""

    suspicious_phrase: str
    behavioural_signal: str
    psychological_tactic: str
    scam_category: ThreatDomain
    recommended_safety_action: str
    tactic_code: str


class VerifiedSourceReference(BaseModel):
    """Verified source excerpt strictly separated from AI-generated interpretation."""

    chunk_id: UUID
    source_title: str
    url: str
    publication_date: date | None = None
    retrieval_date: date
    jurisdiction: str
    source_version: str
    source_type: SourceType
    reliability_assessment: ReliabilityAssessment
    domain: ThreatDomain
    tactic_code: str
    verified_excerpt: str
    official_guidance: str
    similarity: float = Field(..., ge=0.0, le=1.0)


class RAGIntelligenceResult(BaseModel):
    """Evidence-backed RAG output separating verified sources from AI interpretation."""

    verified_sources: list[VerifiedSourceReference] = Field(default_factory=list)
    ai_contextual_explanation: str
    knowledge_graph_chains: list[KnowledgeGraphChain] = Field(default_factory=list)
    retrieval_model: str
    embedding_dimension: int
    prompt_injection_sanitized: bool = True
    separation_notice: str = (
        "Verified source references contain official/published guidance metadata and excerpts; "
        "ai_contextual_explanation is an AI-generated interpretation of how those sources relate "
        "to the analyzed conversation."
    )
