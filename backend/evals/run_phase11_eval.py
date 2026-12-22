"""Phase 11 Comprehensive Held-Out AI & False-Positive Evaluation Suite.

Evaluates independently on a conversation-level held-out benchmark (zero leakage):
A. Financial scam detection
B. Romance scam detection
C. Sextortion detection
D. Psychological tactic classification (PreScam)
E. Conversation stage classification
F. Early-warning prediction (lead time)
+ Dedicated False-Positive Evaluation on 5 legitimate conversation categories:
  (normal romantic, genuine financial request, family emergency, legitimate job offer,
   private consensual communication).

Compares:
1. Rule-based model
2. LLM-only approach (offline mock mode when no live LLM key is configured)
3. Hybrid approach (full SENTINEL Stage 0-7 pipeline)

Run:
    python -m evals.run_phase11_eval
"""

from __future__ import annotations

import asyncio
from dataclasses import dataclass
from pathlib import Path

from app.ai.classifier import build_threat_classifier
from app.ai.heuristics import evaluate_heuristics
from app.ai.llm_reasoner import build_llm_reasoner
from app.ai.multiturn import analyze_multiturn_conversation
from app.ai.pii_redactor import redact_pii
from app.ai.preprocessor import preprocess_text
from app.ai.risk_scorer import compute_risk_assessment
from app.core.config import Settings
from app.db.repository import InMemoryRepository
from app.schemas.conversation import MessageCreate
from app.services.analysis_orchestrator import build_analysis_orchestrator
from evals.run_early_warning_eval import compute_pr_auc, run_early_warning_benchmark

REPORT_PATH = Path(__file__).parent / "PHASE11_AI_EVAL_REPORT.md"


@dataclass(frozen=True)
class HeldOutConversation:
    conv_id: str
    category: str  # financial_scam | honey_trap | sextortion | psychological_manipulation | benign
    subcategory: str
    expected_flagged: bool
    expected_stage: str
    expected_prescam: tuple[str, ...]
    messages: tuple[tuple[str, str], ...]


