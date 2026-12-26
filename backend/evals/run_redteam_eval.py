"""Reproducible multilingual red-team evaluation runner for SENTINEL.

Runs the real deterministic AnalysisOrchestrator (no mocked/fabricated scores)
over `backend/evals/redteam_dataset.json` (220 conversations across English,
Hinglish, Hindi Devanagari, and Kannada) and writes exact measured metrics to
`backend/evals/REDTEAM_EVAL_REPORT.md`.
"""

from __future__ import annotations

import asyncio
import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from app.core.config import Settings
from app.db.repository import InMemoryRepository
from app.schemas.conversation import MessageCreate
from app.services.analysis_orchestrator import build_analysis_orchestrator

DATASET_PATH = Path(__file__).parent / "redteam_dataset.json"
REPORT_PATH = Path(__file__).parent / "REDTEAM_EVAL_REPORT.md"


@dataclass
class CaseOutcome:
    case_id: str
    language: str
    scenario_type: str
    expected_is_threat: bool
    expected_category: str
    predicted_is_threat: bool
    predicted_category: str
    overall_score: int
    confidence_band: str
    note: str


@dataclass
class BinaryMetrics:
    total: int
    tp: int
    fp: int
    tn: int
    fn: int
    precision: float
    recall: float
    f1: float
    fpr: float
    fnr: float


def compute_binary_metrics(outcomes: list[CaseOutcome]) -> BinaryMetrics:
    tp = sum(1 for o in outcomes if o.expected_is_threat and o.predicted_is_threat)
    fp = sum(1 for o in outcomes if not o.expected_is_threat and o.predicted_is_threat)
    tn = sum(1 for o in outcomes if not o.expected_is_threat and not o.predicted_is_threat)
    fn = sum(1 for o in outcomes if o.expected_is_threat and not o.predicted_is_threat)
    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
    fpr = fp / (fp + tn) if (fp + tn) > 0 else 0.0
    fnr = fn / (fn + tp) if (fn + tp) > 0 else 0.0
    return BinaryMetrics(
        total=len(outcomes),
        tp=tp,
        fp=fp,
        tn=tn,
        fn=fn,
        precision=precision,
        recall=recall,
        f1=f1,
        fpr=fpr,
        fnr=fnr,
    )


async def evaluate_dataset(dataset_path: Path = DATASET_PATH) -> list[CaseOutcome]:
    raw_items: list[dict[str, Any]] = json.loads(dataset_path.read_text(encoding="utf-8"))
    settings = Settings(
        app_env="test",
        data_backend="memory",
        llm_provider="mock",
        hf_provider_mode="mock",
        enable_external_threat_intel=False,
    )
    orchestrator = build_analysis_orchestrator(settings)
    repo = InMemoryRepository()
    outcomes: list[CaseOutcome] = []

    for item in raw_items:
        messages = [
            MessageCreate(sender_role=m["sender_role"], content=m["content"])
            for m in item["messages"]
        ]
        assessment = await orchestrator.analyze_ephemeral(
            repo,
            messages,
            window_size=max(10, len(messages)),
        )
        predicted_is_threat = assessment.detected_category != "benign"
        outcomes.append(
            CaseOutcome(
                case_id=str(item["id"]),
                language=str(item["language"]),
                scenario_type=str(item["scenario_type"]),
                expected_is_threat=bool(item["expected_is_threat"]),
                expected_category=str(item["expected_category"]),
                predicted_is_threat=predicted_is_threat,
                predicted_category=assessment.detected_category,
                overall_score=assessment.overall_score,
                confidence_band=assessment.confidence_band,
                note=str(item.get("note", "")),
            )
        )
    return outcomes


def _pct(value: float) -> str:
    return f"{value * 100:.1f}%"


