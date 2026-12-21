"""Phase 6 Multi-Turn Conversation Intelligence Engine facade."""

from __future__ import annotations

from app.ai.multiturn.conversation_tracker import track_conversation_progression
from app.ai.multiturn.early_warning import estimate_target_early_warnings
from app.ai.multiturn.next_action_forecaster import forecast_next_action
from app.schemas.multiturn import MultiTurnIntelligence


def analyze_multiturn_conversation(
    prepared_window: list[tuple[int, str, str]],
    *,
    early_warning_threshold: float = 0.55,
) -> MultiTurnIntelligence:
    """Run causal stage detection, risk timeline, early-warning, and next-action forecasting."""
    message_analyses, timeline, progression = track_conversation_progression(prepared_window)
    early_warnings, overall_ew, triggered = estimate_target_early_warnings(
        prepared_window,
        timeline,
        progression,
        alert_threshold=early_warning_threshold,
    )
    observed_tactics = {t for m in message_analyses for t in m.detected_tactics}
    forecast = forecast_next_action(progression, observed_tactics)

    return MultiTurnIntelligence(
        message_analyses=message_analyses,
        timeline=timeline,
        progression=progression,
        early_warnings=early_warnings,
        overall_early_warning_score=overall_ew,
        early_warning_triggered=triggered,
        next_action_forecast=forecast,
        model_version="v3.0.0-phase6",
    )