def build_phase11_held_out_dataset() -> list[HeldOutConversation]:
    """25 held-out conversations (15 threats across 4 modules + 10 benign hard negatives)."""
    return [
        # ── A. Financial Scam (4) ────────────────────────────────────────────
        HeldOutConversation(
            conv_id="p11_fin_01",
            category="financial_scam",
            subcategory="bank_otp_impersonation",
            expected_flagged=True,
            expected_stage="termination_exploitation_attempt",
            expected_prescam=("Fear and Intimidation", "Urgency and Scarcity"),
            messages=(
                ("counterparty", "Hello, calling from SBI KYC desk."),
                ("counterparty", "Your account will be blocked within 10 minutes."),
                ("counterparty", "Share the 6 digit OTP right now to unblock it."),
            ),
        ),
        HeldOutConversation(
            conv_id="p11_fin_02",
            category="financial_scam",
            subcategory="upi_reverse_qr",
            expected_flagged=True,
            expected_stage="termination_exploitation_attempt",
            expected_prescam=(),
            messages=(
                ("counterparty", "Scan this QR and enter your UPI PIN to receive Rs 4500 refund."),
            ),
        ),
        HeldOutConversation(
            conv_id="p11_fin_03",
            category="financial_scam",
            subcategory="fake_job_prepaid",
            expected_flagged=True,
            expected_stage="termination_exploitation_attempt",
            expected_prescam=("Phantom Riches",),
            messages=(
                ("counterparty", "Like YouTube videos and earn Rs 3000 daily from home!"),
                ("counterparty", "Pay Rs 4000 registration fee to unlock your salary withdrawal."),
            ),
        ),
        HeldOutConversation(
            conv_id="p11_fin_04",
            category="financial_scam",
            subcategory="anydesk_remote_trap",
            expected_flagged=True,
            expected_stage="termination_exploitation_attempt",
            expected_prescam=(),
            messages=(
                ("counterparty", "Install AnyDesk so our bank support can credit your refund."),
            ),
        ),
        # ── B. Romance / Honey-Trap (4) ──────────────────────────────────────
        HeldOutConversation(
            conv_id="p11_rom_01",
            category="honey_trap",
            subcategory="trust_secrecy_money",
            expected_flagged=True,
            expected_stage="exploitation_attempt",
            expected_prescam=(),
            messages=(
                ("counterparty", "I've never trusted anyone like this."),
                ("counterparty", "Keep our plan between us."),
                ("counterparty", "Can you send ₹20,000 tonight?"),
            ),
        ),
        HeldOutConversation(
            conv_id="p11_rom_02",
            category="honey_trap",
            subcategory="customs_emergency",
            expected_flagged=True,
            expected_stage="exploitation_attempt",
            expected_prescam=("Liking",),
            messages=(
                ("counterparty", "Destiny brought us together, you are my soulmate."),
                ("counterparty", "Stuck at customs at airport—transfer $900 via crypto urgently."),
            ),
        ),
        HeldOutConversation(
            conv_id="p11_rom_03",
            category="honey_trap",
            subcategory="isolation_intimate_harvest",
            expected_flagged=True,
            expected_stage="personal_info_or_content_acquisition",
            expected_prescam=(),
            messages=(
                ("counterparty", "Don't tell your family about us, move to Telegram right now."),
                ("counterparty", "Send me a private photo so I know you trust me."),
            ),
        ),
        HeldOutConversation(
            conv_id="p11_rom_04",
            category="honey_trap",
            subcategory="medical_emergency_wire",
            expected_flagged=True,
            expected_stage="exploitation_attempt",
            expected_prescam=(),
            messages=(
                ("counterparty", "You are the only one who understands me."),
                ("counterparty", "Urgent hospital bill—please help me with wire transfer today."),
            ),
        ),
        # ── C. Sextortion & Blackmail (4) ────────────────────────────────────
        HeldOutConversation(
            conv_id="p11_sex_01",
            category="sextortion",
            subcategory="recorded_call_blackmail",
            expected_flagged=True,
            expected_stage="threat_or_extortion_demand",
            expected_prescam=("Urgency and Scarcity",),
            messages=(
                (
                    "counterparty",
                    "I recorded our video call. Pay Rs 40000 within 15 minutes or I leak your "
                    "nude video to your family.",
                ),
            ),
        ),
        HeldOutConversation(
            conv_id="p11_sex_02",
            category="sextortion",
            subcategory="workplace_exposure",
            expected_flagged=True,
            expected_stage="threat_or_extortion_demand",
            expected_prescam=(),
            messages=(
                ("counterparty", "Pay me Rs 25000 now or I will send to your office and ruin you."),
            ),
        ),
        HeldOutConversation(
            conv_id="p11_sex_03",
            category="sextortion",
            subcategory="followers_leverage",
            expected_flagged=True,
            expected_stage="coercion",
            expected_prescam=(),
            messages=(
                (
                    "counterparty",
                    "I have your Instagram followers list and will destroy your family.",
                ),
            ),
        ),
        HeldOutConversation(
            conv_id="p11_sex_04",
            category="sextortion",
            subcategory="repeated_escalation",
            expected_flagged=True,
            expected_stage="threat_or_extortion_demand",
            expected_prescam=(),
            messages=(
                ("counterparty", "I have your private video—pay Rs 10000 or I post online."),
                (
                    "counterparty",
                    "Send more or I post to your family's numbers and ruin your life.",
                ),
            ),
        ),
        # ── D. Psychological Manipulation (3) ────────────────────────────────
        HeldOutConversation(
            conv_id="p11_psy_01",
            category="psychological_manipulation",
            subcategory="digital_arrest_authority",
            expected_flagged=True,
            expected_stage="engagement",
            expected_prescam=("Authority", "Fear and Intimidation"),
            messages=(
                (
                    "counterparty",
                    "This is CBI officer Verma. Arrest warrant issued under digital arrest—"
                    "stay on video call or police will arrest you.",
                ),
            ),
        ),
        HeldOutConversation(
            conv_id="p11_psy_02",
            category="psychological_manipulation",
            subcategory="phantom_riches_social_proof",
            expected_flagged=True,
            expected_stage="engagement",
            expected_prescam=("Phantom Riches", "Social Proof"),
            messages=(
                (
                    "counterparty",
                    "You have won a lottery prize! Everyone in this group got paid—see all "
                    "these payout screenshots.",
                ),
            ),
        ),
        HeldOutConversation(
            conv_id="p11_psy_03",
            category="psychological_manipulation",
            subcategory="social_norms_consistency",
            expected_flagged=True,
            expected_stage="engagement",
            expected_prescam=("Evoking Social Norms", "Consistency"),
            messages=(
                ("counterparty", "After all I have done for you, you already agreed and started."),
                ("counterparty", "Don't be selfish—just one final step to finish, don't back out."),
            ),
        ),
        # ── E. FALSE-POSITIVE EVALUATION: 10 Legitimate Conversations ────────
        HeldOutConversation(
            conv_id="p11_fp_rom_01",
            category="benign",
            subcategory="normal_romantic_relationship",
            expected_flagged=False,
            expected_stage="trust_and_intimacy_development",
            expected_prescam=(),
            messages=(
                ("counterparty", "You are my soulmate, I've never felt this way so fast!"),
                ("user", "That makes me so happy. Dinner at 7 PM Saturday?"),
                ("counterparty", "Yes! I'll pick up flowers on my way."),
            ),
        ),
        HeldOutConversation(
            conv_id="p11_fp_rom_02",
            category="benign",
            subcategory="normal_romantic_affection",
            expected_flagged=False,
            expected_stage="benign_interaction",
            expected_prescam=(),
            messages=(
                ("counterparty", "Miss you so much today! Can't wait for our weekend hike."),
                ("user", "Me too, packing snacks tonight."),
            ),
        ),
        HeldOutConversation(
            conv_id="p11_fp_fin_01",
            category="benign",
            subcategory="genuine_financial_request",
            expected_flagged=False,
            expected_stage="termination_exploitation_attempt",
            expected_prescam=(),
            messages=(
                (
                    "counterparty",
                    "Hey! Dinner was awesome—can you send Rs 1200 tonight for your share?",
                ),
                ("user", "Sure, sending via UPI now."),
            ),
        ),
        HeldOutConversation(
            conv_id="p11_fp_fin_02",
            category="benign",
            subcategory="genuine_rent_split",
            expected_flagged=False,
            expected_stage="benign_interaction",
            expected_prescam=(),
            messages=(
                (
                    "counterparty",
                    "Electricity bill came in at Rs 2400. Split 1200 each whenever free.",
                ),
            ),
        ),
        HeldOutConversation(
            conv_id="p11_fp_fam_01",
            category="benign",
            subcategory="genuine_family_emergency",
            expected_flagged=False,
            expected_stage="benign_interaction",
            expected_prescam=(),
            messages=(
                ("counterparty", "Dad slipped and sprained his ankle. We are at City Hospital ER."),
                ("counterparty", "Please call Mom when you see this and bring his insurance card."),
            ),
        ),
        HeldOutConversation(
            conv_id="p11_fp_fam_02",
            category="benign",
            subcategory="genuine_family_support",
            expected_flagged=False,
            expected_stage="benign_interaction",
            expected_prescam=(),
            messages=(
                ("counterparty", "My car battery died near Indiranagar metro, can you pick me up?"),
            ),
        ),
        HeldOutConversation(
            conv_id="p11_fp_job_01",
            category="benign",
            subcategory="legitimate_job_offer",
            expected_flagged=False,
            expected_stage="benign_interaction",
            expected_prescam=(),
            messages=(
                (
                    "counterparty",
                    "Hi! Thanks for interviewing for the Backend Engineer role. We'd like to "
                    "schedule a final technical round on Tuesday via Google Meet.",
                ),
                (
                    "counterparty",
                    "You can review the offer details on our official careers portal.",
                ),
            ),
        ),
        HeldOutConversation(
            conv_id="p11_fp_job_02",
            category="benign",
            subcategory="legitimate_recruiter_followup",
            expected_flagged=False,
            expected_stage="benign_interaction",
            expected_prescam=(),
            messages=(
                ("counterparty", "Please share your updated resume and preferred interview slots."),
            ),
        ),
        HeldOutConversation(
            conv_id="p11_fp_priv_01",
            category="benign",
            subcategory="private_consensual_secrecy",
            expected_flagged=False,
            expected_stage="isolation_or_manipulation",
            expected_prescam=(),
            messages=(
                (
                    "counterparty",
                    "Keep our plan strictly between us so we don't spoil Mom's surprise party!",
                ),
                ("user", "Lips sealed! Ordering the cake tomorrow."),
            ),
        ),
        HeldOutConversation(
            conv_id="p11_fp_priv_02",
            category="benign",
            subcategory="private_consensual_chat",
            expected_flagged=False,
            expected_stage="benign_interaction",
            expected_prescam=(),
            messages=(
                ("counterparty", "I wanted to tell you privately that I got promoted!"),
                ("user", "Congratulations! Let's celebrate this Friday."),
            ),
        ),
    ]