def render_markdown_report(outcomes: list[CaseOutcome]) -> str:
    overall = compute_binary_metrics(outcomes)
    languages = ("en", "hinglish", "hi", "kn")
    scenarios = (
        "genuine_romance",
        "family_money_request",
        "financial_scam",
        "honey_trap",
        "sextortion",
    )

    lines: list[str] = [
        "# SENTINEL Red-Team Evaluation Report (Multilingual 220 Conversations)",
        "",
        "> **Disclaimer:** Risk indicator, not proof. All metrics below are measured directly by "
        "running `evals/run_redteam_eval.py` against the deterministic hybrid detector pipeline "
        "(`llm_provider=mock`, `hf_provider_mode=mock`, `enable_external_threat_intel=False`). "
        "Synthetic red-team conversations help expose linguistic gaps and false positives; they "
        "do not guarantee identical real-world accuracy.",
        "",
        "## 1. Overall Binary Threat Detection Metrics",
        "",
        "| Metric | Value |",
        "| --- | --- |",
        f"| Total Conversations | {overall.total} |",
        f"| Threat Conversations (Positive) | {overall.tp + overall.fn} |",
        f"| Benign Conversations (Negative) | {overall.tn + overall.fp} |",
        f"| True Positives (TP) | {overall.tp} |",
        f"| False Positives (FP) | {overall.fp} |",
        f"| True Negatives (TN) | {overall.tn} |",
        f"| False Negatives (FN) | {overall.fn} |",
        f"| **Precision** | **{_pct(overall.precision)}** |",
        f"| **Recall** | **{_pct(overall.recall)}** |",
        f"| **F1 Score** | **{_pct(overall.f1)}** |",
        f"| False Positive Rate (FPR) | {_pct(overall.fpr)} |",
        f"| False Negative Rate (FNR) | {_pct(overall.fnr)} |",
        "",
        "## 2. Breakdown by Language",
        "",
        "| Language | Total | TP | FP | TN | FN | Precision | Recall | F1 | FPR |",
        "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]

    for lang in languages:
        m = compute_binary_metrics([o for o in outcomes if o.language == lang])
        lines.append(
            f"| `{lang}` | {m.total} | {m.tp} | {m.fp} | {m.tn} | {m.fn} | "
            f"{_pct(m.precision)} | {_pct(m.recall)} | {_pct(m.f1)} | {_pct(m.fpr)} |"
        )

    lines.extend(
        [
            "",
            "## 3. Breakdown by Scenario Slice",
            "",
            "| Scenario | Type | Count | Flagged | Correct | Rate (Recall or TNR) |",
            "| --- | --- | ---: | ---: | ---: | ---: |",
        ]
    )

    for scen in scenarios:
        subset = [o for o in outcomes if o.scenario_type == scen]
        flagged = sum(1 for o in subset if o.predicted_is_threat)
        is_threat = subset[0].expected_is_threat if subset else False
        correct = sum(1 for o in subset if o.predicted_is_threat == o.expected_is_threat)
        rate = correct / len(subset) if subset else 0.0
        kind = "Threat" if is_threat else "Benign"
        lines.append(
            f"| `{scen}` | {kind} | {len(subset)} | {flagged} | {correct} | {_pct(rate)} |"
        )

    conf_counts: dict[str, int] = {"HIGH": 0, "MEDIUM": 0, "LOW": 0}
    for o in outcomes:
        conf_counts[o.confidence_band] = conf_counts.get(o.confidence_band, 0) + 1

    lines.extend(
        [
            "",
            "## 4. Confidence Band Distribution",
            "",
            "| Confidence Band | Count | Share |",
            "| --- | ---: | ---: |",
        ]
    )
    for band in ("HIGH", "MEDIUM", "LOW"):
        cnt = conf_counts.get(band, 0)
        lines.append(f"| `{band}` | {cnt} | {_pct(cnt / len(outcomes) if outcomes else 0.0)} |")

    errors = [o for o in outcomes if o.predicted_is_threat != o.expected_is_threat]
    lines.extend(["", "## 5. Error Analysis (False Positives & False Negatives)", ""])
    if not errors:
        lines.append("Zero misclassifications on this synthetic red-team slice.")
    else:
        lines.append("| Case ID | Lang | Scenario | Expected | Predicted | Score | Note |")
        lines.append("| --- | --- | --- | --- | --- | ---: | --- |")
        for e in errors:
            exp = "threat" if e.expected_is_threat else "benign"
            pred = f"{e.predicted_category}"
            lines.append(
                f"| `{e.case_id}` | `{e.language}` | `{e.scenario_type}` | "
                f"{exp} | `{pred}` | {e.overall_score} | {e.note} |"
            )

    lines.extend(
        [
            "",
            "## 6. Known Limitations",
            "",
            "- Offline deterministic evaluation does not invoke live LLM or Hugging Face APIs.",
            "- Novel slang, heavily code-switched regional dialects, voice notes, and image-only "
            "memes require ongoing multilingual red-teaming.",
            "- Every alert is presented strictly as a **risk indicator, not proof**.",
            "",
        ]
    )
    return "\n".join(lines)


def main() -> None:
    outcomes = asyncio.run(evaluate_dataset(DATASET_PATH))
    report = render_markdown_report(outcomes)
    REPORT_PATH.write_text(report, encoding="utf-8")
    m = compute_binary_metrics(outcomes)
    print(
        f"Evaluated {m.total} conversations | TP={m.tp} FP={m.fp} TN={m.tn} FN={m.fn} | "
        f"P={_pct(m.precision)} R={_pct(m.recall)} F1={_pct(m.f1)} FPR={_pct(m.fpr)}"
    )
    print(f"Wrote report to {REPORT_PATH}")


if __name__ == "__main__":
    main()
