"""Phase 7 routes: Verified fraud knowledge search, KG traversal, and zero-retraining ingestion."""

from datetime import date

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, Field

from app.ai.threat_intel import ThreatIntelService, ThreatIntelVerdict
from app.core.config import Settings, get_settings
from app.core.security import AuthenticatedUser, get_current_user, require_admin
from app.schemas.common import ThreatDomain
from app.schemas.rag import (
    IngestDocumentRequest,
    IngestDocumentResponse,
    KnowledgeChunkRecord,
    KnowledgeGraphChain,
    KnowledgeSearchRequest,
    KnowledgeSourceMetadata,
    ReliabilityAssessment,
    SourceType,
)
from app.services.analysis_orchestrator import (
    AnalysisOrchestrator,
    get_analysis_orchestrator,
)

router = APIRouter(tags=["knowledge"])

_MAX_PDF_BYTES = 5 * 1024 * 1024  # 5 MiB


class CheckIndicatorRequest(BaseModel):
    indicator: str = Field(..., min_length=3, max_length=2000)


@router.post("/knowledge/check-indicator", response_model=ThreatIntelVerdict)
async def check_threat_indicator(
    payload: CheckIndicatorRequest,
    _user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> ThreatIntelVerdict:
    """Check a URL, domain, or IP via local heuristics + public-apis threat feeds."""
    service = ThreatIntelService(settings)
    return await service.check_indicator(payload.indicator)


@router.get("/knowledge/sources", response_model=list[KnowledgeSourceMetadata])
async def list_knowledge_sources(
    _user: AuthenticatedUser = Depends(get_current_user),
    orchestrator: AnalysisOrchestrator = Depends(get_analysis_orchestrator),
) -> list[KnowledgeSourceMetadata]:
    """List verified fraud intelligence sources and their provenance metadata."""
    assert orchestrator.fraud_rag is not None
    await orchestrator.fraud_rag.store.ensure_seeded()
    return orchestrator.fraud_rag.store.list_sources()


@router.post("/knowledge/search", response_model=list[KnowledgeChunkRecord])
async def search_knowledge(
    payload: KnowledgeSearchRequest,
    _user: AuthenticatedUser = Depends(get_current_user),
    orchestrator: AnalysisOrchestrator = Depends(get_analysis_orchestrator),
) -> list[KnowledgeChunkRecord]:
    """Run vector similarity search with metadata filtering over verified fraud knowledge."""
    assert orchestrator.fraud_rag is not None
    return await orchestrator.fraud_rag.store.search(
        payload.query,
        top_k=payload.top_k,
        min_similarity=payload.min_similarity,
        domain=payload.domain,
        jurisdiction=payload.jurisdiction,
        source_type=payload.source_type,
        reliability_assessment=payload.reliability_assessment,
    )


@router.get("/knowledge/graph", response_model=list[KnowledgeGraphChain])
async def query_knowledge_graph(
    tactic_code: str | None = Query(default=None),
    scam_category: ThreatDomain | None = Query(default=None),
    _user: AuthenticatedUser = Depends(get_current_user),
    orchestrator: AnalysisOrchestrator = Depends(get_analysis_orchestrator),
) -> list[KnowledgeGraphChain]:
    """Query 5-step fraud knowledge graph chains from phrase to safety action."""
    assert orchestrator.fraud_rag is not None
    return orchestrator.fraud_rag.graph.query_chains(
        tactic_codes=[tactic_code] if tactic_code else None,
        scam_category=scam_category,
    )


@router.post("/admin/knowledge/ingest", response_model=IngestDocumentResponse)
async def ingest_knowledge_text(
    payload: IngestDocumentRequest,
    _admin: AuthenticatedUser = Depends(require_admin),
    orchestrator: AnalysisOrchestrator = Depends(get_analysis_orchestrator),
) -> IngestDocumentResponse:
    """Admin-only zero-retraining ingestion of verified text documents into the RAG store."""
    assert orchestrator.fraud_rag is not None
    await orchestrator.fraud_rag.store.ensure_seeded()
    return await orchestrator.fraud_rag.store.ingest_text_document(payload)


@router.post("/admin/knowledge/ingest-pdf", response_model=IngestDocumentResponse)
async def ingest_knowledge_pdf(
    file: UploadFile = File(...),
    source_title: str = Form(...),
    url: str = Form(...),
    jurisdiction: str = Form(default="GLOBAL"),
    source_version: str = Form(default="1.0"),
    source_type: SourceType = Form(default="government_cybercrime"),
    reliability_assessment: ReliabilityAssessment = Form(default="official_authority"),
    domain: ThreatDomain = Form(...),
    tactic_code: str = Form(...),
    title: str = Form(...),
    guidance: str = Form(...),
    publication_date: date | None = Form(default=None),
    _admin: AuthenticatedUser = Depends(require_admin),
    orchestrator: AnalysisOrchestrator = Depends(get_analysis_orchestrator),
) -> IngestDocumentResponse:
    """Admin-only zero-retraining PDF ingestion with cleaning, chunking, and embedding."""
    assert orchestrator.fraud_rag is not None
    await orchestrator.fraud_rag.store.ensure_seeded()
    pdf_bytes = await file.read()
    if len(pdf_bytes) > _MAX_PDF_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="PDF exceeds 5 MiB limit.",
        )
    try:
        meta = KnowledgeSourceMetadata(
            source_title=source_title,
            url=url,
            publication_date=publication_date,
            retrieval_date=date.today(),
            jurisdiction=jurisdiction,
            source_version=source_version,
            source_type=source_type,
            reliability_assessment=reliability_assessment,
        )
        return await orchestrator.fraud_rag.store.ingest_pdf_document(
            pdf_bytes,
            source=meta,
            domain=domain,
            tactic_code=tactic_code,
            title=title,
            guidance=guidance,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc
