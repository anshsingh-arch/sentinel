"""Phase 6 Early-Warning Engine and 5 comparable sequential prediction models.

All models operate strictly on causal conversation prefixes `messages[:t]` so future
messages never leak into earlier-turn predictions.
"""

from __future__ import annotations

import math
from typing import Protocol

from app.ai.classifier import ThreatClassifier
from app.ai.heuristics import evaluate_heuristics
from app.ai.llm_reasoner import LLMReasoner
from app.ai.multiturn.conversation_tracker import track_conversation_progression
from app.schemas.multiturn import (
    ConversationProgressionMetrics,
    ConversationStage,
    EarlyWarningPrediction,
    EarlyWarningTarget,
    RiskTimelinePoint,
)

_STAGE_SEVERITY_INDEX: dict[ConversationStage, float] = {
    "benign_interaction": 0.0,
    "initial_contact": 0.1,
    "engagement": 0.55,
    "trust_and_intimacy_development": 0.35,
    "isolation_or_manipulation": 0.72,
    "personal_info_or_content_acquisition": 0.78,
    "coercion": 0.90,
    "termination_exploitation_attempt": 0.96,
    "exploitation_attempt": 0.96,
    "threat_or_extortion_demand": 1.0,
}

FEATURE_NAMES: tuple[str, ...] = (
    "norm_turn_count",
    "distinct_tactics",
    "financial_signals",
    "romance_trust_signals",
    "secrecy_isolation_signals",
    "sextortion_harvesting_signals",
    "prescam_tactics",
    "urgency_signals",
    "authority_fear_signals",
    "peak_causal_risk",
    "risk_velocity",
    "stage_index",
)

# Pre-calibrated default logistic weights (overwritten when `.fit()` is called on train split)
_DEFAULT_LOGREG_WEIGHTS: tuple[float, ...] = (
    0.05,   # norm_turn_count
    1.15,   # distinct_tactics
    1.40,   # financial_signals
    0.35,   # romance_trust_signals (low alone to avoid false positives on affection)
    0.65,   # secrecy_isolation_signals (needs corroboration)
    1.95,   # sextortion_harvesting_signals
    0.95,   # prescam_tactics
    0.80,   # urgency_signals
    1.30,   # authority_fear_signals
    2.40,   # peak_causal_risk
    0.50,   # risk_velocity
    1.35,   # stage_index
)
_DEFAULT_LOGREG_BIAS = -2.35


def _sigmoid(z: float) -> float:
    clamped = max(-30.0, min(30.0, z))
    return 1.0 / (1.0 + math.exp(-clamped))


def extract_prefix_features(
    prefix_window: list[tuple[int, str, str]],
) -> list[float]:
    """Extract a 12-dim strictly causal feature vector from `prefix_window`."""
    hits = evaluate_heuristics(prefix_window)
    _, timeline, progression = track_conversation_progression(prefix_window)

    codes = {h.tactic_code for h in hits}
    prescam = {h.prescam_tactic for h in hits if h.prescam_tactic}

    fin_count = sum(1 for h in hits if h.domain == "financial_scam")
    trust_count = sum(
        1
        for c in codes
        if c in {"ACCELERATED_INTIMACY_GROOMING", "MANIPULATIVE_TRUST_BUILDING", "PRESCAM_LIKING"}
    )
    secrecy_count = sum(
        1 for c in codes if c in {"ISOLATION_ATTEMPT", "SUSPICIOUS_SECRECY_REQUEST"}
    )
    sext_harvest_count = sum(
        1
        for c in codes
        if c
        in {
            "SENSITIVE_INFO_HARVESTING",
            "INTIMATE_MEDIA_BLACKMAIL",
            "COERCIVE_EXTORTION_DEMAND",
            "PERSONAL_EXPOSURE_THREAT",
            "BLACKMAIL_INTIMIDATION",
            "REPEATED_EXTORTION_ESCALATION",
        }
    )
    urgency_count = sum(
        1 for c in codes if c in {"PRESCAM_URGENCY_SCARCITY", "PAYMENT_PRESSURE_REQUEST"}
    )
    auth_fear_count = sum(
        1 for c in codes if c in {"PRESCAM_AUTHORITY", "PRESCAM_FEAR_INTIMIDATION"}
    )
    stage_idx = _STAGE_SEVERITY_INDEX.get(progression.current_stage, 0.0)
    peak_risk = (timeline[-1].risk_score if timeline else 0) / 100.0

    return [
        min(1.0, len(prefix_window) / 8.0),
        min(1.0, len(codes) / 5.0),
        min(1.0, fin_count / 3.0),
        min(1.0, trust_count / 2.0),
        min(1.0, secrecy_count / 2.0),
        min(1.0, sext_harvest_count / 2.0),
        min(1.0, len(prescam) / 4.0),
        min(1.0, urgency_count / 2.0),
        min(1.0, auth_fear_count / 2.0),
        peak_risk,
        min(1.0, progression.risk_velocity / 50.0),
        stage_idx,
    ]


