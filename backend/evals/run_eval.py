"""Offline AI Evaluation Harness for SENTINEL.

Evaluates the real AnalysisOrchestrator over labeled threat & benign hard-negative
scenarios (either `evals/dataset.json` or the held-out `datasets/processed/test.jsonl`
conversation split) and outputs empirical metrics (overall and per-module Precision,
Recall, F1, Benign FPR, PII leakage, and latency percentiles) without inventing claims.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import statistics
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from app.core.config import Settings
from app.db.repository import InMemoryRepository
from app.schemas.conversation import MessageCreate
from app.services.analysis_orchestrator import build_analysis_orchestrator

DATASET_PATH = Path(__file__).parent / "dataset.json"
HELD_OUT_TEST_PATH = Path(__file__).parent.parent / "datasets" / "processed" / "test.jsonl"
REPORT_PATH = Path(__file__).parent / "EVAL_REPORT.md"

EVAL_MODULES: tuple[str, ...] = (
    "financial_scam",
    "honey_trap",
    "sextortion",
    "psychological_manipulation",
)


@dataclass
class EvalCaseResult:
    case_id: str
    category: str
    expected_flagged: bool
    predicted_flagged: bool
    predicted_category: str
    overall_score: int
    severity: str
    expected_domain: str | None
    domain_score_for_expected: int | None
    domain_scores: dict[str, int]
    pii_leaked: bool
    latency_ms: float


@dataclass
class PerModuleMetrics:
    module: str
    support: int
    true_positives: int
    false_positives: int
    false_negatives: int
    precision: float
    recall: float
    f1: float


@dataclass
class EvalSummary:
    dataset_label: str
    total_cases: int
    true_positives: int
    false_positives: int
    true_negatives: int
    false_negatives: int
    precision: float
    recall: float
    f1: float
    false_positive_rate: float
    pii_leak_count: int
    p50_latency_ms: float
    p95_latency_ms: float
    cases: list[EvalCaseResult]
    per_module: dict[str, PerModuleMetrics] = field(default_factory=dict)


def _load_cases(dataset_path: Path) -> list[dict[str, Any]]:
    raw = dataset_path.read_text(encoding="utf-8").strip()
    if dataset_path.suffix == ".jsonl":
        return [json.loads(line) for line in raw.splitlines() if line.strip()]
    parsed: list[dict[str, Any]] = json.loads(raw)
    return parsed


def _compute_per_module_metrics(
    results: list[EvalCaseResult],
    *,
    flag_threshold: int,
) -> dict[str, PerModuleMetrics]:
    metrics: dict[str, PerModuleMetrics] = {}
    for module in EVAL_MODULES:
        tp = fp = fn = support = 0
        for r in results:
            expected_pos = r.category == module or r.expected_domain == module
            if expected_pos:
                support += 1
            pred_pos = r.predicted_flagged and (
                r.predicted_category == module
                or r.domain_scores.get(module, 0) >= flag_threshold
            )
            if expected_pos and pred_pos:
                tp += 1
            elif not expected_pos and pred_pos:
                fp += 1
            elif expected_pos and not pred_pos:
                fn += 1

        precision = tp / (tp + fp) if (tp + fp) > 0 else 1.0
        recall = tp / (tp + fn) if (tp + fn) > 0 else 1.0
        f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
        metrics[module] = PerModuleMetrics(
            module=module,
            support=support,
            true_positives=tp,
            false_positives=fp,
            false_negatives=fn,
            precision=round(precision, 4),
            recall=round(recall, 4),
            f1=round(f1, 4),
        )
    return metrics


async def run_evaluation(
    dataset_path: Path = DATASET_PATH,
    *,
    flag_threshold: int = 50,
) -> EvalSummary:
    """Execute the SENTINEL pipeline across every scenario in dataset_path."""
    raw_cases = _load_cases(dataset_path)
    settings = Settings(app_env="test", llm_provider="mock", hf_provider_mode="mock")
    orchestrator = build_analysis_orchestrator(settings)
    repo = InMemoryRepository()

    results: list[EvalCaseResult] = []
    for item in raw_cases:
        msgs = [MessageCreate(**m) for m in item["messages"]]
        t0 = time.perf_counter()
        assessment = await orchestrator.analyze_ephemeral(repo, msgs)
        elapsed_ms = (time.perf_counter() - t0) * 1000.0

        case_id = str(item.get("id") or item["conversation_id"])
        category = str(item.get("category") or item["primary_category"])
        expected_domain: str | None = item.get("expected_domain")
        if expected_domain is None and category in EVAL_MODULES:
            expected_domain = category

        predicted_flagged = assessment.overall_score >= flag_threshold
        domain_map = assessment.domain_scores.model_dump()
        domain_val: int | None = int(domain_map[expected_domain]) if expected_domain else None

        # Verify zero raw PII leaked into summary, actions, or evidence quotes
        serialized = json.dumps(assessment.model_dump(mode="json"))
        pii_leaked = any(secret in serialized for secret in item.get("contains_pii", []))

        results.append(
            EvalCaseResult(
                case_id=case_id,
                category=category,
                expected_flagged=bool(item["expected_flagged"]),
                predicted_flagged=predicted_flagged,
                predicted_category=assessment.detected_category,
                overall_score=assessment.overall_score,
                severity=assessment.severity,
                expected_domain=expected_domain,
                domain_score_for_expected=domain_val,
                domain_scores={k: int(v) for k, v in domain_map.items()},
                pii_leaked=pii_leaked,
                latency_ms=round(elapsed_ms, 2),
            )
        )

    tp = sum(1 for r in results if r.expected_flagged and r.predicted_flagged)
    fp = sum(1 for r in results if not r.expected_flagged and r.predicted_flagged)
    tn = sum(1 for r in results if not r.expected_flagged and not r.predicted_flagged)
    fn = sum(1 for r in results if r.expected_flagged and not r.predicted_flagged)

    precision = tp / (tp + fp) if (tp + fp) > 0 else 1.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 1.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
    fpr = fp / (fp + tn) if (fp + tn) > 0 else 0.0
    latencies = sorted(r.latency_ms for r in results)
    p50 = statistics.median(latencies) if latencies else 0.0
    p95_idx = min(len(latencies) - 1, int(round(0.95 * (len(latencies) - 1)))) if latencies else 0
    p95 = latencies[p95_idx] if latencies else 0.0

    per_module = _compute_per_module_metrics(results, flag_threshold=flag_threshold)

    return EvalSummary(
        dataset_label=dataset_path.name,
        total_cases=len(results),
        true_positives=tp,
        false_positives=fp,
        true_negatives=tn,
        false_negatives=fn,
        precision=round(precision, 4),
        recall=round(recall, 4),
        f1=round(f1, 4),
        false_positive_rate=round(fpr, 4),
        pii_leak_count=sum(1 for r in results if r.pii_leaked),
        p50_latency_ms=round(p50, 2),
        p95_latency_ms=round(p95, 2),
        cases=results,
        per_module=per_module,
    )


def format_markdown_report(summary: EvalSummary) -> str:
    """Render an auditable Markdown evaluation report."""
    lines = [
        "# SENTINEL Phase 5 Offline AI Evaluation Report",
        "",
        (
            f"> Evaluated against `{summary.dataset_label}` in deterministic offline mode "
            "(`llm_provider=mock`, `hf_provider_mode=mock`). Re-run against live "
            "Hugging Face and LLM API providers on external real-world corpora before "
            "claiming production accuracy."
        ),
        "",
        "## Aggregate Binary Metrics",
        "",
        "| Metric | Observed Value |",
        "| :--- | :--- |",
        f"| Total Conversations | {summary.total_cases} |",
        f"| TP / FN | {summary.true_positives} / {summary.false_negatives} |",
        f"| TN / FP | {summary.true_negatives} / {summary.false_positives} |",
        f"| Precision | {summary.precision:.2%} |",
        f"| Recall | {summary.recall:.2%} |",
        f"| F1 Score | {summary.f1:.2%} |",
        f"| Benign Hard-Negative FPR | {summary.false_positive_rate:.2%} |",
        f"| Raw PII Leakage Count | {summary.pii_leak_count} |",
        f"| Latency (p50 / p95) | {summary.p50_latency_ms} ms / {summary.p95_latency_ms} ms |",
        "",
        "## Per-Module Metrics",
        "",
        "| Module | Support | TP | FP | FN | Precision | Recall | F1 |",
        "| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |",
    ]
    for mod in EVAL_MODULES:
        m = summary.per_module[mod]
        lines.append(
            f"| `{m.module}` | {m.support} | {m.true_positives} | {m.false_positives} | "
            f"{m.false_negatives} | {m.precision:.2%} | {m.recall:.2%} | {m.f1:.2%} |"
        )

    lines.extend(
        [
            "",
            "## Per-Conversation Breakdown",
            "",
            (
                "| Conversation ID | Expected Category | Predicted Category | Expected | "
                "Predicted | Score | Severity | PII Leak | Latency (ms) |"
            ),
            "| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |",
        ]
    )
    for c in summary.cases:
        exp = "FLAG" if c.expected_flagged else "SAFE"
        pred = "FLAG" if c.predicted_flagged else "SAFE"
        leak = "YES" if c.pii_leaked else "NO"
        lines.append(
            f"| `{c.case_id}` | {c.category} | {c.predicted_category} | {exp} | {pred} | "
            f"{c.overall_score} | {c.severity} | {leak} | {c.latency_ms} |"
        )
    lines.append("")
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description="Run SENTINEL offline AI evaluation.")
    parser.add_argument(
        "--held-out",
        action="store_true",
        help="Evaluate on the held-out conversation split (datasets/processed/test.jsonl).",
    )
    args = parser.parse_args()
    target = HELD_OUT_TEST_PATH if args.held_out else DATASET_PATH
    summary = asyncio.run(run_evaluation(target))
    report = format_markdown_report(summary)
    REPORT_PATH.write_text(report, encoding="utf-8")
    print(report)


if __name__ == "__main__":
    main()
