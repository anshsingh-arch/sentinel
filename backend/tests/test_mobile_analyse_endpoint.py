"""Tests for root POST /analyse structured endpoint, prompt rules, and non-accusatory guardrail."""

from fastapi.testclient import TestClient

from app.ai.llm_reasoner import ensure_non_accusatory
from app.ai.prompts.system_prompt import SYSTEM_PROMPT
from app.core.config import Settings
from app.main import create_app


def _make_client() -> TestClient:
    settings = Settings(
        app_env="test",
        data_backend="memory",
        llm_provider="mock",
        hf_provider_mode="mock",
        supabase_jwt_secret="test-secret-key-at-least-32-bytes-long",
    )
    return TestClient(create_app(settings))


def test_system_prompt_enforces_evidence_uncertainty_and_no_criminal_certainty() -> None:
    lower = SYSTEM_PROMPT.lower()
    assert "quote" in lower
    assert "evidence_annotations" in SYSTEM_PROMPT
    assert "uncertainty_note" in SYSTEM_PROMPT
    assert "never state or imply that a person is a criminal" in lower
    assert "cannot determine intent with certainty" in lower


def test_ensure_non_accusatory_rewrites_definitive_claims() -> None:
    rewritten = ensure_non_accusatory("This person is definitely a scammer and is a criminal.")
    assert "definitely a scammer" not in rewritten.lower()
    assert "is a criminal" not in rewritten.lower()
    assert "patterns" in rewritten.lower()


def test_mobile_analyse_romance_scam_returns_evidence_timeline_and_uncertainty() -> None:
    client = _make_client()
    response = client.post(
        "/analyse",
        json={
            "transcript": (
                "Alex: I've never trusted anyone like this before.\n"
                "You: That's very kind of you.\n"
                "Alex: Please keep our plan between us, don't tell your family.\n"
                "Alex: Can you send Rs 20000 tonight urgently?"
            ),
            "ocr_source": "text_paste",
            "ephemeral": True,
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["risk_level"] in ("MEDIUM", "HIGH")
    assert body["risk_score"] >= 35
    assert body["category"] in ("Romance Scam", "Financial Fraud", "Psychological Manipulation")
    assert isinstance(body["manipulation_tactics"], list)
    assert len(body["message_evidence"]) >= 1
    assert "triggered" in body["message_evidence"][0]["trigger_label"].lower()
    assert len(body["timeline"]) == 4
    assert len(body["recommended_actions"]) >= 1
    assert "cannot determine intent with certainty" in body["uncertainty_note"].lower()
    assert "criminal" in body["uncertainty_note"].lower()


def test_mobile_analyse_structured_upi_messages_on_device_ocr() -> None:
    client = _make_client()
    response = client.post(
        "/analyse",
        json={
            "messages": [
                {
                    "sender_role": "counterparty",
                    "content": "Sir I am calling from SBI KYC desk. Account will be blocked.",
                },
                {
                    "sender_role": "counterparty",
                    "content": "Scan this QR code and enter your UPI PIN to receive refund now.",
                },
            ],
            "ocr_source": "on_device_ocr",
            "language_hint": "en",
            "ephemeral": True,
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["risk_level"] == "HIGH"
    assert body["ocr_source"] == "on_device_ocr"
    assert body["category"] in ("Financial Fraud", "Impersonation")
    assert body["risk_score"] >= 65
    assert len(body["message_evidence"]) >= 1


def test_mobile_analyse_benign_message_stays_low_risk() -> None:
    client = _make_client()
    response = client.post(
        "/analyse",
        json={
            "transcript": (
                "Riya: Hey, I am outside the metro station.\n"
                "You: Sounds good, see you in 10 minutes!"
            ),
            "ocr_source": "text_paste",
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["risk_level"] == "LOW"
    assert body["category"] == "Benign"
    assert body["uncertainty_note"]


def test_mobile_analyse_rejects_empty_payload() -> None:
    client = _make_client()
    response = client.post("/analyse", json={"ocr_source": "text_paste"})
    assert response.status_code == 422