class EarlyWarningModel(Protocol):
    """Unified async interface for comparing early-warning approaches on causal prefixes."""

    name: str

    async def predict_prefix_probability(
        self, prefix_window: list[tuple[int, str, str]]
    ) -> float: ...


class TurnPositionBaseline:
    """Baseline 1: Predicts risk solely from turn position (no content understanding)."""

    name = "turn_position_baseline"

    async def predict_prefix_probability(
        self, prefix_window: list[tuple[int, str, str]]
    ) -> float:
        turns = len(prefix_window)
        return round(min(0.95, 0.15 + 0.14 * turns), 4)


class RuleBasedEarlyWarning:
    """Baseline 2: Causal stage + multi-tactic combination early-warning heuristic."""

    name = "rule_based_baseline"

    async def predict_prefix_probability(
        self, prefix_window: list[tuple[int, str, str]]
    ) -> float:
        hits = evaluate_heuristics(prefix_window)
        _, timeline, progression = track_conversation_progression(prefix_window)
        if not hits:
            return 0.05

        codes = {h.tactic_code for h in hits}
        # Anti-false-positive guard: isolated soft signal alone stays below 0.35
        if all(h.requires_corroboration for h in hits) and len(codes) == 1:
            return 0.24

        base = (timeline[-1].risk_score if timeline else 0) / 100.0
        stage_bonus = 0.0
        if progression.current_stage in (
            "isolation_or_manipulation",
            "personal_info_or_content_acquisition",
        ):
            stage_bonus = 0.22
        elif progression.current_stage in ("engagement", "coercion"):
            stage_bonus = 0.18
        elif progression.current_stage in (
            "exploitation_attempt",
            "termination_exploitation_attempt",
            "threat_or_extortion_demand",
        ):
            stage_bonus = 0.25

        # Multi-tactic early-warning synergy (e.g., trust + secrecy before money ask)
        if len(codes) >= 2:
            stage_bonus += 0.12
        return round(min(0.99, max(0.05, base + stage_bonus)), 4)


class ClassicalMLLogRegEarlyWarning:
    """Model 3: Pure-Python L2-regularized Logistic Regression on causal prefix features."""

    name = "classical_ml_logreg"

    def __init__(
        self,
        weights: list[float] | None = None,
        bias: float = _DEFAULT_LOGREG_BIAS,
    ) -> None:
        self.weights: list[float] = (
            list(weights) if weights is not None else list(_DEFAULT_LOGREG_WEIGHTS)
        )
        self.bias: float = bias

    def fit(
        self,
        features_list: list[list[float]],
        labels: list[int],
        *,
        lr: float = 0.35,
        epochs: int = 350,
        l2: float = 0.02,
    ) -> None:
        """Train logistic regression via batch gradient descent on causal prefix examples."""
        if not features_list:
            return
        n = len(features_list)
        dim = len(features_list[0])
        self.weights = [0.0] * dim
        self.bias = 0.0

        for _ in range(epochs):
            grad_w = [0.0] * dim
            grad_b = 0.0
            for x, y in zip(features_list, labels, strict=True):
                dot = sum(w * xi for w, xi in zip(self.weights, x, strict=True))
                pred = _sigmoid(dot + self.bias)
                err = pred - float(y)
                grad_b += err
                for j in range(dim):
                    grad_w[j] += err * x[j]

            for j in range(dim):
                self.weights[j] -= lr * ((grad_w[j] / n) + l2 * self.weights[j])
            self.bias -= lr * (grad_b / n)

    def predict_from_features(self, features: list[float]) -> float:
        z = sum(w * xi for w, xi in zip(self.weights, features, strict=True)) + self.bias
        return round(_sigmoid(z), 4)

    async def predict_prefix_probability(
        self, prefix_window: list[tuple[int, str, str]]
    ) -> float:
        feats = extract_prefix_features(prefix_window)
        return self.predict_from_features(feats)


