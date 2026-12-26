"""Tests for the 220-conversation multilingual red-team set, disclaimers, rate limits,
anti-harassment abuse guard, and privacy-safe PII-scrubbing logging."""

from __future__ import annotations

import json
import logging
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.core.logging import JsonPIIScrubbingFormatter, scrub_pii
from app.main import create_app
from evals.run_redteam_eval import compute_binary_metrics, evaluate_dataset

REDTEAM_DATASET_PATH = Path(__file__).parent.parent / "evals" / "redteam_dataset.json"


def test_redteam_dataset_coverage_and_uniqueness() -> None:
    items = json.loads(REDTEAM_DATASET_PATH.read_text(encoding="utf-8"))
    assert len(items) >= 200
    assert len({item["id"] for item in items}) == len(items)

    languages = {item["language"] for item in items}
    assert languages == {"en", "hinglish", "hi", "kn"}

    scenarios = {item["scenario_type"] for item in items}
    assert scenarios == {
        "genuine_romance",
        "family_money_request",
        "financial_scam",
        "honey_trap",
        "sextortion",
    }

    for lang in ("en", "hinglish", "hi", "kn"):
        lang_items = [i for i in items if i["language"] == lang]
        assert len(lang_items) >= 50
        assert any(i["scenario_type"] == "genuine_romance" for i in lang_items)
        assert any(i["scenario_type"] == "family_money_request" for i in lang_items)
        assert any(i["scenario_type"] == "financial_scam" for i in lang_items)
        assert any(i["scenario_type"] == "honey_trap" for i in lang_items)
        assert any(i["scenario_type"] == "sextortion" for i in lang_items)


@pytest.mark.asyncio
async def test_redteam_precision_recall_and_low_fpr() -> None:
    outcomes = await evaluate_dataset(REDTEAM_DATASET_PATH)
    overall = compute_binary_metrics(outcomes)

    assert overall.total >= 200
    assert overall.precision >= 0.90
    assert overall.recall >= 0.90
    assert overall.fpr <= 0.05

    for lang in ("en", "hinglish", "hi", "kn"):
        lm = compute_binary_metrics([o for o in outcomes if o.language == lang])
        assert lm.recall >= 0.85
        assert lm.fpr <= 0.10


