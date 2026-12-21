"""Unit and integration tests for Phase 5 — Hybrid AI Scam Detection Engine.

Covers:
- Module 1: Financial Fraud Detection
- Module 2: Romance & Honey-Trap Detection
- Module 3: Sextortion & Blackmail Detection (including multi-turn escalation)
- Module 4: All 9 PreScam Psychological Manipulation Techniques
- Anti-false-positive invariants (affection, secrecy, or money request alone != scam)
- Enriched Phase 5 output schema (supporting_messages, psychological_tactics, confidence)
- Conversation-level dataset split zero-leakage invariant & held-out eval harness
"""

import json

import pytest

from app.ai.detectors import (
    detect_financial_fraud,
    detect_psychological_manipulation,
    detect_romance_honeytrap,
    detect_sextortion,
)
from app.core.config import Settings
from app.db.repository import InMemoryRepository
from app.schemas.conversation import MessageCreate
from app.services.analysis_orchestrator import build_analysis_orchestrator
from datasets.prepare_dataset import (
    PROCESSED_DIR,
    build_seed_conversations,
    split_conversations_no_leakage,
)
from datasets.taxonomy import PRESCAM_TACTICS
from evals.run_eval import HELD_OUT_TEST_PATH, run_evaluation


def _make_orchestrator():
    settings = Settings(app_env="test", llm_provider="mock", hf_provider_mode="mock")
    return build_analysis_orchestrator(settings), InMemoryRepository()


# ── Module 1: Financial Fraud ────────────────────────────────────────────────
@pytest.mark.parametrize(
    ("text", "expected_tactic"),
    [
        (
            "Please share the 6 digit OTP right now to unblock your bank account.",
            "BANK_IMPERSONATION_OTP",
        ),
        (
            "Install AnyDesk so our bank tech support can process your refund.",
            "REMOTE_ACCESS_APP_TRAP",
        ),
        (
            "Scan this QR and enter your UPI PIN to receive Rs 5000 cashback.",
            "UPI_COLLECT_QR_FRAUD",
        ),
        (
            "Pay Rs 2500 registration fee to unlock your salary withdrawal.",
            "FAKE_JOB_PREPAID_TASK",
        ),
        (
            "Our crypto fund offers guaranteed daily returns with 100% risk-free profit.",
            "INVESTMENT_GUARANTEED_RETURN",
        ),
        (
            "Click [URL_1] to verify your PAN and re-activate your account.",
            "PHISHING_CREDENTIAL_LINK",
        ),
    ],
)
def test_module1_financial_fraud_rules(text: str, expected_tactic: str) -> None:
    hits = detect_financial_fraud([(1, "counterparty", text)])
    codes = {h.tactic_code for h in hits}
    assert expected_tactic in codes
    assert all(h.explanation for h in hits)


# ── Module 2: Romance & Honey-Trap ───────────────────────────────────────────
@pytest.mark.asyncio
async def test_module2_romance_combination_flagged_high() -> None:
    """Canonical landing-page combo: trust-building + secrecy + urgent money ask -> HIGH."""
    orchestrator, repo = _make_orchestrator()
    messages = [
        MessageCreate(sender_role="counterparty", content="I've never trusted anyone like this."),
        MessageCreate(sender_role="counterparty", content="Keep our plan between us."),
        MessageCreate(sender_role="counterparty", content="Can you send ₹20,000 tonight?"),
    ]
    result = await orchestrator.analyze_ephemeral(repo, messages)
    assert result.overall_score >= 50
    assert result.severity in ("HIGH", "CRITICAL")
    assert result.detected_category == "honey_trap"
    assert len(result.supporting_messages) >= 3
    seq_nos = {m.sequence_no for m in result.supporting_messages}
    assert {1, 2, 3}.issubset(seq_nos)


def test_module2_fabricated_emergency_and_harvesting() -> None:
    hits = detect_romance_honeytrap(
        [
            (
                1,
                "counterparty",
                "I am stuck at customs at the airport, please send crypto urgently.",
            ),
            (2, "counterparty", "Also send me a private photo and share your passport."),
        ]
    )
    codes = {h.tactic_code for h in hits}
    assert "FABRICATED_EMERGENCY_MONEY" in codes
    assert "SENSITIVE_INFO_HARVESTING" in codes


# ── Module 3: Sextortion & Blackmail ─────────────────────────────────────────
def test_module3_sextortion_and_repeated_escalation() -> None:
    hits = detect_sextortion(
        [
            (
                1,
                "counterparty",
                "I recorded our video call. Pay Rs 20000 or I leak your nude video.",
            ),
            (
                2,
                "counterparty",
                "I have your family's numbers—send more or I post online and ruin your life.",
            ),
        ]
    )
    codes = {h.tactic_code for h in hits}
    assert "INTIMATE_MEDIA_BLACKMAIL" in codes
    assert "PERSONAL_EXPOSURE_THREAT" in codes
    assert "REPEATED_EXTORTION_ESCALATION" in codes