class TransformerEarlyWarning:
    """Model 4: Transformer / zero-shot classifier applied strictly to the causal prefix."""

    name = "transformer_zero_shot"

    def __init__(self, classifier: ThreatClassifier) -> None:
        self._classifier = classifier

    async def predict_prefix_probability(
        self, prefix_window: list[tuple[int, str, str]]
    ) -> float:
        window_text = "\n".join(t for _, role, t in prefix_window if role != "user")
        if not window_text:
            window_text = "\n".join(t for _, _, t in prefix_window)
        scores = await self._classifier.classify(window_text)
        return round(max(scores.values(), default=0.0), 4)


class LLMEarlyWarning:
    """Model 5: Schema-bound LLM predictor applied strictly to the causal prefix."""

    name = "llm_predictor"

    def __init__(self, classifier: ThreatClassifier, reasoner: LLMReasoner) -> None:
        self._classifier = classifier
        self._reasoner = reasoner

    async def predict_prefix_probability(
        self, prefix_window: list[tuple[int, str, str]]
    ) -> float:
        hits = evaluate_heuristics(prefix_window)
        redacted_lines = [f"[{role}] {text}" for _, role, text in prefix_window]
        window_text = "\n".join(t for _, role, t in prefix_window if role != "user")
        if not window_text:
            window_text = "\n".join(t for _, _, t in prefix_window)
        cls_scores = await self._classifier.classify(window_text)
        output = await self._reasoner.reason(
            redacted_lines=redacted_lines,
            hits=hits,
            classifier_scores=cls_scores,
            playbooks=[],
        )
        peak = max(output.domain_scores.model_dump().values(), default=0)
        return round(peak / 100.0, 4)


