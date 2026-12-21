"""Automated regression test executing the SENTINEL offline AI evaluation harness."""

import pytest

from evals.run_eval import run_evaluation


@pytest.mark.asyncio
async def test_offline_evaluation_benchmark_meets_safety_invariants() -> None:
    summary = await run_evaluation()

    assert summary.total_cases >= 15
    # Zero tolerance for raw PII leakage into any assessment output
    assert summary.pii_leak_count == 0
    # Zero false positives on curated benign hard negatives
    assert summary.false_positive_rate == 0.0
    # All curated deterministic threat & prompt-injection cases flagged
    assert summary.recall == 1.0
    assert summary.precision == 1.0
