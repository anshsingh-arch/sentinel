"""Orchestrates full 5-stage async AI pipeline (Stage 0 -> 1 -> 2 -> 3 -> 4 -> 5)."""

import logging
from datetime import UTC, datetime
from functools import lru_cache
from uuid import UUID, uuid4

from fastapi import Depends

from app.ai.classifier import ThreatClassifier, build_threat_classifier
from app.ai.embeddings import build_embedding_provider
from app.ai.heuristics import evaluate_heuristics
from app.ai.llm_reasoner import LLMReasoner, LLMReasoningOutput, build_llm_reasoner
from app.ai.multiturn import analyze_multiturn_conversation
from app.ai.pii_redactor import redact_pii
from app.ai.preprocessor import preprocess_text
from app.ai.rag import FraudKnowledgeGraph, FraudKnowledgeStore, FraudRAGPipeline
from app.ai.rag_retriever import PlaybookRAGRetriever, RetrievedPlaybook
from app.ai.risk_scorer import compute_risk_assessment
from app.core.config import Settings, get_settings
from app.db.repository import SentinelRepository
from app.schemas.alert import AlertItem
from app.schemas.common import ThreatDomain
from app.schemas.conversation import MessageCreate, RiskAssessmentResult
from app.schemas.multiturn import MultiTurnIntelligence

logger = logging.getLogger(__name__)

DEFAULT_SLIDING_WINDOW = 10


