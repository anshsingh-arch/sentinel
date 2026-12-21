"""Stage 5: Combination-aware multi-domain risk aggregation and override floors."""

from datetime import UTC, datetime
from uuid import UUID, uuid4

from app.ai.heuristics import HeuristicHit
from app.schemas.common import ConfidenceBand, Severity, ThreatDomain
from app.schemas.conversation import (
    DetectedCategory,
    DetectedTactic,
    DomainScores,
    RiskAssessmentResult,
    SupportingMessageEvidence,
)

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

# Tie-breaking priority when selecting the primary detected category
_CATEGORY_PRIORITY: tuple[ThreatDomain, ...] = (
    "sextortion",
    "financial_scam",
    "honey_trap",
    "psychological_manipulation",
)

_ISOLATED_SIGNAL_CAP = 28

# Soft-signal themes that are benign when appearing alone (without coercion/exploitation)
_AFFECTION_ONLY_TACTICS = frozenset(
    {"ACCELERATED_INTIMACY_GROOMING", "MANIPULATIVE_TRUST_BUILDING", "PRESCAM_LIKING"}
)
_SECRECY_ONLY_TACTICS = frozenset({"SUSPICIOUS_SECRECY_REQUEST"})
_PAYMENT_ONLY_TACTICS = frozenset({"PAYMENT_PRESSURE_REQUEST"})


