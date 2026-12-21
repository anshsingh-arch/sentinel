"""Phase 6 schemas: Multi-turn stage detection, risk timeline, early warning, and forecasting."""

from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.common import SenderRole, Severity

ConversationStage = Literal[
    # Shared & benign
    "benign_interaction",
    "initial_contact",
    # Financial scam stages
    "engagement",
    "termination_exploitation_attempt",
    # Romance & honey-trap stages
    "trust_and_intimacy_development",
    "isolation_or_manipulation",
    "exploitation_attempt",
    # Sextortion stages
    "personal_info_or_content_acquisition",
    "coercion",
    "threat_or_extortion_demand",
]

EarlyWarningTarget = Literal[
    "financial_exploitation",
    "payment_manipulation",
    "identity_theft",
    "relationship_financial_exploitation",
    "sextortion_blackmail",
]


class MessageLevelAnalysis(BaseModel):
    """Per-message chronological analysis with evidence and behavioral shifts."""

    sequence_no: int = Field(..., ge=1)
    sender_role: SenderRole
    stage: ConversationStage
    detected_tactics: list[str] = Field(default_factory=list)
    psychological_tactics: list[str] = Field(default_factory=list)
    exploitation_signals: list[str] = Field(default_factory=list)
    supporting_evidence: list[str] = Field(default_factory=list)
    behavioural_changes: list[str] = Field(default_factory=list)


class RiskTimelinePoint(BaseModel):
    """Causal risk state snapshot at a specific message position."""

    sequence_no: int = Field(..., ge=1)
    sender_role: SenderRole
    stage: ConversationStage
    detected_tactics: list[str] = Field(default_factory=list)
    risk_score: int = Field(..., ge=0, le=100)
    severity: Severity
    risk_delta: int = 0
    new_findings: list[str] = Field(default_factory=list)
    reason_for_change: str


class ConversationProgressionMetrics(BaseModel):
    """Conversation-level behavioral progression and escalation summary."""

    current_stage: ConversationStage
    stage_sequence: list[ConversationStage] = Field(default_factory=list)
    tactic_transitions: list[str] = Field(default_factory=list)
    suspicious_request_count: int = Field(default=0, ge=0)
    urgency_escalation_count: int = Field(default=0, ge=0)
    secrecy_isolation_count: int = Field(default=0, ge=0)
    financial_demand_count: int = Field(default=0, ge=0)
    threat_escalation_count: int = Field(default=0, ge=0)
    peak_risk_score: int = Field(default=0, ge=0, le=100)
    risk_velocity: float = 0.0


class EarlyWarningPrediction(BaseModel):
    """Risk trajectory probability for a specific downstream harm target."""

    target: EarlyWarningTarget
    probability: float = Field(..., ge=0.0, le=1.0)
    alert_triggered: bool
    rationale: str


class NextActionForecast(BaseModel):
    """Research-grade forecast of the likely next suspicious action or tactic."""

    likely_next_action: str
    likely_next_tactic: str
    probability: float = Field(..., ge=0.0, le=1.0)
    rationale: str
    is_research_estimate: bool = True
    disclaimer: str = (
        "Experimental research forecast derived from observed conversational transitions; "
        "not a guaranteed prediction."
    )


class MultiTurnIntelligence(BaseModel):
    """Complete Phase 6 multi-turn conversation intelligence payload."""

    message_analyses: list[MessageLevelAnalysis] = Field(default_factory=list)
    timeline: list[RiskTimelinePoint] = Field(default_factory=list)
    progression: ConversationProgressionMetrics
    early_warnings: list[EarlyWarningPrediction] = Field(default_factory=list)
    overall_early_warning_score: float = Field(default=0.0, ge=0.0, le=1.0)
    early_warning_triggered: bool = False
    next_action_forecast: NextActionForecast | None = None
    model_version: str = "v3.0.0-phase6"