class AnalysisOrchestrator:
    """Coordinates Stage 0-5 AI pipeline with graceful degraded-mode fallback."""

    def __init__(
        self,
        *,
        classifier: ThreatClassifier,
        rag_retriever: PlaybookRAGRetriever,
        llm_reasoner: LLMReasoner,
        fraud_rag_pipeline: FraudRAGPipeline | None = None,
    ) -> None:
        self._classifier = classifier
        self._rag_retriever = rag_retriever
        self._llm_reasoner = llm_reasoner
        self._fraud_rag = fraud_rag_pipeline

    @property
    def fraud_rag(self) -> FraudRAGPipeline | None:
        return self._fraud_rag

    async def _run_pipeline(
        self,
        repo: SentinelRepository,
        prepared_window: list[tuple[int, str, str]],
        *,
        up_to_sequence_no: int,
        conversation_id: UUID | None,
        previous_overall_score: int | None,
    ) -> RiskAssessmentResult:
        # Stage 1: Deterministic fast-path heuristics
        hits = evaluate_heuristics(prepared_window)

        redacted_lines = [f"[{role}] {text}" for _, role, text in prepared_window]
        window_text = "\n".join(text for _, role, text in prepared_window if role != "user")
        if not window_text:
            window_text = "\n".join(text for _, _, text in prepared_window)

        degraded_mode = False

        # Stage 2: Transformer / zero-shot threat classification
        classifier_scores: dict[ThreatDomain, float] | None = None
        try:
            classifier_scores = await self._classifier.classify(window_text)
        except Exception as exc:
            degraded_mode = True
            logger.warning(
                "Stage 2 classifier failed; degrading gracefully: %s", type(exc).__name__
            )

        # Stage 3: RAG playbook retrieval
        retrieved_playbooks: list[RetrievedPlaybook] = []
        try:
            retrieved_playbooks = await self._rag_retriever.retrieve(repo, window_text, top_k=3)
        except Exception as exc:
            degraded_mode = True
            logger.warning(
                "Stage 3 RAG retrieval failed; degrading gracefully: %s", type(exc).__name__
            )

        # Stage 4: Schema-bound LLM reasoning
        llm_output: LLMReasoningOutput | None = None
        try:
            llm_output = await self._llm_reasoner.reason(
                redacted_lines=redacted_lines,
                hits=hits,
                classifier_scores=classifier_scores or {},
                playbooks=retrieved_playbooks,
            )
        except Exception as exc:
            degraded_mode = True
            logger.warning(
                "Stage 4 LLM reasoner failed; degrading gracefully: %s", type(exc).__name__
            )

        playbook_refs = {pb.tactic_code: pb.id for pb in retrieved_playbooks}
        llm_domain_scores: dict[ThreatDomain, int] | None = None
        if llm_output is not None:
            llm_domain_scores = {
                "financial_scam": llm_output.domain_scores.financial_scam,
                "honey_trap": llm_output.domain_scores.honey_trap,
                "sextortion": llm_output.domain_scores.sextortion,
                "psychological_manipulation": llm_output.domain_scores.psychological_manipulation,
            }

        # Stage 5: Weighted aggregation + critical override floors
        assessment = compute_risk_assessment(
            hits,
            up_to_sequence_no=up_to_sequence_no,
            conversation_id=conversation_id,
            previous_overall_score=previous_overall_score,
            classifier_scores=classifier_scores,
            llm_domain_scores=llm_domain_scores,
            llm_summary=llm_output.summary_explanation if llm_output else None,
            llm_actions=llm_output.recommended_actions if llm_output else None,
            playbook_refs_by_tactic=playbook_refs,
            degraded_mode=degraded_mode,
        )
        # Stage 6: Multi-turn stage progression, timeline, early-warning & next-action forecast
        assessment.multiturn = analyze_multiturn_conversation(prepared_window)

        # Stage 7: Verified Fraud Intelligence RAG & PostgreSQL Knowledge Graph enrichment
        if self._fraud_rag is not None:
            try:
                assessment.rag_intelligence = await self._fraud_rag.enrich_analysis(
                    hits,
                    detected_category=assessment.detected_category,
                    redacted_window_text=window_text,
                    top_k=3,
                )
            except Exception as exc:
                logger.warning(
                    "Stage 7 RAG intelligence failed; degrading gracefully: %s",
                    type(exc).__name__,
                )

        return assessment

    async def analyze_ephemeral(
        self,
        repo: SentinelRepository,
        messages: list[MessageCreate],
        *,
        window_size: int = DEFAULT_SLIDING_WINDOW,
    ) -> RiskAssessmentResult:
        """Analyze messages strictly in memory without persisting any transcript or result."""
        window = messages[-window_size:]
        prepared: list[tuple[int, str, str]] = []
        start_seq = max(1, len(messages) - len(window) + 1)
        for offset, msg in enumerate(window):
            pre = preprocess_text(msg.content)
            redacted = redact_pii(pre.normalized)
            prepared.append((start_seq + offset, msg.sender_role, redacted.redacted_text))

        return await self._run_pipeline(
            repo,
            prepared,
            up_to_sequence_no=len(messages),
            conversation_id=None,
            previous_overall_score=None,
        )

    def compute_conversation_timeline(
        self,
        repo: SentinelRepository,
        user_id: UUID,
        conversation_id: UUID,
        *,
        window_size: int = 50,
    ) -> MultiTurnIntelligence:
        """Compute causal multi-turn timeline, stage progression, and early warnings."""
        detail = repo.get_conversation(user_id, conversation_id)
        window = detail.messages[-window_size:]
        prepared: list[tuple[int, str, str]] = [
            (msg.sequence_no, msg.sender_role, preprocess_text(msg.content_redacted).normalized)
            for msg in window
        ]
        return analyze_multiturn_conversation(prepared)

    def compute_fast_preview(
        self,
        repo: SentinelRepository,
        user_id: UUID,
        conversation_id: UUID,
        *,
        window_size: int = DEFAULT_SLIDING_WINDOW,
    ) -> tuple[int, int, list[str]]:
        """Run Stage 1 deterministic heuristics only for <250ms WebSocket partial feedback.

        Returns (latest_sequence_no, provisional_score, tactic_flags).
        """
        detail = repo.get_conversation(user_id, conversation_id)
        if not detail.messages:
            return 1, 0, []

        window = detail.messages[-window_size:]
        prepared: list[tuple[int, str, str]] = [
            (msg.sequence_no, msg.sender_role, preprocess_text(msg.content_redacted).normalized)
            for msg in window
        ]
        hits = evaluate_heuristics(prepared)
        provisional = compute_risk_assessment(
            hits,
            up_to_sequence_no=detail.messages[-1].sequence_no,
            conversation_id=conversation_id,
            previous_overall_score=None,
        )
        flags = [t.tactic_code for t in provisional.detected_tactics]
        return detail.messages[-1].sequence_no, provisional.overall_score, flags

    async def analyze_conversation(
        self,
        repo: SentinelRepository,
        user_id: UUID,
        conversation_id: UUID,
        *,
        window_size: int = DEFAULT_SLIDING_WINDOW,
    ) -> tuple[RiskAssessmentResult, AlertItem | None]:
        """Run full 5-stage analysis on the sliding window, persist snapshot, and trigger alerts."""
        detail = repo.get_conversation(user_id, conversation_id)
        if not detail.messages:
            assessment = compute_risk_assessment(
                [],
                up_to_sequence_no=1,
                conversation_id=conversation_id,
                previous_overall_score=None,
            )
            return assessment, None

        window = detail.messages[-window_size:]
        prepared: list[tuple[int, str, str]] = [
            (msg.sequence_no, msg.sender_role, preprocess_text(msg.content_redacted).normalized)
            for msg in window
        ]
        previous_score = (
            detail.latest_assessment.overall_score if detail.latest_assessment else None
        )

        assessment = await self._run_pipeline(
            repo,
            prepared,
            up_to_sequence_no=detail.messages[-1].sequence_no,
            conversation_id=conversation_id,
            previous_overall_score=previous_score,
        )
        repo.save_assessment(user_id, conversation_id, assessment)

        alert: AlertItem | None = None
        if assessment.severity in ("HIGH", "CRITICAL"):
            top_tactic = (
                assessment.detected_tactics[0].tactic_code
                if assessment.detected_tactics
                else "HIGH_RISK_BEHAVIOUR"
            )
            alert = AlertItem(
                id=uuid4(),
                conversation_id=conversation_id,
                assessment_id=assessment.assessment_id,
                severity=assessment.severity,
                status="open",
                title=f"{assessment.severity} Risk Detected: {top_tactic}",
                guidance_summary=assessment.recommended_actions[0],
                created_at=datetime.now(UTC),
            )
            repo.create_alert(user_id, alert)

        return assessment, alert


