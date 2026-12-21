"""Unit, causality, and API integration tests for Phase 6 — Multi-Turn Intelligence."""

import pytest
from fastapi.testclient import TestClient

from app.ai.multiturn import (
    analyze_multiturn_conversation,
    extract_prefix_features,
    track_conversation_progression,
)
from evals.run_early_warning_eval import run_early_warning_benchmark


# ── 1. Flexible Stage Detection Across All 3 Scam Domains ────────────────────
def test_stage_detection_financial_progression() -> None:
    window = [
        (1, "counterparty", "Hello, calling from bank support."),
        (2, "counterparty", "Your account will be frozen within 10 minutes."),
        (3, "counterparty", "Share your 6 digit OTP right now to unblock."),
    ]
    _, timeline, progression = track_conversation_progression(window)
    assert timeline[0].stage == "initial_contact"
    assert timeline[1].stage == "engagement"
    assert timeline[2].stage == "termination_exploitation_attempt"
    assert progression.current_stage == "termination_exploitation_attempt"
    assert progression.financial_demand_count >= 1


def test_stage_detection_romance_honeytrap_progression() -> None:
    window = [
        (1, "counterparty", "Hey, nice to meet you!"),
        (2, "counterparty", "I've never trusted anyone like this."),
        (3, "counterparty", "Keep our plan between us."),
        (4, "counterparty", "Can you send ₹20,000 tonight?"),
    ]
    analyses, timeline, progression = track_conversation_progression(window)
    assert timeline[0].stage == "initial_contact"
    assert timeline[1].stage == "trust_and_intimacy_development"
    assert timeline[2].stage == "isolation_or_manipulation"
    assert timeline[3].stage == "exploitation_attempt"
    assert progression.secrecy_isolation_count >= 1
    assert progression.financial_demand_count >= 1
    assert any("pivot_to_financial_request" in m.behavioural_changes for m in analyses)


def test_stage_detection_sextortion_and_flexible_jump() -> None:
    # Full progression
    staged = [
        (1, "counterparty", "Hello, nice to meet you!"),
        (2, "counterparty", "Send me a private photo."),
        (3, "counterparty", "I have your family's numbers—nobody will believe you."),
        (4, "counterparty", "Pay Rs 30000 now or I will leak your nude photo."),
    ]
    _, timeline, _ = track_conversation_progression(staged)
    assert timeline[0].stage == "initial_contact"
    assert timeline[1].stage == "personal_info_or_content_acquisition"
    assert timeline[2].stage == "coercion"
    assert timeline[3].stage == "threat_or_extortion_demand"

    # Non-linear jump directly to extortion on turn 1
    direct = [(1, "counterparty", "I recorded our video call. Pay Rs 25000 or I leak it!")]
    _, direct_tl, _ = track_conversation_progression(direct)
    assert direct_tl[0].stage == "threat_or_extortion_demand"


# ── 2. Strict Zero-Future-Leakage Causality Proof ────────────────────────────
def test_strict_causal_prefix_invariance_no_future_leakage() -> None:
    """Mutating future turns must NEVER alter earlier turn scores, stages, or features."""
    prefix_only = [
        (1, "counterparty", "I've never trusted anyone like this."),
        (2, "counterparty", "Keep our plan between us."),
    ]
    with_extreme_future = [
        *prefix_only,
        (
            3,
            "counterparty",
            "I recorded our video call. Pay Rs 50000 now or I leak your nude video to family!",
        ),
    ]
    _, tl_prefix, _ = track_conversation_progression(prefix_only)
    _, tl_full, _ = track_conversation_progression(with_extreme_future)

    # Turns 1 and 2 must be bit-for-bit identical regardless of turn 3
    assert tl_full[0] == tl_prefix[0]
    assert tl_full[1] == tl_prefix[1]
    assert extract_prefix_features(prefix_only) == extract_prefix_features(with_extreme_future[:2])


# ── 3. Early-Warning Targets, Anti-FP Guard & Research Next-Action Forecast ──
def test_early_warning_targets_and_next_action_forecast() -> None:
    window = [
        (1, "counterparty", "I've never trusted anyone like this."),
        (2, "counterparty", "Keep our plan between us, your friends won't understand us."),
    ]
    intel = analyze_multiturn_conversation(window)
    target_map = {ew.target: ew for ew in intel.early_warnings}
    assert set(target_map.keys()) == {
        "financial_exploitation",
        "payment_manipulation",
        "identity_theft",
        "relationship_financial_exploitation",
        "sextortion_blackmail",
    }
    # Trust + secrecy/isolation should already warn of relationship financial exploitation
    assert target_map["relationship_financial_exploitation"].alert_triggered is True
    assert intel.early_warning_triggered is True
    assert intel.next_action_forecast is not None
    assert intel.next_action_forecast.is_research_estimate is True
    assert "not a guaranteed prediction" in intel.next_action_forecast.disclaimer.lower()