def _is_isolated_benign_theme(deduped_hits: list[HeuristicHit]) -> bool:
    """Return True when all detected hits are soft signals from one non-coercive theme."""
    if not deduped_hits or not all(h.requires_corroboration for h in deduped_hits):
        return False
    if len(deduped_hits) == 1:
        return True
    codes = {h.tactic_code for h in deduped_hits}
    return (
        codes <= _AFFECTION_ONLY_TACTICS
        or codes <= _SECRECY_ONLY_TACTICS
        or codes <= _PAYMENT_ONLY_TACTICS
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


def _select_detected_category(
    overall: int,
    raw_domain_scores: dict[ThreatDomain, int],
    *,
    isolated_soft_signal: bool,
) -> DetectedCategory:
    """Determine the primary detected threat category or 'benign'."""
    if overall < 35 or isolated_soft_signal:
        return "benign"
    best_domain = max(
        _CATEGORY_PRIORITY,
        key=lambda d: (raw_domain_scores[d], -_CATEGORY_PRIORITY.index(d)),
    )
    if raw_domain_scores[best_domain] < 25:
        return "benign"
    return best_domain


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
    pipeline_version: str = "v2.0.0-phase5",
) -> RiskAssessmentResult:
    """Aggregate Stage 1-4 signals into a transparent, combination-aware assessment.

    Key anti-false-positive invariant:
    An isolated soft signal (affection, secrecy, or a single financial request alone
    without coercion, impersonation, or corroborating manipulation tactics) is capped
    below the HIGH threshold so legitimate conversations are never flagged as scams.
    """
    # Deduplicate hits by (domain, tactic_code), keeping highest weight per tactic
    best_by_tactic: dict[tuple[ThreatDomain, str], HeuristicHit] = {}
    for hit in hits:
        key = (hit.domain, hit.tactic_code)
        existing = best_by_tactic.get(key)
        if existing is None or hit.weight > existing.weight:
            best_by_tactic[key] = hit

    deduped_hits = sorted(best_by_tactic.values(), key=lambda h: h.weight, reverse=True)

    # Check whether the conversation contains ONLY an isolated corroboration-required signal
    isolated_soft_signal = _is_isolated_benign_theme(deduped_hits)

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
        score = max(0, min(100, max(blended, domain_floor)))
        if isolated_soft_signal:
            score = min(score, _ISOLATED_SIGNAL_CAP)
        raw_domain_scores[domain] = score

    # Multi-tactic corroboration boosts when independent behavioral signals combine
    if not isolated_soft_signal and len(deduped_hits) >= 2:
        psych_hits = [h for h in deduped_hits if h.domain == "psychological_manipulation"]
        if len(psych_hits) >= 2:
            raw_domain_scores["psychological_manipulation"] = min(
                100, raw_domain_scores["psychological_manipulation"] + 10
            )

        honey_hits = [h for h in deduped_hits if h.domain == "honey_trap"]
        fin_hits = [h for h in deduped_hits if h.domain == "financial_scam"]
        distinct_domains = {h.domain for h in deduped_hits}
        # Classic romance/honey-trap combination: grooming/secrecy + financial ask or multi-tactic
        if honey_hits and (fin_hits or len(honey_hits) >= 2 or len(distinct_domains) >= 2):
            boost = 18 if (fin_hits or len(deduped_hits) >= 3) else 10
            raw_domain_scores["honey_trap"] = min(100, raw_domain_scores["honey_trap"] + boost)

    # Overall score is max-dominant so single-domain threats (e.g., pure sextortion) are not diluted
    overall = max(raw_domain_scores.values())

    # Bounded synergy boost when psychological manipulation co-occurs with a primary harm domain
    max_primary = max(raw_domain_scores[d] for d in _PRIMARY_HARM_DOMAINS)
    if (
        not isolated_soft_signal
        and raw_domain_scores["psychological_manipulation"] >= 45
        and max_primary >= 45
    ):
        overall = min(100, overall + 8)

    # Multi-signal corroboration floor for 3+ distinct tactics spanning >= 2 domains
    if (
        not isolated_soft_signal
        and len(deduped_hits) >= 3
        and len({h.domain for h in deduped_hits}) >= 2
    ):
        overall = max(overall, 58)

    # Global critical override floor
    global_floor = max((h.critical_override_floor for h in deduped_hits), default=0)
    overall = max(overall, global_floor)
    if isolated_soft_signal:
        overall = min(overall, _ISOLATED_SIGNAL_CAP)

    severity = score_to_severity(overall)
    detected_category = _select_detected_category(
        overall,
        raw_domain_scores,
        isolated_soft_signal=isolated_soft_signal,
    )
    escalation_delta = (
        float(overall - previous_overall_score) if previous_overall_score is not None else 0.0
    )

    # Confidence band & numeric confidence calibrated from signal corroboration
    confidence_band: ConfidenceBand
    if global_floor >= 75:
        confidence_band = "HIGH"
        confidence_score = 0.92
    elif not isolated_soft_signal and len(deduped_hits) >= 3:
        confidence_band = "HIGH"
        confidence_score = 0.86
    elif not isolated_soft_signal and len(deduped_hits) == 2:
        confidence_band = "HIGH"
        confidence_score = 0.78
    elif len(deduped_hits) == 1 and not isolated_soft_signal:
        confidence_band = "MEDIUM"
        confidence_score = 0.65
    elif isolated_soft_signal:
        confidence_band = "LOW"
        confidence_score = 0.42
    else:
        confidence_band = "LOW" if degraded_mode else "MEDIUM"
        confidence_score = 0.50 if degraded_mode else 0.74

    if degraded_mode:
        confidence_score = max(0.15, round(confidence_score - 0.12, 2))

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

    # Map every supporting message hit with sequence number and human-readable explanation
    sorted_all_hits = sorted(hits, key=lambda h: (h.sequence_no, -h.weight))
    supporting_messages = [
        SupportingMessageEvidence(
            sequence_no=h.sequence_no,
            domain=h.domain,
            tactic_code=h.tactic_code,
            evidence_quote=h.evidence_quote,
            explanation=h.explanation or f"Matched {h.tactic_code} indicator.",
            prescam_tactic=h.prescam_tactic,
        )
        for h in sorted_all_hits
    ]

    psychological_tactics = sorted(
        {h.prescam_tactic for h in hits if h.prescam_tactic is not None}
    )

    # Collect unique safety guidance actions
    actions: list[str] = []
    for h in deduped_hits:
        if h.guidance and h.guidance not in actions:
            actions.append(h.guidance)
    if llm_actions and not isolated_soft_signal:
        for act in llm_actions:
            if act and act not in actions:
                actions.append(act)
    if not actions:
        actions.append(
            "No high-risk fraud or manipulation indicators were detected in this window. "
            "Continue verifying unexpected payment or personal information requests independently."
        )

    if isolated_soft_signal:
        summary = (
            f"Observed a single isolated contextual signal ({deduped_hits[0].tactic_code}) "
            "without corroborating coercion, impersonation, or multi-tactic manipulation. "
            "An isolated expression of affection, secrecy, or a single financial request alone "
            "is not sufficient to classify a conversation as a scam."
        )
    elif llm_summary:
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
        detected_category=detected_category,
        confidence_band=confidence_band,
        confidence_score=confidence_score,
        domain_scores=DomainScores(**raw_domain_scores),
        escalation_delta=escalation_delta,
        detected_tactics=detected_tactics,
        supporting_messages=supporting_messages,
        psychological_tactics=psychological_tactics,
        summary_explanation=summary,
        recommended_actions=actions,
        degraded_mode=degraded_mode,
        pipeline_version=pipeline_version,
        created_at=datetime.now(UTC),
    )
