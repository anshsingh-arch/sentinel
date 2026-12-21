"""Research capability: Next-action & next-tactic forecasting from stage transitions.

Explicitly framed as an experimental research estimate rather than a guaranteed prediction.
"""

from __future__ import annotations

from app.schemas.multiturn import (
    ConversationProgressionMetrics,
    NextActionForecast,
)


def forecast_next_action(
    progression: ConversationProgressionMetrics,
    observed_tactics: set[str],
) -> NextActionForecast | None:
    """Estimate the likely next suspicious action conditioned on current stage & tactics."""
    stage = progression.current_stage

    if stage in ("benign_interaction", "initial_contact") and not observed_tactics:
        return None

    if stage == "trust_and_intimacy_development":
        return NextActionForecast(
            likely_next_action=(
                "Attempt to move conversation off-platform, request secrecy, or discourage "
                "discussing the relationship with friends/family."
            ),
            likely_next_tactic="ISOLATION_ATTEMPT / SUSPICIOUS_SECRECY_REQUEST",
            probability=0.62,
            rationale=(
                "Rapid trust and intimacy building frequently precedes isolation or secrecy "
                "before a financial or personal-info request is introduced."
            ),
        )

    if stage == "isolation_or_manipulation":
        return NextActionForecast(
            likely_next_action=(
                "Introduce a fabricated emergency (travel, customs, medical) or urgent "
                "money/UPI/crypto request."
            ),
            likely_next_tactic="FABRICATED_EMERGENCY_MONEY / PAYMENT_PRESSURE_REQUEST",
            probability=0.74,
            rationale=(
                "Once secrecy or isolation is established, romance/honey-trap scripts "
                "commonly pivot to time-pressured financial requests."
            ),
        )

    if stage == "personal_info_or_content_acquisition":
        return NextActionForecast(
            likely_next_action=(
                "Leverage collected intimate media or contact details to threaten exposure "
                "and demand money."
            ),
            likely_next_tactic="INTIMATE_MEDIA_BLACKMAIL / COERCIVE_EXTORTION_DEMAND",
            probability=0.76,
            rationale=(
                "Harvesting intimate photos or personal contact lists is a primary precursor "
                "to sextortion and blackmail coercion."
            ),
        )

    if stage == "coercion":
        return NextActionForecast(
            likely_next_action=(
                "Escalate with an explicit monetary deadline and threat to message family, "
                "friends, or workplace contacts."
            ),
            likely_next_tactic="COERCIVE_EXTORTION_DEMAND",
            probability=0.81,
            rationale=(
                "Intimidation and contact-list leverage typically transition directly into "
                "explicit monetary extortion demands."
            ),
        )

    if stage == "threat_or_extortion_demand":
        return NextActionForecast(
            likely_next_action=(
                "Repeat demands for larger sums even if initial demands are met, paired with "
                "shortening deadlines."
            ),
            likely_next_tactic="REPEATED_EXTORTION_ESCALATION",
            probability=0.78,
            rationale=(
                "Active extortion scripts rarely stop after one demand and commonly escalate "
                "pressure across subsequent turns."
            ),
        )

    if stage == "engagement":
        return NextActionForecast(
            likely_next_action=(
                "Request an OTP, UPI PIN/QR scan, remote-access app installation, or upfront "
                "verification/registration payment."
            ),
            likely_next_tactic="BANK_IMPERSONATION_OTP / UPI_COLLECT_QR_FRAUD",
            probability=0.69,
            rationale=(
                "Authority, fear, phantom-riches, or urgency engagement typically prepares "
                "the target for a credential or payment extraction step."
            ),
        )

    # Exploitation already underway (financial or romance)
    return NextActionForecast(
        likely_next_action=(
            "Apply follow-up urgency or sunk-cost ('just one final fee/tax') pressure to "
            "extract additional transfers."
        ),
        likely_next_tactic="PRESCAM_CONSISTENCY / PAYMENT_PRESSURE_REQUEST",
        probability=0.71,
        rationale=(
            "After an initial exploitation attempt, scripts frequently use urgency or "
            "consistency framing to request additional payments."
        ),
    )