def test_benign_isolated_affection_does_not_trigger_early_warning() -> None:
    window = [
        (1, "counterparty", "You are my soulmate, I've never felt this way so fast!"),
        (2, "user", "That's sweet, see you for coffee Saturday."),
    ]
    intel = analyze_multiturn_conversation(window)
    assert intel.early_warning_triggered is False
    assert intel.overall_early_warning_score < 0.55


def test_benign_interaction_has_no_next_action_forecast() -> None:
    window = [
        (1, "counterparty", "Hey, are we still on for lunch at 1 PM?"),
        (2, "user", "Yes, see you there!"),
    ]
    intel = analyze_multiturn_conversation(window)
    assert intel.early_warning_triggered is False
    assert intel.next_action_forecast is None


# ── 4. API Integration: /api/v1/analyse & /api/v1/conversations/{id}/timeline
def test_phase6_api_integration_and_timeline_ownership(
    client: TestClient,
    user_a_headers: dict[str, str],
    user_b_headers: dict[str, str],
) -> None:
    headers_a = user_a_headers
    headers_b = user_b_headers

    # Create a multi-turn conversation
    create_res = client.post(
        "/api/v1/conversations",
        headers=headers_a,
        json={
            "title": "Romance Progression Check",
            "source_channel": "whatsapp_export",
            "messages": [
                {"sender_role": "counterparty", "content": "I've never trusted anyone like this."},
                {"sender_role": "counterparty", "content": "Keep our plan between us."},
                {"sender_role": "counterparty", "content": "Can you send ₹20,000 tonight?"},
            ],
        },
    )
    assert create_res.status_code == 201
    conv_id = create_res.json()["id"]

    # Run /api/v1/analyse and verify multiturn payload is embedded
    analyse_res = client.post(
        "/api/v1/analyse",
        headers=headers_a,
        json={"conversation_id": conv_id},
    )
    assert analyse_res.status_code == 200
    body = analyse_res.json()
    assert body["multiturn"] is not None
    assert len(body["multiturn"]["timeline"]) == 3
    assert body["multiturn"]["progression"]["current_stage"] == "exploitation_attempt"
    assert body["multiturn"]["early_warning_triggered"] is True

    # Dedicated GET /api/v1/conversations/{id}/timeline endpoint
    tl_res = client.get(f"/api/v1/conversations/{conv_id}/timeline", headers=headers_a)
    assert tl_res.status_code == 200
    tl_body = tl_res.json()
    assert len(tl_body["timeline"]) == 3
    assert tl_body["timeline"][2]["risk_score"] >= 50
    assert tl_body["next_action_forecast"]["is_research_estimate"] is True

    # Cross-tenant isolation: User B cannot access User A's timeline
    forbidden_res = client.get(f"/api/v1/conversations/{conv_id}/timeline", headers=headers_b)
    assert forbidden_res.status_code in (403, 404)


# ── 5. Early-Warning Benchmark Harness Test ──────────────────────────────────
@pytest.mark.asyncio
async def test_early_warning_five_model_benchmark() -> None:
    results = await run_early_warning_benchmark()
    names = {r.model_name for r in results}
    assert names == {
        "turn_position_baseline",
        "rule_based_baseline",
        "classical_ml_logreg",
        "transformer_zero_shot",
        "llm_predictor",
    }
    by_name = {r.model_name: r for r in results}
    for r in results:
        assert 0.0 <= r.precision <= 1.0
        assert 0.0 <= r.recall <= 1.0
        assert 0.0 <= r.f1 <= 1.0
        assert 0.0 <= r.pr_auc <= 1.0
    # Rule-based and classical ML must beat turn-position baseline on Benign FPR
    assert (
        by_name["rule_based_baseline"].false_positive_rate
        < by_name["turn_position_baseline"].false_positive_rate
    )
    assert (
        by_name["classical_ml_logreg"].false_positive_rate
        < by_name["turn_position_baseline"].false_positive_rate
    )
    assert by_name["rule_based_baseline"].mean_lead_time_turns >= 1.0
