"""Integration and security tests for /ws/v1/conversations/{conversation_id}."""

from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect


def test_websocket_rejects_missing_or_invalid_ticket(
    client: TestClient,
    user_a_headers: dict[str, str],
) -> None:
    conv_id = client.post(
        "/api/v1/conversations",
        headers=user_a_headers,
        json={"title": "WS Auth Test", "source_channel": "live_ws"},
    ).json()["id"]

    with (
        pytest.raises(WebSocketDisconnect) as exc_missing,
        client.websocket_connect(f"/ws/v1/conversations/{conv_id}"),
    ):
        pass
    assert exc_missing.value.code == 1008

    with (
        pytest.raises(WebSocketDisconnect) as exc_invalid,
        client.websocket_connect(f"/ws/v1/conversations/{conv_id}?ticket=invalid-ticket"),
    ):
        pass
    assert exc_invalid.value.code == 1008


def test_websocket_ticket_cannot_be_reused_or_used_on_other_conversation(
    client: TestClient,
    user_a_headers: dict[str, str],
) -> None:
    conv_id = client.post(
        "/api/v1/conversations",
        headers=user_a_headers,
        json={"title": "WS Reuse Test", "source_channel": "live_ws"},
    ).json()["id"]

    ticket = client.post(
        "/api/v1/auth/ws-ticket",
        headers=user_a_headers,
        json={"conversation_id": conv_id},
    ).json()["ticket"]

    # Wrong conversation ID fails with 1008 and invalidates ticket
    with (
        pytest.raises(WebSocketDisconnect) as exc_wrong_conv,
        client.websocket_connect(f"/ws/v1/conversations/{uuid4()}?ticket={ticket}"),
    ):
        pass
    assert exc_wrong_conv.value.code == 1008

    # First connection with fresh ticket succeeds; second reuse fails with 1008
    ticket2 = client.post(
        "/api/v1/auth/ws-ticket",
        headers=user_a_headers,
        json={"conversation_id": conv_id},
    ).json()["ticket"]

    with client.websocket_connect(f"/ws/v1/conversations/{conv_id}?ticket={ticket2}") as ws:
        ws.send_json({"type": "ping", "ts": 12345})
        assert ws.receive_json() == {"type": "pong", "ts": 12345}

    with (
        pytest.raises(WebSocketDisconnect) as exc_reuse,
        client.websocket_connect(f"/ws/v1/conversations/{conv_id}?ticket={ticket2}"),
    ):
        pass
    assert exc_reuse.value.code == 1008


def test_websocket_streams_progressive_analysis_escalation_and_alerts(
    client: TestClient,
    user_a_headers: dict[str, str],
) -> None:
    conv_id = client.post(
        "/api/v1/conversations",
        headers=user_a_headers,
        json={"title": "Live Fraud Escalation", "source_channel": "live_ws"},
    ).json()["id"]

    ticket = client.post(
        "/api/v1/auth/ws-ticket",
        headers=user_a_headers,
        json={"conversation_id": conv_id},
    ).json()["ticket"]

    with client.websocket_connect(f"/ws/v1/conversations/{conv_id}?ticket={ticket}") as ws:
        # 1. Invalid event returns structured error without closing socket
        ws.send_json({"type": "unknown.event"})
        err_ev = ws.receive_json()
        assert err_ev["type"] == "error"
        assert err_ev["code"] == "INVALID_WS_EVENT"

        # 2. Benign message -> LOW risk, no alert
        ws.send_json(
            {
                "type": "message.append",
                "client_msg_id": "m-1",
                "sender_role": "counterparty",
                "content": "Hi, checking in about our meeting tomorrow afternoon.",
            }
        )
        started_1 = ws.receive_json()
        partial_1 = ws.receive_json()
        completed_1 = ws.receive_json()

        assert started_1["type"] == "analysis.started"
        assert started_1["sequence_no"] == 1
        assert partial_1["type"] == "analysis.partial"
        assert partial_1["stage"] == "heuristics"
        assert partial_1["provisional_score"] == 0
        assert completed_1["type"] == "analysis.completed"
        assert completed_1["assessment"]["severity"] == "LOW"

        # 3. Escalate to Bank OTP + Urgency scam -> CRITICAL + alert.triggered
        ws.send_json(
            {
                "type": "message.append",
                "client_msg_id": "m-2",
                "sender_role": "counterparty",
                "content": (
                    "Your bank account will be frozen in 10 minutes! "
                    "Install AnyDesk and share the OTP sent to 9876543210 right now."
                ),
            }
        )
        started_2 = ws.receive_json()
        partial_2 = ws.receive_json()
        completed_2 = ws.receive_json()
        alert_ev = ws.receive_json()

        assert started_2["type"] == "analysis.started"
        assert started_2["sequence_no"] == 2
        assert partial_2["type"] == "analysis.partial"
        assert partial_2["provisional_score"] >= 80
        assert "BANK_IMPERSONATION_OTP" in partial_2["flags"]

        assert completed_2["type"] == "analysis.completed"
        assert completed_2["assessment"]["severity"] == "CRITICAL"
        assert completed_2["assessment"]["escalation_delta"] > 0

        assert alert_ev["type"] == "alert.triggered"
        assert alert_ev["alert"]["severity"] == "CRITICAL"
        assert alert_ev["alert"]["status"] == "open"

    # Verify full persistence after WebSocket closes
    detail = client.get(f"/api/v1/conversations/{conv_id}", headers=user_a_headers).json()
    assert detail["message_count"] == 2
    assert detail["latest_severity"] == "CRITICAL"
    assert "9876543210" not in detail["messages"][1]["content_redacted"]