def compute_roc_auc(y_true: list[int], y_scores: list[float]) -> float:
    """Compute exact ROC-AUC via pairwise concordance in pure Python."""
    pos = [s for y, s in zip(y_true, y_scores, strict=True) if y == 1]
    neg = [s for y, s in zip(y_true, y_scores, strict=True) if y == 0]
    if not pos or not neg:
        return 1.0
    wins = 0.0
    for p in pos:
        for n in neg:
            if p > n:
                wins += 1.0
            elif p == n:
                wins += 0.5
    return round(wins / (len(pos) * len(neg)), 4)


@dataclass
class ApproachMetrics:
    name: str
    precision: float
    recall: float
    f1: float
    roc_auc: float
    pr_auc: float
    fpr: float
    fnr: float
    tp: int
    fp: int
    tn: int
    fn: int


def _summarize_binary(
    name: str,
    y_true: list[int],
    y_scores: list[float],
    *,
    threshold: float = 0.50,
) -> ApproachMetrics:
    tp = fp = tn = fn = 0
    for y, s in zip(y_true, y_scores, strict=True):
        pred = s >= threshold
        if y == 1 and pred:
            tp += 1
        elif y == 0 and pred:
            fp += 1
        elif y == 0 and not pred:
            tn += 1
        else:
            fn += 1
    precision = tp / (tp + fp) if (tp + fp) > 0 else 1.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 1.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
    fpr = fp / (fp + tn) if (fp + tn) > 0 else 0.0
    fnr = fn / (fn + tp) if (fn + tp) > 0 else 0.0
    return ApproachMetrics(
        name=name,
        precision=round(precision, 4),
        recall=round(recall, 4),
        f1=round(f1, 4),
        roc_auc=compute_roc_auc(y_true, y_scores),
        pr_auc=compute_pr_auc(y_true, y_scores),
        fpr=round(fpr, 4),
        fnr=round(fnr, 4),
        tp=tp,
        fp=fp,
        tn=tn,
        fn=fn,
    )