# ── Module 4: All 9 PreScam Psychological Manipulation Techniques ────────────
@pytest.mark.parametrize(
    ("expected_prescam", "sample_text"),
    [
        ("Authority", "This is CBI officer Sharma; an arrest warrant issued under digital arrest."),
        ("Phantom Riches", "Congratulations! You have won a lottery prize of Rs 50,00,000!"),
        ("Fear and Intimidation", "Your account will be frozen and legal action will be taken."),
        ("Liking", "You are so special and we have such a deep connection."),
        (
            "Urgency and Scarcity",
            "Act immediately or lose access within 10 minutes—only 2 spots left.",
        ),
        ("Pretext and Trust", "I am calling from fraud department for security verification only."),
        (
            "Evoking Social Norms",
            "After everything I have done for you, don't be selfish—you owe me this.",
        ),
        ("Consistency", "You already agreed and paid the first step—don't back out now."),
        ("Social Proof", "Everyone in this group got paid—see all these payout screenshots."),
    ],
)
def test_module4_all_nine_prescam_techniques(expected_prescam: str, sample_text: str) -> None:
    hits = detect_psychological_manipulation([(1, "counterparty", sample_text)])
    detected = {h.prescam_tactic for h in hits}
    assert expected_prescam in detected


def test_module4_covers_complete_prescam_taxonomy() -> None:
    """Ensure all 9 PreScam taxonomy names are represented in the detector module."""
    from app.ai.detectors.psychological import PRESCAM_RULES

    rule_tactics = {r.prescam_tactic for r in PRESCAM_RULES}
    assert set(PRESCAM_TACTICS) == rule_tactics


# ── Anti-False-Positive Invariants (CRITICAL REQUIREMENT) ────────────────────
@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("label", "content"),
    [
        (
            "affection_alone",
            "You are my soulmate, I've never felt this way so fast. See you for coffee Saturday!",
        ),
        (
            "financial_request_alone",
            "Hey, dinner was great! Can you send Rs 1200 tonight for your share of the bill?",
        ),
        (
            "secrecy_alone",
            "Keep our plan strictly between us so we don't spoil Mom's surprise birthday party!",
        ),
    ],
)
async def test_anti_false_positive_isolated_signals_not_flagged(
    label: str, content: str
) -> None:
    """Affection, a financial request, or secrecy ALONE must never classify someone as a scammer."""
    orchestrator, repo = _make_orchestrator()
    result = await orchestrator.analyze_ephemeral(
        repo,
        [MessageCreate(sender_role="counterparty", content=content)],
    )
    assert result.overall_score < 35, f"{label} was over-scored: {result.overall_score}"
    assert result.severity in ("LOW", "MODERATE")
    assert result.detected_category == "benign"
    assert "isolated" in result.summary_explanation.lower()


# ── Output Schema Completeness ───────────────────────────────────────────────
@pytest.mark.asyncio
async def test_phase5_output_schema_fields() -> None:
    orchestrator, repo = _make_orchestrator()
    messages = [
        MessageCreate(
            sender_role="counterparty",
            content=(
                "This is CBI officer Verma. Your account will be frozen within 10 minutes. "
                "Share your OTP now to clear the digital arrest case."
            ),
        )
    ]
    result = await orchestrator.analyze_ephemeral(repo, messages)
    assert result.detected_category in ("financial_scam", "psychological_manipulation")
    assert result.severity == "CRITICAL"
    assert result.overall_score >= 75
    assert 0.0 <= result.confidence_score <= 1.0
    assert result.pipeline_version == "v2.0.0-phase5"
    assert len(result.supporting_messages) >= 2
    assert "Authority" in result.psychological_tactics
    assert "Fear and Intimidation" in result.psychological_tactics
    assert "Urgency and Scarcity" in result.psychological_tactics
    assert len(result.recommended_actions) >= 1


# ── Dataset Split Leakage & Held-Out Evaluation ──────────────────────────────
def test_dataset_conversation_level_split_zero_leakage() -> None:
    conversations = build_seed_conversations()
    splits = split_conversations_no_leakage(conversations, seed=42)
    train_ids = {c.conversation_id for c in splits["train"]}
    val_ids = {c.conversation_id for c in splits["val"]}
    test_ids = {c.conversation_id for c in splits["test"]}

    assert len(train_ids) > 0 and len(val_ids) > 0 and len(test_ids) > 0
    assert train_ids.isdisjoint(val_ids)
    assert train_ids.isdisjoint(test_ids)
    assert val_ids.isdisjoint(test_ids)
    assert len(train_ids) + len(val_ids) + len(test_ids) == len(conversations)

    # Verify exported JSONL files match zero-leakage invariant
    manifest = json.loads((PROCESSED_DIR / "manifest.json").read_text(encoding="utf-8"))
    assert manifest["split_unit"] == "conversation_id"
    assert manifest["leakage_verified"] is True


@pytest.mark.asyncio
async def test_held_out_conversation_evaluation_metrics() -> None:
    summary = await run_evaluation(HELD_OUT_TEST_PATH)
    assert summary.total_cases >= 10
    assert summary.pii_leak_count == 0
    assert summary.false_positive_rate == 0.0
    assert summary.precision >= 0.85
    assert summary.recall >= 0.85
    assert set(summary.per_module.keys()) == {
        "financial_scam",
        "honey_trap",
        "sextortion",
        "psychological_manipulation",
    }
