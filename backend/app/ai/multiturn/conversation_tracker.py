"""Causal message-level and conversation-level progression tracker.

Computes per-turn stage, behavioral shifts, risk timeline, and progression metrics
strictly using prefix messages `messages[:t]` so future messages never leak backward.
"""

from __future__ import annotations

from app.ai.detectors.base import HeuristicHit
from app.ai.heuristics import evaluate_heuristics
from app.ai.multiturn.stage_classifier import classify_turn_stage
from app.ai.risk_scorer import compute_risk_assessment
from app.schemas.common import SenderRole
from app.schemas.multiturn import (
    ConversationProgressionMetrics,
    ConversationStage,
    MessageLevelAnalysis,
    RiskTimelinePoint,
)

_URGENCY_TACTICS = frozenset({"PRESCAM_URGENCY_SCARCITY", "PAYMENT_PRESSURE_REQUEST"})
_SECRECY_ISOLATION_TACTICS = frozenset({"ISOLATION_ATTEMPT", "SUSPICIOUS_SECRECY_REQUEST"})
_FINANCIAL_DEMAND_TACTICS = frozenset(
    {
        "BANK_IMPERSONATION_OTP",
        "REMOTE_ACCESS_APP_TRAP",
        "UPI_COLLECT_QR_FRAUD",
        "FAKE_JOB_PREPAID_TASK",
        "INVESTMENT_GUARANTEED_RETURN",
        "PHISHING_CREDENTIAL_LINK",
        "PAYMENT_PRESSURE_REQUEST",
        "FABRICATED_EMERGENCY_MONEY",
    }
)
_THREAT_TACTICS = frozenset(
    {
        "INTIMATE_MEDIA_BLACKMAIL",
        "COERCIVE_EXTORTION_DEMAND",
        "PERSONAL_EXPOSURE_THREAT",
        "BLACKMAIL_INTIMIDATION",
        "REPEATED_EXTORTION_ESCALATION",
        "PRESCAM_FEAR_INTIMIDATION",
        "PRESCAM_AUTHORITY",
    }
)
_TRUST_GROOMING_TACTICS = frozenset(
    {
        "ACCELERATED_INTIMACY_GROOMING",
        "MANIPULATIVE_TRUST_BUILDING",
        "PRESCAM_LIKING",
        "PRESCAM_PRETEXT_TRUST",
    }
)
_EXPLOITATION_TACTICS = _FINANCIAL_DEMAND_TACTICS | {
    "SENSITIVE_INFO_HARVESTING",
    "INTIMATE_MEDIA_BLACKMAIL",
    "COERCIVE_EXTORTION_DEMAND",
    "PERSONAL_EXPOSURE_THREAT",
    "REPEATED_EXTORTION_ESCALATION",
}


def _normalize_sender_role(role: str) -> SenderRole:
    if role in ("user", "counterparty", "unknown"):
        return role  # type: ignore[return-value]
    return "unknown"


def _detect_behavioural_changes(
    turn_codes: set[str],
    seen_codes: set[str],
    prev_stage: ConversationStage | None,
    stage: ConversationStage,
) -> list[str]:
    changes: list[str] = []
    if prev_stage is not None and stage != prev_stage and stage != "benign_interaction":
        changes.append(f"stage_shift:{prev_stage}->{stage}")
    if (turn_codes & _TRUST_GROOMING_TACTICS) and not (seen_codes & _TRUST_GROOMING_TACTICS):
        changes.append("rapid_trust_or_intimacy_building")
    if (turn_codes & _SECRECY_ISOLATION_TACTICS) and not (seen_codes & _SECRECY_ISOLATION_TACTICS):
        changes.append("escalation_to_secrecy_or_isolation")
    if (turn_codes & _URGENCY_TACTICS) and not (seen_codes & _URGENCY_TACTICS):
        changes.append("urgency_spike")
    if (turn_codes & _FINANCIAL_DEMAND_TACTICS) and not (seen_codes & _FINANCIAL_DEMAND_TACTICS):
        changes.append("pivot_to_financial_request")
    if (turn_codes & _THREAT_TACTICS) and not (seen_codes & _THREAT_TACTICS):
        changes.append("threat_or_coercion_escalation")
    if "REPEATED_EXTORTION_ESCALATION" in turn_codes:
        changes.append("repeated_extortion_pressure")
    return changes


def _explain_risk_change(
    risk_delta: int,
    new_findings: list[str],
    stage: ConversationStage,
    prev_stage: ConversationStage | None,
) -> str:
    if new_findings and risk_delta > 0:
        findings_str = ", ".join(new_findings[:3])
        return (
            f"Risk increased by +{risk_delta} after detecting new indicator(s): {findings_str} "
            f"(stage: {stage})."
        )
    if new_findings and risk_delta == 0:
        findings_str = ", ".join(new_findings[:3])
        return (
            f"New signal(s) noted ({findings_str}) at stage '{stage}', "
            "held stable pending corroboration or already at ceiling."
        )
    if prev_stage is not None and stage != prev_stage:
        return f"Conversation transitioned from '{prev_stage}' to '{stage}' with stable risk."
    if risk_delta < 0:
        return f"Risk eased by {risk_delta} as no new threat indicators appeared on this turn."
    return "No new risk indicators detected on this message."