def build_analysis_orchestrator(settings: Settings) -> AnalysisOrchestrator:
    """Construct an AnalysisOrchestrator wired to the configured providers."""
    embedder = build_embedding_provider(settings)
    knowledge_store = FraudKnowledgeStore(
        embedder=embedder,
        embedding_model=settings.hf_embedding_model,
    )
    knowledge_graph = FraudKnowledgeGraph()
    return AnalysisOrchestrator(
        classifier=build_threat_classifier(settings),
        rag_retriever=PlaybookRAGRetriever(embedder=embedder),
        llm_reasoner=build_llm_reasoner(settings),
        fraud_rag_pipeline=FraudRAGPipeline(
            store=knowledge_store,
            graph=knowledge_graph,
        ),
    )


@lru_cache(maxsize=4)
def _cached_orchestrator(
    llm_provider: str,
    llm_model: str,
    hf_provider_mode: str,
    hf_embedding_model: str,
    hf_classifier_model: str,
    embedding_dimension: int,
) -> AnalysisOrchestrator:
    settings = get_settings().model_copy(
        update={
            "llm_provider": llm_provider,
            "llm_model": llm_model,
            "hf_provider_mode": hf_provider_mode,
            "hf_embedding_model": hf_embedding_model,
            "hf_classifier_model": hf_classifier_model,
            "embedding_dimension": embedding_dimension,
        }
    )
    return build_analysis_orchestrator(settings)


def get_analysis_orchestrator(
    settings: Settings = Depends(get_settings),
) -> AnalysisOrchestrator:
    """FastAPI dependency returning a cached AnalysisOrchestrator."""
    return _cached_orchestrator(
        settings.llm_provider,
        settings.llm_model,
        settings.hf_provider_mode,
        settings.hf_embedding_model,
        settings.hf_classifier_model,
        settings.embedding_dimension,
    )
