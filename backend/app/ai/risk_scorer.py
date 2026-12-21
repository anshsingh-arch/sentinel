"""Stage 5: Decomposable multi-domain risk aggregation, escalation velocity, and override floors."""

from datetime import UTC, datetime
from uuid import UUID, uuid4

from app.ai.heuristics import HeuristicHit
from app.schemas.common import ConfidenceBand, Severity, ThreatDomain
from app.schemas.conversation import DetectedTactic, DomainScores, RiskAssessmentResult

_ALL_DOMAINS: tuple[ThreatDomain, ...] = (
    "financial_scam",
    "honey_trap",
    "sextortion",
    "psychological_manipulation",
)

_PRIMARY_HARM_DOMAINS: tuple[ThreatDomain, ...] = (
    "financial_scam",
    "honey_trap",
    "sextortion",
)


def score_to_severity(score: int) -> Severity:
    """Map normalized 0-100 risk score to severity tier."""
    if score >= 75:
        return "CRITICAL"
    if score >= 50:
        return "HIGH"
    if score >= 25:
        return "MODERATE"
    return "LOW"


def _noisy_or(weights: list[float]) -> float:
    """Combine independent signal weights in [0, 1] with diminishing returns."""
    prob_no_threat = 1.0
    for weight in weights:
        clamped = max(0.0, min(1.0, weight))
        prob_no_threat *= 1.0 - clamped
    return 1.0 - prob_no_threat


def compute_risk_assessment(
    hits: list[HeuristicHit],
    *,
    up_to_sequence_no: int,
    conversation_id: UUID | None = None,
    previous_overall_score: int | None = None,
    classifier_scores: dict[ThreatDomain, float] | None = None,
    llm_domain_scores: dict[ThreatDomain, int] | None = None,
    llm_summary: str | None = None,
    llm_actions: list[str] | None = None,
    playbook_refs_by_tactic: dict[str, UUID] | None = None,
    degraded_mode: bool = False,
    pipeline_version: str = "v1.0.0-m4",
) -> RiskAssessmentResult:
    """Aggregate Stage 1/2/4 signals into a transparent, override-protected RiskAssessmentResult."""
    # Deduplicate hits by (domain, tactic_code), keeping highest weight per tactic
    best_by_tactic: dict[tuple[ThreatDomain, str], HeuristicHit] = {}
    for hit in hits:
        key = (hit.domain, hit.tactic_code)
        existing = best_by_tactic.get(key)
        if existing is None or hit.weight > existing.weight:
            best_by_tactic[key] = hit

    deduped_hits = sorted(best_by_tactic.values(), key=lambda h: h.weight, reverse=True)

    raw_domain_scores: dict[ThreatDomain, int] = {}
    for domain in _ALL_DOMAINS:
        domain_hits = [h for h in deduped_hits if h.domain == domain]
        heuristic_score = int(round(_noisy_or([h.weight for h in domain_hits]) * 100))

        # Blend optional ML / LLM scores when available
        components: list[tuple[float, float]] = [(float(heuristic_score), 0.55)]
        if classifier_scores and domain in classifier_scores:
            components.append((max(0.0, min(1.0, classifier_scores[domain])) * 100.0, 0.25))
        if llm_domain_scores and domain in llm_domain_scores:
            components.append((float(max(0, min(100, llm_domain_scores[domain]))), 0.20))

        if len(components) == 1:
            blended = heuristic_score
        else:
            total_w = sum(w for _, w in components)
            blended = int(round(sum(val * w for val, w in components) / total_w))

        # Apply domain-level critical override floor so soft signals cannot dilute acute harm
        domain_floor = max((h.critical_override_floor for h in domain_hits), default=0)
        raw_domain_scores[domain] = max(0, min(100, max(blended, domain_floor)))

    # Overall score is max-dominant so single-domain threats (e.g., pure sextortion) are not diluted
    overall = max(raw_domain_scores.values())

    # Bounded synergy boost when psychological manipulation co-occurs with a primary harm domain
    max_primary = max(raw_domain_scores[d] for d in _PRIMARY_HARM_DOMAINS)
    if raw_domain_scores["psychological_manipulation"] >= 45 and max_primary >= 45:
        overall = min(100, overall + 8)

    # Global critical override floor
    global_floor = max((h.critical_override_floor for h in deduped_hits), default=0)
    overall = max(overall, global_floor)

    severity = score_to_severity(overall)
    escalation_delta = (
        float(overall - previous_overall_score) if previous_overall_score is not None else 0.0
    )

    # Confidence band reflects signal corroboration
    confidence_band: ConfidenceBand
    if global_floor >= 75 or len(deduped_hits) >= 2:
        confidence_band = "HIGH"
    elif len(deduped_hits) == 1:
        confidence_band = "MEDIUM"
    else:
        confidence_band = "LOW" if degraded_mode else "MEDIUM"

    refs = playbook_refs_by_tactic or {}
    detected_tactics = [
        DetectedTactic(
            domain=h.domain,
            tactic_code=h.tactic_code,
            signal_strength=round(h.weight, 3),
            evidence_quote=h.evidence_quote,
            playbook_ref_id=refs.get(h.tactic_code),
        )
        for h in deduped_hits
    ]

    # Collect unique safety guidance actions
    actions: list[str] = []
    for h in deduped_hits:
        if h.guidance and h.guidance not in actions:
            actions.append(h.guidance)
    if llm_actions:
        for act in llm_actions:
            if act and act not in actions:
                actions.append(act)
    if not actions:
        actions.append(
            "No high-risk fraud or manipulation indicators were detected in this window. "
            "Continue verifying unexpected payment or personal information requests independently."
        )

    if llm_summary:
        summary = llm_summary
    elif not deduped_hits:
        summary = (
            "No deterministic indicators of financial scam, honey-trap, sextortion, "
            "or psychological manipulation were detected in the analyzed messages."
        )
    else:
        top_codes = ", ".join(h.tactic_code for h in deduped_hits[:3])
        summary = (
            f"Detected {len(deduped_hits)} risk indicator(s) ({top_codes}) "
            f"resulting in {severity} severity ({overall}/100)."
        )

    return RiskAssessmentResult(
        assessment_id=uuid4(),
        conversation_id=conversation_id,
        up_to_sequence_no=max(1, up_to_sequence_no),
        overall_score=overall,
        severity=severity,
        confidence_band=confidence_band,
        domain_scores=DomainScores(**raw_domain_scores),
        escalation_delta=escalation_delta,
        detected_tactics=detected_tactics,
        summary_explanation=summary,
        recommended_actions=actions,
        degraded_mode=degraded_mode,
        pipeline_version=pipeline_version,
        created_at=datetime.now(UTC),
    )
