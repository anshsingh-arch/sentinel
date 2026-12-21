"""Verified Fraud Knowledge Store with pgvector-compatible search & zero-retraining updates."""

from __future__ import annotations

from datetime import date
from uuid import UUID, uuid4

from app.ai.embeddings import EmbeddingProvider, cosine_similarity
from app.ai.rag.ingestion import (
    chunk_text,
    clean_document_text,
    compute_content_hash,
    extract_text_from_pdf,
    sanitize_untrusted_knowledge_text,
)
from app.schemas.common import ThreatDomain
from app.schemas.rag import (
    IngestDocumentRequest,
    IngestDocumentResponse,
    KnowledgeChunkRecord,
    KnowledgeSourceMetadata,
    ReliabilityAssessment,
    SourceType,
)

_RELIABILITY_BOOST: dict[ReliabilityAssessment, float] = {
    "official_authority": 0.12,
    "peer_reviewed": 0.08,
    "verified_industry": 0.05,
    "community_advisory": 0.0,
}


class _StoredChunk:
    __slots__ = ("record", "vector", "is_active")

    def __init__(self, record: KnowledgeChunkRecord, vector: list[float]) -> None:
        self.record = record
        self.vector = vector
        self.is_active = True


class FraudKnowledgeStore:
    """Manages verified fraud intelligence sources, embeddings, deduplication, and search."""

    def __init__(self, embedder: EmbeddingProvider, embedding_model: str) -> None:
        self._embedder = embedder
        self._embedding_model = embedding_model
        self._sources: dict[UUID, KnowledgeSourceMetadata] = {}
        self._chunks: list[_StoredChunk] = []
        self._seeded = False

    @property
    def embedding_model(self) -> str:
        return self._embedding_model

    @property
    def embedding_dimension(self) -> int:
        return self._embedder.dimension

    async def ensure_seeded(self) -> None:
        """Populate baseline verified official & research sources once."""
        if self._seeded:
            return
        self._seeded = True
        seed_docs = [
            IngestDocumentRequest(
                source=KnowledgeSourceMetadata(
                    source_title="National Cybercrime Reporting Portal & 1930 Helpline Advisory",
                    url="https://cybercrime.gov.in/",
                    publication_date=date(2024, 6, 1),
                    retrieval_date=date(2026, 12, 21),
                    jurisdiction="IN",
                    source_version="2024.1",
                    source_type="government_cybercrime",
                    reliability_assessment="official_authority",
                ),
                domain="financial_scam",
                tactic_code="BANK_IMPERSONATION_OTP",
                title="Bank KYC Freeze & Digital Arrest Helpline Guidance",
                raw_text=(
                    "Citizens should never share OTP, CVV, ATM PIN, or install remote screen-"
                    "sharing apps like AnyDesk or TeamViewer for KYC updates. Police, CBI, "
                    "and courts never conduct 'digital arrests' over video calls. Report "
                    "financial fraud immediately at 1930 or cybercrime.gov.in."
                ),
                guidance=(
                    "Never share OTP or install remote-access apps. In India, call 1930 "
                    "immediately and file a complaint on cybercrime.gov.in if money is lost."
                ),
            ),
            IngestDocumentRequest(
                source=KnowledgeSourceMetadata(
                    source_title="NPCI & RBI UPI Digital Payment Safety Guidelines",
                    url="https://www.npci.org.in/what-we-do/upi/upi-safety-shield",
                    publication_date=date(2024, 8, 15),
                    retrieval_date=date(2026, 12, 21),
                    jurisdiction="IN",
                    source_version="2024.2",
                    source_type="banking_guideline",
                    reliability_assessment="official_authority",
                ),
                domain="financial_scam",
                tactic_code="UPI_COLLECT_QR_FRAUD",
                title="Reverse-UPI Collect Request & QR Code Safety",
                raw_text=(
                    "A UPI PIN is required ONLY to debit money from your account, never to "
                    "receive refunds, cashback, or buyer payments. Scanning a QR code or "
                    "approving a UPI collect request sends money out of your account."
                ),
                guidance=(
                    "Decline any UPI collect request claiming to send you a refund or prize. "
                    "Never enter your UPI PIN to receive funds."
                ),
            ),
            IngestDocumentRequest(
                source=KnowledgeSourceMetadata(
                    source_title="FTC Consumer Advice: What To Know About Romance Scams",
                    url="https://consumer.ftc.gov/articles/what-know-about-romance-scams",
                    publication_date=date(2024, 2, 10),
                    retrieval_date=date(2026, 12, 21),
                    jurisdiction="GLOBAL",
                    source_version="2024.1",
                    source_type="romance_sextortion_guidance",
                    reliability_assessment="official_authority",
                ),
                domain="honey_trap",
                tactic_code="FABRICATED_EMERGENCY_MONEY",
                title="Romance Scam Grooming, Secrecy, and Fabricated Emergencies",
                raw_text=(
                    "Romance scammers rapidly profess deep affection, push conversations to "
                    "private messaging apps, request secrecy from friends and family, and "
                    "then invent urgent travel, customs, or medical emergencies requiring "
                    "wire transfers, crypto, UPI, or gift cards."
                ),
                guidance=(
                    "Talk to a trusted friend or family member before sending money to an "
                    "online-only contact. Never send gift cards, crypto, or wires for "
                    "unverified emergencies."
                ),
            ),
            IngestDocumentRequest(
                source=KnowledgeSourceMetadata(
                    source_title="NCMEC & Cybercrime Sextortion Prevention Guidance",
                    url="https://www.missingkids.org/theissues/sextortion",
                    publication_date=date(2024, 5, 1),
                    retrieval_date=date(2026, 12, 21),
                    jurisdiction="GLOBAL",
                    source_version="2024.1",
                    source_type="romance_sextortion_guidance",
                    reliability_assessment="official_authority",
                ),
                domain="sextortion",
                tactic_code="INTIMATE_MEDIA_BLACKMAIL",
                title="Sextortion & Intimate Image Blackmail Response Protocol",
                raw_text=(
                    "Extortionists threaten to leak recorded video calls or private photos "
                    "to family, followers, or workplace contacts unless paid quickly. "
                    "Paying almost never stops the demands and often triggers repeated "
                    "escalation. Preserve evidence, tighten privacy settings, and report."
                ),
                guidance=(
                    "Do NOT pay extortion demands. Save screenshots of threats, usernames, "
                    "and payment handles, block the perpetrator, and report to cybercrime "
                    "authorities."
                ),
            ),
            IngestDocumentRequest(
                source=KnowledgeSourceMetadata(
                    source_title="PreScam Taxonomy of Psychological Persuasion in Scams",
                    url="https://aclanthology.org/",
                    publication_date=date(2023, 7, 1),
                    retrieval_date=date(2026, 12, 21),
                    jurisdiction="GLOBAL",
                    source_version="1.0",
                    source_type="psychological_taxonomy",
                    reliability_assessment="peer_reviewed",
                ),
                domain="psychological_manipulation",
                tactic_code="PRESCAM_AUTHORITY",
                title="Nine Psychological Manipulation Techniques (PreScam Taxonomy)",
                raw_text=(
                    "Social engineering leverages nine core persuasion tactics: Authority, "
                    "Phantom Riches, Fear and Intimidation, Liking, Urgency and Scarcity, "
                    "Pretext and Trust, Evoking Social Norms, Consistency, and Social Proof. "
                    "Suspicious combinations of coercion and urgency distinguish scams from "
                    "benign expressions of affection or normal requests."
                ),
                guidance=(
                    "Pause whenever urgency, fear, or authority claims are combined with "
                    "requests for money, credentials, or secrecy. Verify independently."
                ),
            ),
            IngestDocumentRequest(
                source=KnowledgeSourceMetadata(
                    source_title="RBI Caution on Fake Prepaid Task & High-Return Crypto Scams",
                    url="https://www.rbi.org.in/commonman/English/Scripts/Notification.aspx",
                    publication_date=date(2024, 9, 20),
                    retrieval_date=date(2026, 12, 21),
                    jurisdiction="IN",
                    source_version="2024.1",
                    source_type="scam_pattern",
                    reliability_assessment="official_authority",
                ),
                domain="financial_scam",
                tactic_code="FAKE_JOB_PREPAID_TASK",
                title="Prepaid Part-Time Task & Guaranteed Investment Fraud",
                raw_text=(
                    "Fraudsters recruit targets via messaging apps to like videos or rate "
                    "hotels, pay a small initial reward to build trust, and then demand "
                    "escalating prepaid VIP deposits or withdrawal taxes to unlock earnings."
                ),
                guidance=(
                    "Stop transferring funds immediately. Legitimate employers and regulated "
                    "investment platforms never require prepaid deposits to unlock withdrawals."
                ),
            ),
        ]
        for doc in seed_docs:
            await self.ingest_text_document(doc)

    async def ingest_text_document(self, req: IngestDocumentRequest) -> IngestDocumentResponse:
        """Clean, sanitize, chunk, deduplicate, embed, and store a document without retraining."""
        cleaned = clean_document_text(req.raw_text)
        sanitized, stripped_count = sanitize_untrusted_knowledge_text(cleaned)
        guidance_sanitized, g_stripped = sanitize_untrusted_knowledge_text(
            clean_document_text(req.guidance)
        )
        stripped_count += g_stripped

        chunks = chunk_text(
            sanitized,
            max_chars=req.chunk_size,
            overlap_chars=req.chunk_overlap,
        )

        # Zero-retraining version update: supersede older version of same (title, jurisdiction)
        superseded_chunks = 0
        for stored in self._chunks:
            if (
                stored.is_active
                and stored.record.source.source_title == req.source.source_title
                and stored.record.source.jurisdiction == req.source.jurisdiction
                and stored.record.source.source_version != req.source.source_version
            ):
                stored.is_active = False
                superseded_chunks += 1

        source_id = req.source.source_id or uuid4()
        source_meta = req.source.model_copy(update={"source_id": source_id})
        self._sources[source_id] = source_meta

        existing_active_hashes = {
            s.record.content_hash for s in self._chunks if s.is_active
        }

        created = 0
        duplicates = 0
        for idx, chunk_body in enumerate(chunks):
            c_hash = compute_content_hash(chunk_body)
            if c_hash in existing_active_hashes:
                duplicates += 1
                continue
            embed_input = f"{req.title}. {chunk_body} {guidance_sanitized}"
            vec = await self._embedder.embed(embed_input)
            record = KnowledgeChunkRecord(
                chunk_id=uuid4(),
                source=source_meta,
                chunk_index=idx,
                domain=req.domain,
                tactic_code=req.tactic_code,
                title=req.title,
                content=chunk_body,
                guidance=guidance_sanitized,
                content_hash=c_hash,
                embedding_model=self._embedding_model,
                embedding_dim=self._embedder.dimension,
            )
            self._chunks.append(_StoredChunk(record=record, vector=vec))
            existing_active_hashes.add(c_hash)
            created += 1

        return IngestDocumentResponse(
            source_id=source_id,
            source_title=source_meta.source_title,
            source_version=source_meta.source_version,
            chunks_created=created,
            duplicates_skipped=duplicates,
            superseded_chunks=superseded_chunks,
            embedding_model=self._embedding_model,
            embedding_dim=self._embedder.dimension,
            injection_patterns_stripped=stripped_count,
        )

    async def ingest_pdf_document(
        self,
        pdf_bytes: bytes,
        *,
        source: KnowledgeSourceMetadata,
        domain: ThreatDomain,
        tactic_code: str,
        title: str,
        guidance: str,
    ) -> IngestDocumentResponse:
        """Extract text from a PDF file and run the standard ingestion & embedding pipeline."""
        raw_text = extract_text_from_pdf(pdf_bytes)
        req = IngestDocumentRequest(
            source=source,
            domain=domain,
            tactic_code=tactic_code,
            title=title,
            raw_text=raw_text,
            guidance=guidance,
        )
        return await self.ingest_text_document(req)

    def list_sources(self) -> list[KnowledgeSourceMetadata]:
        """Return all verified knowledge sources currently registered."""
        active_source_ids = {
            s.record.source.source_id
            for s in self._chunks
            if s.is_active and s.record.source.source_id is not None
        }
        return [
            meta
            for sid, meta in self._sources.items()
            if sid in active_source_ids
        ]

    async def search(
        self,
        query: str,
        *,
        top_k: int = 5,
        min_similarity: float = 0.05,
        domain: ThreatDomain | None = None,
        jurisdiction: str | None = None,
        source_type: SourceType | None = None,
        reliability_assessment: ReliabilityAssessment | None = None,
        boost_tactics: set[str] | None = None,
    ) -> list[KnowledgeChunkRecord]:
        """Similarity search with metadata filtering and reliability-aware ranking."""
        await self.ensure_seeded()
        if not query.strip():
            return []

        query_vec = await self._embedder.embed(query)
        tactics = boost_tactics or set()
        scored: list[KnowledgeChunkRecord] = []

        for stored in self._chunks:
            if not stored.is_active:
                continue
            rec = stored.record
            if domain is not None and rec.domain != domain:
                continue
            if (
                jurisdiction is not None
                and rec.source.jurisdiction != jurisdiction
                and rec.source.jurisdiction != "GLOBAL"
            ):
                continue
            if source_type is not None and rec.source.source_type != source_type:
                continue
            if (
                reliability_assessment is not None
                and rec.source.reliability_assessment != reliability_assessment
            ):
                continue

            sim = max(0.0, cosine_similarity(query_vec, stored.vector))
            tactic_match = rec.tactic_code in tactics
            if sim < min_similarity and not tactic_match:
                continue

            rel_boost = _RELIABILITY_BOOST.get(rec.source.reliability_assessment, 0.0)
            tactic_boost = 0.25 if tactic_match else 0.0
            rank_score = round(min(1.5, sim + rel_boost + tactic_boost), 4)

            scored.append(
                rec.model_copy(
                    update={
                        "similarity": round(min(1.0, sim), 4),
                        "rank_score": rank_score,
                    }
                )
            )

        scored.sort(key=lambda r: (r.rank_score, r.similarity), reverse=True)
        return scored[: max(1, top_k)]