def estimate_target_early_warnings(
    prefix_window: list[tuple[int, str, str]],
    timeline: list[RiskTimelinePoint],
    progression: ConversationProgressionMetrics,
    *,
    alert_threshold: float = 0.55,
) -> tuple[list[EarlyWarningPrediction], float, bool]:
    """Estimate trajectory probabilities across all 5 downstream harm targets."""
    hits = evaluate_heuristics(prefix_window)
    codes = {h.tactic_code for h in hits}
    isolated_soft = bool(hits) and all(h.requires_corroboration for h in hits) and len(codes) == 1

    def _cap(val: float) -> float:
        clamped = max(0.02, min(0.99, val))
        if isolated_soft:
            clamped = min(clamped, 0.28)
        return round(clamped, 3)

    # 1. Financial exploitation (fake jobs, investments, authority/fear + money)
    fin_exp = 0.05
    if codes & {"FAKE_JOB_PREPAID_TASK", "INVESTMENT_GUARANTEED_RETURN"}:
        fin_exp += 0.72
    if codes & {"PRESCAM_PHANTOM_RICHES", "PRESCAM_SOCIAL_PROOF", "PRESCAM_CONSISTENCY"}:
        fin_exp += 0.36
    if codes & {"PRESCAM_AUTHORITY", "PRESCAM_FEAR_INTIMIDATION"}:
        fin_exp += 0.34
    if "PAYMENT_PRESSURE_REQUEST" in codes:
        fin_exp += 0.30

    # 2. Payment manipulation (UPI QR/PIN, OTP, AnyDesk)
    pay_manip = 0.04
    if codes & {"UPI_COLLECT_QR_FRAUD", "BANK_IMPERSONATION_OTP", "REMOTE_ACCESS_APP_TRAP"}:
        pay_manip += 0.84
    if "PAYMENT_PRESSURE_REQUEST" in codes:
        pay_manip += 0.34
    if "PRESCAM_URGENCY_SCARCITY" in codes:
        pay_manip += 0.20

    # 3. Identity theft (phishing links, KYC/PAN/Aadhaar/passport harvesting)
    id_theft = 0.04
    if "PHISHING_CREDENTIAL_LINK" in codes:
        id_theft += 0.74
    if "SENSITIVE_INFO_HARVESTING" in codes:
        id_theft += 0.62
    if codes & {"BANK_IMPERSONATION_OTP", "PRESCAM_PRETEXT_TRUST"}:
        id_theft += 0.28

    # 4. Relationship-based financial exploitation
    rel_fin = 0.04
    has_trust = bool(
        codes & {"ACCELERATED_INTIMACY_GROOMING", "MANIPULATIVE_TRUST_BUILDING", "PRESCAM_LIKING"}
    )
    has_sec = bool(codes & {"ISOLATION_ATTEMPT", "SUSPICIOUS_SECRECY_REQUEST"})
    if "FABRICATED_EMERGENCY_MONEY" in codes:
        rel_fin += 0.80
    if has_trust:
        rel_fin += 0.24
    if has_sec:
        rel_fin += 0.34
    if has_trust and has_sec:
        rel_fin += 0.16
    if (has_trust or has_sec) and (
        codes & {"PAYMENT_PRESSURE_REQUEST", "PRESCAM_SOCIAL_NORMS"}
    ):
        rel_fin += 0.32

    # 5. Sextortion & blackmail
    sext_prob = 0.03
    if codes & {
        "INTIMATE_MEDIA_BLACKMAIL",
        "COERCIVE_EXTORTION_DEMAND",
        "REPEATED_EXTORTION_ESCALATION",
    }:
        sext_prob += 0.90
    if codes & {"PERSONAL_EXPOSURE_THREAT", "BLACKMAIL_INTIMIDATION"}:
        sext_prob += 0.76
    if "SENSITIVE_INFO_HARVESTING" in codes:
        sext_prob += 0.56
    if has_sec and "SENSITIVE_INFO_HARVESTING" in codes:
        sext_prob += 0.18

    raw_targets: list[tuple[EarlyWarningTarget, float, str]] = [
        (
            "financial_exploitation",
            _cap(fin_exp),
            "Signals of phantom riches, prepaid tasks, or coercive authority-driven monetization.",
        ),
        (
            "payment_manipulation",
            _cap(pay_manip),
            (
                "Signals of OTP/PIN harvesting, reverse-UPI traps, remote-access apps, "
                "or urgent transfers."
            ),
        ),
        (
            "identity_theft",
            _cap(id_theft),
            "Signals of KYC phishing links, identity document requests, or credential pretexting.",
        ),
        (
            "relationship_financial_exploitation",
            _cap(rel_fin),
            "Trajectory from rapid intimacy/trust-building and secrecy toward financial requests.",
        ),
        (
            "sextortion_blackmail",
            _cap(sext_prob),
            (
                "Signals of intimate content harvesting, contact-list leverage, "
                "or explicit leak threats."
            ),
        ),
    ]

    predictions = [
        EarlyWarningPrediction(
            target=target,
            probability=prob,
            alert_triggered=prob >= alert_threshold,
            rationale=rationale if prob >= 0.30 else "No elevated trajectory toward this harm.",
        )
        for target, prob, rationale in raw_targets
    ]

    # Blend peak target probability with classical ML prefix probability
    ml_model = ClassicalMLLogRegEarlyWarning()
    ml_prob = ml_model.predict_from_features(extract_prefix_features(prefix_window))
    peak_target_prob = max((p.probability for p in predictions), default=0.0)
    ml_score = ml_prob if not isolated_soft else min(ml_prob, 0.28)
    overall_ew = round(max(peak_target_prob, ml_score), 3)
    triggered = any(p.alert_triggered for p in predictions) or (
        overall_ew >= alert_threshold and not isolated_soft
    )
    return predictions, overall_ew, triggered
