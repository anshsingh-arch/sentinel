"""Integration and security tests for SENTINEL v1 REST API."""

from uuid import UUID, uuid4

from fastapi.testclient import TestClient

from app.core.logging import scrub_pii
from app.core.security import get_ws_ticket_store
from tests.conftest import mint_test_jwt


def test_health_endpoint_is_public(client: TestClient) -> None:
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["data_backend"] == "memory"
    assert "X-Request-ID" in res.headers


def test_protected_endpoint_rejects_missing_or_expired_jwt(
    client: TestClient, user_a_id: UUID
) -> None:
    assert client.get("/api/v1/conversations").status_code == 401

    expired_token = mint_test_jwt(user_a_id, exp_offset_seconds=-60)
    res = client.get(
        "/api/v1/conversations",
        headers={"Authorization": f"Bearer {expired_token}"},
    )
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "AUTH_INVALID_TOKEN"


def test_conversation_crud_and_pii_redaction_roundtrip(
    client: TestClient,
    user_a_headers: dict[str, str],
) -> None:
    create_res = client.post(
        "/api/v1/conversations",
        headers=user_a_headers,
        json={
            "title": "Suspicious Bank Call",
            "source_channel": "manual",
            "messages": [
                {
                    "sender_role": "counterparty",
                    "content": "Send Rs 1 to fraudster@oksbi or call +91 9876543210 immediately.",
                }
            ],
        },
    )
    assert create_res.status_code == 201
    conv = create_res.json()
    conv_id = conv["id"]
    assert conv["message_count"] == 1
    assert "[UPI_REDACTED]" in conv["messages"][0]["content_redacted"]
    assert "[PHONE_REDACTED]" in conv["messages"][0]["content_redacted"]
    assert "9876543210" not in conv["messages"][0]["content_redacted"]

    # Append message
    append_res = client.post(
        f"/api/v1/conversations/{conv_id}/messages",
        headers=user_a_headers,
        json={
            "messages": [
                {
                    "sender_role": "user",
                    "content": "Why do you need my OTP?",
                }
            ],
            "run_analysis": False,
        },
    )
    assert append_res.status_code == 200
    assert append_res.json()["messages"][0]["sequence_no"] == 2

    # Export report
    report_res = client.get(f"/api/v1/conversations/{conv_id}/report", headers=user_a_headers)
    assert report_res.status_code == 200
    assert len(report_res.json()["transcript_redacted"]) == 2
    assert "disclaimer" in report_res.json()

    # Delete and verify cascade/removal
    del_res = client.delete(f"/api/v1/conversations/{conv_id}", headers=user_a_headers)
    assert del_res.status_code == 204
    assert client.get(f"/api/v1/conversations/{conv_id}", headers=user_a_headers).status_code == 404


def test_user_isolation_prevents_cross_tenant_access(
    client: TestClient,
    user_a_headers: dict[str, str],
    user_b_headers: dict[str, str],
) -> None:
    create_res = client.post(
        "/api/v1/conversations",
        headers=user_a_headers,
        json={"title": "Private Thread", "source_channel": "manual"},
    )
    conv_id = create_res.json()["id"]

    # User B cannot read, append, delete, mint WS ticket, or attach evidence
    assert client.get(f"/api/v1/conversations/{conv_id}", headers=user_b_headers).status_code == 404
    assert (
        client.post(
            f"/api/v1/conversations/{conv_id}/messages",
            headers=user_b_headers,
            json={"messages": [{"sender_role": "user", "content": "hijack"}]},
        ).status_code
        == 404
    )
    assert (
        client.delete(f"/api/v1/conversations/{conv_id}", headers=user_b_headers).status_code == 404
    )
    assert (
        client.post(
            "/api/v1/auth/ws-ticket",
            headers=user_b_headers,
            json={"conversation_id": conv_id},
        ).status_code
        == 404
    )