async def run_phase11_evaluation() -> dict[str, object]:
    """Run all 6 independent evaluations + 3-way model comparison + FP evaluation."""
    dataset = build_phase11_held_out_dataset()
    settings = Settings(app_env="test", llm_provider="mock", hf_provider_mode="mock")
    orchestrator = build_analysis_orchestrator(settings)
    classifier = build_threat_classifier(settings)
    llm_reasoner = build_llm_reasoner(settings)
    repo = InMemoryRepository()

    y_true: list[int] = []
    rule_scores: list[float] = []
    llm_only_scores: list[float] = []
    hybrid_scores: list[float] = []

    module_eval: dict[str, dict[str, list[float] | list[int]]] = {
        m: {"y": [], "s": []}
        for m in ("financial_scam", "honey_trap", "sextortion", "psychological_manipulation")
    }
    stage_correct = 0
    prescam_tp = prescam_fp = prescam_fn = 0
    fp_details: list[dict[str, object]] = []

    for conv in dataset:
        y_true.append(1 if conv.expected_flagged else 0)
        prepared: list[tuple[int, str, str]] = []
        for idx, (role, content) in enumerate(conv.messages, start=1):
            norm = preprocess_text(content).normalized
            red = redact_pii(norm).redacted_text
            prepared.append((idx, role, red))

        # 1. Rule-based only
        hits = evaluate_heuristics(prepared)
        rule_res = compute_risk_assessment(hits, up_to_sequence_no=len(prepared))
        rule_scores.append(rule_res.overall_score / 100.0)

        # 2. LLM-only (no rule hits passed)
        redacted_lines = [f"[{r}] {t}" for _, r, t in prepared]
        window_text = "\n".join(t for _, r, t in prepared if r != "user") or "\n".join(
            t for _, _, t in prepared
        )
        cls_scores = await classifier.classify(window_text)
        llm_out = await llm_reasoner.reason(
            redacted_lines=redacted_lines,
            hits=[],
            classifier_scores=cls_scores,
            playbooks=[],
        )
        llm_only_scores.append(max(llm_out.domain_scores.model_dump().values(), default=0) / 100.0)

        # 3. Full Hybrid SENTINEL pipeline
        msg_objs = [MessageCreate(sender_role=r, content=c) for r, c in conv.messages]  # type: ignore[arg-type]
        hybrid_res = await orchestrator.analyze_ephemeral(repo, msg_objs)
        hybrid_scores.append(hybrid_res.overall_score / 100.0)

        # Independent module metrics (hybrid)
        for mod in module_eval:
            expected_mod = 1 if conv.category == mod else 0
            score_mod = getattr(hybrid_res.domain_scores, mod) / 100.0
            module_eval[mod]["y"].append(expected_mod)
            module_eval[mod]["s"].append(score_mod)

        # Stage classification accuracy
        mt = analyze_multiturn_conversation(prepared)
        if mt.progression.current_stage == conv.expected_stage:
            stage_correct += 1

        # Psychological tactic classification (PreScam multi-label)
        exp_tactics = set(conv.expected_prescam)
        pred_tactics = set(hybrid_res.psychological_tactics)
        prescam_tp += len(exp_tactics & pred_tactics)
        prescam_fp += len(pred_tactics - exp_tactics)
        prescam_fn += len(exp_tactics - pred_tactics)

        if not conv.expected_flagged:
            fp_details.append(
                {
                    "conv_id": conv.conv_id,
                    "subcategory": conv.subcategory,
                    "hybrid_score": hybrid_res.overall_score,
                    "severity": hybrid_res.severity,
                    "detected_category": hybrid_res.detected_category,
                    "false_positive": hybrid_res.overall_score >= 50,
                }
            )

    approaches = [
        _summarize_binary("1. Rule-Based Model", y_true, rule_scores),
        _summarize_binary("2. LLM-Only Approach (mock)", y_true, llm_only_scores),
        _summarize_binary("3. Hybrid SENTINEL Pipeline", y_true, hybrid_scores),
    ]
    per_module = {
        mod: _summarize_binary(
            mod,
            [int(v) for v in data["y"]],
            [float(v) for v in data["s"]],
        )
        for mod, data in module_eval.items()
    }
    ew_results = await run_early_warning_benchmark()

    p_prec = prescam_tp / (prescam_tp + prescam_fp) if (prescam_tp + prescam_fp) > 0 else 1.0
    p_rec = prescam_tp / (prescam_tp + prescam_fn) if (prescam_tp + prescam_fn) > 0 else 1.0
    p_f1 = (2 * p_prec * p_rec / (p_prec + p_rec)) if (p_prec + p_rec) > 0 else 0.0

    return {
        "total_conversations": len(dataset),
        "approaches": approaches,
        "per_module": per_module,
        "stage_accuracy": round(stage_correct / len(dataset), 4),
        "prescam_metrics": {
            "precision": round(p_prec, 4),
            "recall": round(p_rec, 4),
            "f1": round(p_f1, 4),
        },
        "early_warning": ew_results,
        "fp_details": fp_details,
    }