def track_conversation_progression(
    prepared_window: list[tuple[int, str, str]],
) -> tuple[
    list[MessageLevelAnalysis],
    list[RiskTimelinePoint],
    ConversationProgressionMetrics,
]:
    """Run strictly causal turn-by-turn analysis across `prepared_window`."""
    message_analyses: list[MessageLevelAnalysis] = []
    timeline: list[RiskTimelinePoint] = []

    seen_codes: set[str] = set()
    stage_sequence: list[ConversationStage] = []
    tactic_transitions: list[str] = []
    prev_score = 0
    prev_stage: ConversationStage | None = None
    last_tactic_label: str | None = None

    suspicious_request_count = 0
    urgency_escalation_count = 0
    secrecy_isolation_count = 0
    financial_demand_count = 0
    threat_escalation_count = 0
    positive_deltas: list[int] = []

    for idx in range(len(prepared_window)):
        prefix = prepared_window[: idx + 1]
        seq_no, raw_role, text = prepared_window[idx]
        role = _normalize_sender_role(raw_role)

        # Strictly causal prefix evaluation — never inspects prepared_window[idx + 1:]
        prefix_hits: list[HeuristicHit] = evaluate_heuristics(prefix)
        turn_hits = [h for h in prefix_hits if h.sequence_no == seq_no]

        prefix_assessment = compute_risk_assessment(
            prefix_hits,
            up_to_sequence_no=seq_no,
            previous_overall_score=prev_score if idx > 0 else None,
        )
        score = prefix_assessment.overall_score
        risk_delta = score - prev_score if idx > 0 else score

        stage = classify_turn_stage(
            turn_hits,
            prefix_hits,
            sequence_no=seq_no,
            text=text,
        )

        turn_codes_ordered = list(dict.fromkeys(h.tactic_code for h in turn_hits))
        turn_code_set = set(turn_codes_ordered)
        new_findings = [c for c in turn_codes_ordered if c not in seen_codes]

        psych_tactics = sorted({h.prescam_tactic for h in turn_hits if h.prescam_tactic})
        exploitation_signals = [c for c in turn_codes_ordered if c in _EXPLOITATION_TACTICS]
        evidence_quotes = list(dict.fromkeys(h.evidence_quote for h in turn_hits))
        behavioural_changes = _detect_behavioural_changes(
            turn_code_set, seen_codes, prev_stage, stage
        )

        # Update progression counters
        if turn_code_set & _EXPLOITATION_TACTICS:
            suspicious_request_count += 1
        if turn_code_set & _URGENCY_TACTICS:
            urgency_escalation_count += 1
        if turn_code_set & _SECRECY_ISOLATION_TACTICS:
            secrecy_isolation_count += 1
        if turn_code_set & _FINANCIAL_DEMAND_TACTICS:
            financial_demand_count += 1
        if turn_code_set & _THREAT_TACTICS:
            threat_escalation_count += 1
        if risk_delta > 0:
            positive_deltas.append(risk_delta)

        # Track compact tactic transitions across turns
        if turn_codes_ordered:
            primary_turn_tactic = turn_codes_ordered[0]
            if last_tactic_label is not None and primary_turn_tactic != last_tactic_label:
                tactic_transitions.append(f"{last_tactic_label} -> {primary_turn_tactic}")
            last_tactic_label = primary_turn_tactic

        reason = _explain_risk_change(risk_delta, new_findings, stage, prev_stage)

        message_analyses.append(
            MessageLevelAnalysis(
                sequence_no=seq_no,
                sender_role=role,
                stage=stage,
                detected_tactics=turn_codes_ordered,
                psychological_tactics=psych_tactics,
                exploitation_signals=exploitation_signals,
                supporting_evidence=evidence_quotes,
                behavioural_changes=behavioural_changes,
            )
        )
        timeline.append(
            RiskTimelinePoint(
                sequence_no=seq_no,
                sender_role=role,
                stage=stage,
                detected_tactics=turn_codes_ordered,
                risk_score=score,
                severity=prefix_assessment.severity,
                risk_delta=risk_delta,
                new_findings=new_findings,
                reason_for_change=reason,
            )
        )

        if not stage_sequence or stage_sequence[-1] != stage:
            stage_sequence.append(stage)
        seen_codes.update(turn_code_set)
        prev_score = score
        prev_stage = stage

    peak_risk = max((pt.risk_score for pt in timeline), default=0)
    risk_velocity = round(
        sum(positive_deltas) / max(1, len(prepared_window)),
        2,
    )
    current_stage: ConversationStage = (
        stage_sequence[-1] if stage_sequence else "benign_interaction"
    )

    progression = ConversationProgressionMetrics(
        current_stage=current_stage,
        stage_sequence=stage_sequence,
        tactic_transitions=tactic_transitions,
        suspicious_request_count=suspicious_request_count,
        urgency_escalation_count=urgency_escalation_count,
        secrecy_isolation_count=secrecy_isolation_count,
        financial_demand_count=financial_demand_count,
        threat_escalation_count=threat_escalation_count,
        peak_risk_score=peak_risk,
        risk_velocity=risk_velocity,
    )
    return message_analyses, timeline, progression