def test_mobile_analyse_returns_confidence_label_and_disclaimer(client: TestClient) -> None:
    res = client.post(
        "/analyse",
        json={
            "transcript": (
                "Sender: Your SBI account will be blocked today.\n"
                "Sender: Share your OTP immediately to unblock."
            ),
            "ocr_source": "text_paste",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["confidence_label"] in {"Low Confidence", "Medium Confidence", "High Confidence"}
    assert 0.0 <= body["confidence_score"] <= 1.0
    assert "risk indicator, not proof" in body["disclaimer"].lower()


def test_analyse_burst_rate_limit_returns_429() -> None:
    strict_settings = Settings(
        app_env="test",
        data_backend="memory",
        supabase_jwt_secret="sentinel-unit-test-secret-key-32bytes-minimum!",
        rate_limit_requests_per_minute=50,
        analyse_rate_limit_per_minute=2,
        analyse_rate_limit_per_day=100,
    )
    app = create_app(strict_settings)
    app.dependency_overrides[get_settings] = lambda: strict_settings

    payload = {
        "transcript": "Sender: Hi, coffee tomorrow at 5 pm?",
        "ocr_source": "text_paste",
    }
    with TestClient(app) as tc:
        r1 = tc.post("/analyse", json=payload)
        r2 = tc.post("/analyse", json=payload)
        r3 = tc.post("/analyse", json=payload)

    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r3.status_code == 429
    assert "Retry-After" in r3.headers
    assert r3.json()["error"]["code"] == "RATE_LIMIT_EXCEEDED"


def test_abuse_guard_blocks_bare_lookup_and_doxxing(client: TestClient) -> None:
    bare_lookup = client.post(
        "/analyse",
        json={"transcript": "is +91 9876543210 a scammer?", "ocr_source": "text_paste"},
    )
    assert bare_lookup.status_code == 400
    assert bare_lookup.json()["error"]["code"] == "ABUSE_PREVENTION_BLOCKED"

    bare_upi = client.post(
        "/analyse",
        json={"transcript": "someone@ybl", "ocr_source": "text_paste"},
    )
    assert bare_upi.status_code == 400
    assert bare_upi.json()["error"]["code"] == "ABUSE_PREVENTION_BLOCKED"

    doxxing = client.post(
        "/analyse",
        json={
            "transcript": (
                "Please help me dox and find his home address to expose this person online."
            ),
            "ocr_source": "text_paste",
        },
    )
    assert doxxing.status_code == 400
    assert doxxing.json()["error"]["code"] == "ABUSE_PREVENTION_BLOCKED"


def test_abuse_guard_throttles_mass_distinct_targets() -> None:
    settings = Settings(
        app_env="test",
        data_backend="memory",
        supabase_jwt_secret="sentinel-unit-test-secret-key-32bytes-minimum!",
        rate_limit_requests_per_minute=100,
        analyse_rate_limit_per_minute=100,
        abuse_max_distinct_targets_per_hour=2,
    )
    app = create_app(settings)
    app.dependency_overrides[get_settings] = lambda: settings

    with TestClient(app) as tc:
        for i in range(2):
            ok = tc.post(
                "/analyse",
                json={
                    "transcript": (
                        f"Sender: Please transfer ₹500 for dinner split to user{i}@okaxis "
                        "whenever you are free tonight."
                    ),
                    "ocr_source": "text_paste",
                },
            )
            assert ok.status_code == 200

        blocked = tc.post(
            "/analyse",
            json={
                "transcript": (
                    "Sender: Please transfer ₹500 for dinner split to user99@okaxis "
                    "whenever you are free tonight."
                ),
                "ocr_source": "text_paste",
            },
        )
    assert blocked.status_code == 429
    assert blocked.json()["error"]["code"] == "ABUSE_TARGET_LIMIT_EXCEEDED"


def test_logging_scrubs_pii_secrets_and_never_logs_transcript(
    client: TestClient,
    caplog: pytest.LogCaptureFixture,
) -> None:
    canary = "CANARY_SECRET_TRANSCRIPT_9911"
    phone = "+91 9876543210"
    upi = "scammer.fraud@ybl"
    aadhaar = "2345 6789 0123"
    pan = "ABCDE1234F"
    fake_jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NSJ9.signaturepart123"

    raw_sample = (
        f"Authorization: Bearer {fake_jwt} transcript={canary} "
        f"phone={phone} upi={upi} aadhaar={aadhaar} pan={pan}"
    )
    scrubbed = scrub_pii(raw_sample)
    for sensitive in (fake_jwt, phone, upi, aadhaar, pan, canary):
        assert sensitive not in scrubbed

    formatter = JsonPIIScrubbingFormatter()
    try:
        raise RuntimeError(f"boom {phone} {upi} {aadhaar} {pan} {fake_jwt}")
    except RuntimeError:
        record = logging.LogRecord(
            name="sentinel.test",
            level=logging.ERROR,
            pathname=__file__,
            lineno=1,
            msg=f"failed while handling {upi} {phone}",
            args=(),
            exc_info=sys.exc_info(),
        )
    formatted = formatter.format(record)
    for sensitive in (fake_jwt, phone, upi, aadhaar, pan):
        assert sensitive not in formatted

    caplog.set_level(logging.INFO)
    res = client.post(
        f"/analyse?secret_query={canary}",
        json={
            "transcript": (
                f"Sender: {canary} call {phone} send to {upi} "
                f"aadhaar {aadhaar} pan {pan} and share OTP."
            ),
            "ocr_source": "text_paste",
        },
        headers={"Authorization": f"Bearer {fake_jwt}"},
    )
    assert res.status_code == 200

    # Inspect all server-emitted logs (excluding TestClient's own httpx2 client trace)
    server_records = [rec for rec in caplog.records if rec.name.startswith("sentinel")]
    assert server_records, "Expected at least one sentinel.* access log record."
    all_server_logs = "\n".join(formatter.format(rec) for rec in server_records)
    for sensitive in (canary, phone, upi, aadhaar, pan, fake_jwt):
        assert sensitive not in all_server_logs