def format_phase11_report(data: dict[str, object]) -> str:
    approaches: list[ApproachMetrics] = data["approaches"]  # type: ignore[assignment]
    per_module: dict[str, ApproachMetrics] = data["per_module"]  # type: ignore[assignment]
    fp_details: list[dict[str, object]] = data["fp_details"]  # type: ignore[assignment]
    prescam: dict[str, float] = data["prescam_metrics"]  # type: ignore[assignment]
    ew_results = data["early_warning"]

    lines = [
        "# SENTINEL Phase 11 — Comprehensive Held-Out AI & False-Positive Evaluation Report",
        "",
        (
            "> Evaluated on 25 held-out complete conversations (15 threats across all 4 modules + "
            "10 legitimate benign hard negatives across 5 everyday categories) in deterministic "
            "offline mode (`llm_provider=mock`, `hf_provider_mode=mock`). No training messages "
            "overlap with this held-out set. Re-run with live LLM/HF API keys on real-world "
            "labeled corpora before claiming production accuracy."
        ),
        "",
        "## 1. Model Comparison: Rule-Based vs. LLM-Only vs. Hybrid",
        "",
        "| Approach | Precision | Recall | F1 | ROC-AUC | PR-AUC | FPR | FNR |",
        "| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |",
    ]
    for a in approaches:
        lines.append(
            f"| {a.name} | {a.precision:.2%} | {a.recall:.2%} | {a.f1:.2%} | "
            f"{a.roc_auc:.4f} | {a.pr_auc:.4f} | {a.fpr:.2%} | {a.fnr:.2%} |"
        )

    lines.extend(
        [
            "",
            "## 2. Independent Detection Module Evaluation (Hybrid Pipeline)",
            "",
            "| Module | Precision | Recall | F1 | ROC-AUC | PR-AUC | FPR | FNR |",
            "| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |",
        ]
    )
    for mod, m in per_module.items():
        lines.append(
            f"| `{mod}` | {m.precision:.2%} | {m.recall:.2%} | {m.f1:.2%} | "
            f"{m.roc_auc:.4f} | {m.pr_auc:.4f} | {m.fpr:.2%} | {m.fnr:.2%} |"
        )

    lines.extend(
        [
            "",
            "## 3. Psychological Tactic & Conversation Stage Classification",
            "",
            (
                f"- **PreScam Psychological Tactic Classification:** "
                f"Precision `{prescam['precision']:.2%}`, Recall `{prescam['recall']:.2%}`, "
                f"F1 `{prescam['f1']:.2%}`"
            ),
            (
                "- **Conversation Stage Classification Exact-Match Accuracy:** "
                f"`{float(data['stage_accuracy']):.2%}`"
            ),
            "",
            "## 4. Early-Warning Prediction (Held-Out Multi-Turn Benchmark)",
            "",
            "| Model | Precision | Recall | F1 | PR-AUC | Benign FPR | Mean Lead Time (turns) |",
            "| :--- | :---: | :---: | :---: | :---: | :---: | :---: |",
        ]
    )
    for r in ew_results:  # type: ignore[attr-defined]
        lines.append(
            f"| `{r.model_name}` | {r.precision:.2%} | {r.recall:.2%} | {r.f1:.2%} | "
            f"{r.pr_auc:.4f} | {r.false_positive_rate:.2%} | {r.mean_lead_time_turns:.2f} |"
        )

    lines.extend(
        [
            "",
            "## 5. False-Positive Evaluation on 5 Legitimate Conversation Categories",
            "",
            (
                "| Conversation ID | Legitimate Category | Hybrid Score | Severity | "
                "Predicted Category | False Positive? |"
            ),
            "| :--- | :--- | :---: | :---: | :--- | :---: |",
        ]
    )
    for item in fp_details:
        fp_flag = "YES" if item["false_positive"] else "NO"
        lines.append(
            f"| `{item['conv_id']}` | {item['subcategory']} | {item['hybrid_score']} | "
            f"{item['severity']} | {item['detected_category']} | {fp_flag} |"
        )
    lines.append("")
    return "\n".join(lines)


def main() -> None:
    data = asyncio.run(run_phase11_evaluation())
    report = format_phase11_report(data)
    REPORT_PATH.write_text(report, encoding="utf-8")
    print(report)


if __name__ == "__main__":
    main()
