"""Tests for DPDP Act 2023 privacy controls, AES-256-GCM encryption, and name+phone redaction."""

from uuid import uuid4

from fastapi.testclient import TestClient

from app.ai.pii_redactor import redact_pii
from app.core.encryption import ENC_PREFIX, decrypt_field, encrypt_field
from app.db.repository import InMemoryRepository
from app.schemas.conversation import ConversationCreate, MessageCreate


def test_pii_redactor_masks_indian_phones_and_contextual_names() -> None:
    sample = (
        "Priya Sharma: Hi Rohan, my name is Priya Sharma.\n"
        "Call me on +91 9876543210 or 9123456789 before tonight."
    )
    result = redact_pii(sample)
    assert "9876543210" not in result.redacted_text
    assert "9123456789" not in result.redacted_text
    assert "Priya Sharma" not in result.redacted_text
    assert "Rohan" not in result.redacted_text
    assert "[PHONE_1]" in result.redacted_text
    assert "[NAME_1]" in result.redacted_text
    assert result.entity_counts.get("PHONE", 0) >= 2
    assert result.entity_counts.get("NAME", 0) >= 2


def test_pii_redactor_preserves_non_name_bank_phrases() -> None:
    sample = "Sir I am calling from SBI KYC desk. Your account is urgent."
    result = redact_pii(sample)
    assert "SBI" in result.redacted_text
    assert "KYC" in result.redacted_text
    assert result.entity_counts.get("NAME", 0) == 0


def test_aes256_gcm_roundtrip_and_unique_nonces() -> None:
    key = "sentinel-test-encryption-secret-32-bytes"
    plaintext = "Keep our plan between us — send ₹20,000 tonight."
    enc1 = encrypt_field(plaintext, key)
    enc2 = encrypt_field(plaintext, key)
    assert enc1.startswith(ENC_PREFIX)
    assert enc1 != enc2
    assert plaintext not in enc1
    assert decrypt_field(enc1, key) == plaintext
    assert decrypt_field(enc2, key) == plaintext
    # Legacy unencrypted plaintext passthrough
    assert decrypt_field("legacy plain row", key) == "legacy plain row"


def test_in_memory_repository_encrypts_at_rest_and_decrypts_on_read() -> None:
    secret = "repo-encryption-key-for-unit-test"
    repo = InMemoryRepository(encryption_key=secret)
    user_id = uuid4()
    repo.get_profile(user_id)
    conv = repo.create_conversation(
        user_id,
        ConversationCreate(
            title="Encrypted test",
            messages=[MessageCreate(sender_role="counterparty", content="Secret transfer demand")],
        ),
    )
    stored_raw = repo._conversations[conv.id].messages[0].content_redacted
    assert stored_raw.startswith(ENC_PREFIX)
    assert "Secret transfer demand" not in stored_raw
    detail = repo.get_conversation(user_id, conv.id)
    assert "Secret transfer demand" in detail.messages[0].content_redacted


def test_dpdp_export_and_delete_all_endpoints(
    client: TestClient, user_a_headers: dict[str, str]
) -> None:
    headers = user_a_headers

    # Unauthenticated export rejected
    assert client.get("/api/v1/auth/export").status_code == 401

    # Seed one conversation
    created = client.post(
        "/api/v1/conversations",
        headers=headers,
        json={
            "title": "DPDP Test Thread",
            "source_channel": "manual",
            "messages": [{"sender_role": "counterparty", "content": "Hello from test"}],
        },
    )
    assert created.status_code == 201

    # Export returns profile + conversation
    exported = client.get("/api/v1/auth/export", headers=headers)
    assert exported.status_code == 200
    body = exported.json()
    assert "Digital Personal Data Protection Act, 2023" in body["act_reference"]
    assert len(body["conversations"]) == 1
    assert body["conversations"][0]["title"] == "DPDP Test Thread"

    # One-tap delete-all removes everything
    deleted = client.delete("/api/v1/auth/me", headers=headers)
    assert deleted.status_code == 204

    after = client.get("/api/v1/auth/export", headers=headers)
    assert after.status_code == 200
    assert after.json()["conversations"] == []
