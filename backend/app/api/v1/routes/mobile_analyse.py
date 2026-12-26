"""Structured root POST /analyse endpoint for the SENTINEL mobile Analyse flow."""

import re

from fastapi import APIRouter, Depends, Request

from app.ai.llm_reasoner import DEFAULT_UNCERTAINTY_NOTE, ensure_non_accusatory
from app.core.abuse_guard import AbuseGuard
from app.db.repository import SentinelRepository, get_ws_repository
from app.schemas.common import SenderRole, Severity
from app.schemas.conversation import MessageCreate, RiskAssessmentResult
from app.schemas.mobile_analyse import (
    RISK_DISCLAIMER,
    ConfidenceLabel,
    MessageEvidenceItem,
    MobileAnalyseRequest,
    MobileAnalyseResponse,
    MobileCategory,
    MobileRiskLevel,
    TimelinePointItem,
)
from app.services.analysis_orchestrator import (
    AnalysisOrchestrator,
    get_analysis_orchestrator,
)

router = APIRouter(tags=["analyse"])

_SPEAKER_PREFIX_RE = re.compile(r"^([A-Za-z][A-Za-z0-9 _.-]{0,24}):\s+(.+)$")
_USER_SPEAKERS = frozenset({"you", "me", "self", "victim", "user"})

_TACTIC_LABELS: dict[str, str] = {
    "SUSPICIOUS_SECRECY_REQUEST": "Secrecy",
    "ISOLATION_PLATFORM_HOPPING": "Isolation & Secrecy",
    "ACCELERATED_INTIMACY_GROOMING": "Trust Building",
    "MANIPULATIVE_TRUST_BUILDING": "Trust Building",
    "ROMANCE_FINANCIAL_EXPLOITATION": "Financial Ask",
    "PAYMENT_PRESSURE_REQUEST": "Urgent Payment Pressure",
    "BANK_IMPERSONATION_OTP": "Bank Impersonation",
    "UPI_COLLECT_QR_FRAUD": "UPI PIN Trap",
    "FAKE_JOB_TASK_SCAM": "Fake Job / Task Lure",
    "INVESTMENT_CRYPTO_FRAUD": "Investment Fraud",
    "INTIMATE_MEDIA_BLACKMAIL": "Intimate Media Threat",
    "EXTORTION_PAYMENT_DEMAND": "Coercive Extortion",
    "EXPOSURE_THREAT": "Exposure Threat",
    "ARTIFICIAL_URGENCY_SCARCITY": "Urgency & Scarcity",
    "AUTHORITY_FEAR_INTIMIDATION": "Authority & Fear",
    "PRESCAM_AUTHORITY": "Authority",
    "PRESCAM_PHANTOM_RICHES": "Phantom Riches",
    "PRESCAM_FEAR_INTIMIDATION": "Fear & Intimidation",
    "PRESCAM_LIKING": "Liking",
    "PRESCAM_URGENCY_SCARCITY": "Urgency & Scarcity",
    "PRESCAM_PRETEXT_TRUST": "Pretext & Trust",
    "PRESCAM_SOCIAL_NORMS": "Social Norms",
    "PRESCAM_CONSISTENCY": "Consistency",
    "PRESCAM_SOCIAL_PROOF": "Social Proof",
}

_IMPERSONATION_CODES = frozenset(
    {
        "BANK_IMPERSONATION_OTP",
        "AUTHORITY_FEAR_INTIMIDATION",
        "PRESCAM_AUTHORITY",
    }
)


def _humanize_tactic(code: str) -> str:
    if code in _TACTIC_LABELS:
        return _TACTIC_LABELS[code]
    cleaned = code.removeprefix("PRESCAM_").replace("_", " ").strip().title()
    return cleaned or "Manipulation Signal"


def _humanize_stage(stage: str) -> str:
    return stage.replace("_", " ").strip().title()


def _confidence_label_for_band(band: str) -> ConfidenceLabel:
    if band == "HIGH":
        return "High Confidence"
    if band == "MEDIUM":
        return "Medium Confidence"
    return "Low Confidence"


def _severity_to_risk_level(severity: Severity) -> MobileRiskLevel:
    if severity in ("HIGH", "CRITICAL"):
        return "HIGH"
    if severity == "MODERATE":
        return "MEDIUM"
    return "LOW"


def _map_category(assessment: RiskAssessmentResult) -> MobileCategory:
    tactic_codes = {t.tactic_code for t in assessment.detected_tactics}
    if assessment.detected_category == "benign":
        return "Benign"
    if assessment.detected_category == "sextortion":
        return "Sextortion"
    if assessment.detected_category == "honey_trap":
        return "Romance Scam"
    if assessment.detected_category == "financial_scam":
        if tactic_codes & _IMPERSONATION_CODES and "UPI_COLLECT_QR_FRAUD" not in tactic_codes:
            return "Impersonation"
        return "Financial Fraud"
    if tactic_codes & _IMPERSONATION_CODES:
        return "Impersonation"
    return "Psychological Manipulation"


def _parse_transcript(transcript: str) -> list[MessageCreate]:
    messages: list[MessageCreate] = []
    for raw_line in transcript.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        sender_role: SenderRole = "counterparty"
        content = line
        match = _SPEAKER_PREFIX_RE.match(line)
        if match:
            speaker = match.group(1).strip().lower()
            content = match.group(2).strip()
            sender_role = "user" if speaker in _USER_SPEAKERS else "counterparty"
        messages.append(MessageCreate(sender_role=sender_role, content=content))
    return messages