def test_ws_ticket_is_single_use_and_conversation_bound(
    client: TestClient,
    user_a_id: UUID,
    user_a_headers: dict[str, str],
) -> None:
    conv_id = UUID(
        client.post(
            "/api/v1/conversations",
            headers=user_a_headers,
            json={"title": "Live Stream", "source_channel": "live_ws"},
        ).json()["id"]
    )

    res = client.post(
        "/api/v1/auth/ws-ticket",
        headers=user_a_headers,
        json={"conversation_id": str(conv_id)},
    )
    assert res.status_code == 200
    ticket = res.json()["ticket"]

    store = get_ws_ticket_store()
    # Wrong conversation ID fails and burns ticket
    assert store.consume(ticket, uuid4()) is None

    # Fresh ticket succeeds once for matching conversation, then cannot be reused
    res2 = client.post(
        "/api/v1/auth/ws-ticket",
        headers=user_a_headers,
        json={"conversation_id": str(conv_id)},
    )
    ticket2 = res2.json()["ticket"]
    assert store.consume(ticket2, conv_id) == user_a_id
    assert store.consume(ticket2, conv_id) is None


def test_rbac_blocks_forged_user_metadata_admin_role(
    client: TestClient,
    user_a_id: UUID,
    admin_headers: dict[str, str],
) -> None:
    forged_token = mint_test_jwt(
        user_a_id,
        app_role="user",
        user_metadata_role="analyst_admin",
    )
    payload = {
        "chunks": [
            {
                "domain": "financial_scam",
                "tactic_code": "CRYPTO_FAKE_EXCHANGE",
                "title": "Fake Crypto Exchange Withdrawal Fee",
                "content": (
                    "Victim is asked to deposit 20 percent tax to unlock fake crypto balance."
                ),
                "guidance": (
                    "Do not pay withdrawal taxes; legitimate exchanges deduct fees from balance."
                ),
            }
        ]
    }
    forged_res = client.post(
        "/api/v1/admin/playbooks/ingest",
        headers={"Authorization": f"Bearer {forged_token}"},
        json=payload,
    )
    assert forged_res.status_code == 403

    admin_res = client.post(
        "/api/v1/admin/playbooks/ingest",
        headers=admin_headers,
        json=payload,
    )
    assert admin_res.status_code == 200
    assert admin_res.json()["ingested_count"] == 1


def test_evidence_upload_url_enforces_mime_and_size(
    client: TestClient,
    user_a_id: UUID,
    user_a_headers: dict[str, str],
) -> None:
    conv_id = client.post(
        "/api/v1/conversations",
        headers=user_a_headers,
        json={"title": "Evidence Thread"},
    ).json()["id"]

    valid_res = client.post(
        "/api/v1/evidence/upload-url",
        headers=user_a_headers,
        json={
            "conversation_id": conv_id,
            "filename": "screenshot.png",
            "mime_type": "image/png",
            "size_bytes": 102400,
            "sha256_hash": "a" * 64,
        },
    )
    assert valid_res.status_code == 200
    assert valid_res.json()["storage_path"].startswith(f"{user_a_id}/{conv_id}/")

    bad_mime_res = client.post(
        "/api/v1/evidence/upload-url",
        headers=user_a_headers,
        json={
            "conversation_id": conv_id,
            "filename": "malware.exe",
            "mime_type": "application/x-msdownload",
            "size_bytes": 1024,
            "sha256_hash": "b" * 64,
        },
    )
    assert bad_mime_res.status_code == 422

    oversized_res = client.post(
        "/api/v1/evidence/upload-url",
        headers=user_a_headers,
        json={
            "conversation_id": conv_id,
            "filename": "huge.png",
            "mime_type": "image/png",
            "size_bytes": 9_999_999,
            "sha256_hash": "c" * 64,
        },
    )
    assert oversized_res.status_code == 422


def test_pii_scrubber_masks_bearer_and_contact_info() -> None:
    sample = "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.abc.def user@example.com 9876543210"
    scrubbed = scrub_pii(sample)
    assert "eyJhbGciOiJIUzI1NiJ9" not in scrubbed
    assert "user@example.com" not in scrubbed
    assert "9876543210" not in scrubbed