def _build_evidence_items(
    assessment: RiskAssessmentResult,
    sender_by_seq: dict[int, SenderRole],
) -> list[MessageEvidenceItem]:
    items: list[MessageEvidenceItem] = []
    seen: set[tuple[int, str, str]] = set()

    for sup in assessment.supporting_messages:
        tactic = sup.prescam_tactic or _humanize_tactic(sup.tactic_code)
        quote = sup.evidence_quote.strip().strip('"')
        key = (sup.sequence_no, tactic.lower(), quote.lower()[:80])
        if not quote or key in seen:
            continue
        seen.add(key)
        items.append(
            MessageEvidenceItem(
                sequence_no=sup.sequence_no,
                sender_role=sender_by_seq.get(sup.sequence_no, "counterparty"),
                quoted_phrase=quote,
                tactic=tactic,
                trigger_label=f'"{quote}" triggered {tactic}',
                explanation=ensure_non_accusatory(sup.explanation),
                domain=sup.domain,
            )
        )

    if not items:
        for tactic_hit in assessment.detected_tactics:
            tactic = _humanize_tactic(tactic_hit.tactic_code)
            quote = tactic_hit.evidence_quote.strip().strip('"')
            key = (1, tactic.lower(), quote.lower()[:80])
            if not quote or key in seen:
                continue
            seen.add(key)
            items.append(
                MessageEvidenceItem(
                    sequence_no=1,
                    sender_role=sender_by_seq.get(1, "counterparty"),
                    quoted_phrase=quote,
                    tactic=tactic,
                    trigger_label=f'"{quote}" triggered {tactic}',
                    explanation=(
                        f"This phrasing may indicate {tactic.lower()} patterns "
                        "commonly observed in suspicious conversations."
                    ),
                    domain=tactic_hit.domain,
                )
            )
    return items


def _build_timeline(assessment: RiskAssessmentResult) -> list[TimelinePointItem]:
    if assessment.multiturn is None or not assessment.multiturn.timeline:
        return []
    return [
        TimelinePointItem(
            sequence_no=pt.sequence_no,
            sender_role=pt.sender_role,
            stage=_humanize_stage(pt.stage),
            risk_score=pt.risk_score,
            risk_level=_severity_to_risk_level(pt.severity),
            risk_delta=pt.risk_delta,
            detected_tactics=[_humanize_tactic(t) for t in pt.detected_tactics],
            reason_for_change=ensure_non_accusatory(pt.reason_for_change),
        )
        for pt in assessment.multiturn.timeline
    ]


@router.post("/analyse", response_model=MobileAnalyseResponse)
async def analyse_mobile_conversation(
    request: Request,
    payload: MobileAnalyseRequest,
    repo: SentinelRepository = Depends(get_ws_repository),
    orchestrator: AnalysisOrchestrator = Depends(get_analysis_orchestrator),
) -> MobileAnalyseResponse:
    """Stateless, PII-redacted conversation analysis returning evidence, timeline, and uncertainty.

    Never stores transcripts or declares with certainty that any individual is a criminal.
    """
    if payload.messages:
        parsed_messages = [
            MessageCreate(
                sender_role=m.sender_role,
                content=m.content,
                sent_at=m.sent_at,
                metadata={"ocr_source": payload.ocr_source, "language_hint": payload.language_hint},
            )
            for m in payload.messages
        ]
    else:
        parsed_messages = _parse_transcript(payload.transcript or "")

    abuse_guard: AbuseGuard | None = getattr(request.app.state, "abuse_guard", None)
    if abuse_guard is not None:
        client_host = request.client.host if request.client else "unknown"
        abuse_guard.check(client_host, [m.content for m in parsed_messages])

    assessment = await orchestrator.analyze_ephemeral(
        repo,
        parsed_messages,
        window_size=max(10, min(len(parsed_messages), 50)),
    )

    sender_by_seq: dict[int, SenderRole] = {
        idx: msg.sender_role for idx, msg in enumerate(parsed_messages, start=1)
    }

    tactics = list(
        dict.fromkeys(
            [
                *assessment.psychological_tactics,
                *(_humanize_tactic(t.tactic_code) for t in assessment.detected_tactics),
            ]
        )
    )

    summary = ensure_non_accusatory(assessment.summary_explanation)
    uncertainty_note = ensure_non_accusatory(
        f"{DEFAULT_UNCERTAINTY_NOTE} Risk estimate reflects "
        f"{assessment.confidence_band.lower()} signal confidence based solely on the "
        "submitted messages."
    )

    return MobileAnalyseResponse(
        analysis_id=assessment.assessment_id,
        risk_level=_severity_to_risk_level(assessment.severity),
        risk_score=assessment.overall_score,
        category=_map_category(assessment),
        manipulation_tactics=tactics,
        message_evidence=_build_evidence_items(assessment, sender_by_seq),
        timeline=_build_timeline(assessment),
        recommended_actions=assessment.recommended_actions,
        summary=summary,
        uncertainty_note=uncertainty_note,
        disclaimer=RISK_DISCLAIMER,
        confidence_band=assessment.confidence_band,
        confidence_label=_confidence_label_for_band(assessment.confidence_band),
        confidence_score=assessment.confidence_score,
        ocr_source=payload.ocr_source,
        degraded_mode=assessment.degraded_mode,
        model_version=assessment.pipeline_version,
        created_at=assessment.created_at,
    )
