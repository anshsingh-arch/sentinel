"""Phase 9 tests: Real-time sessions, all 8 WS events, concurrency, reconnect, dedup & recovery."""

from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.services.analysis_orchestrator import get_analysis_orchestrator


def _drain_until(ws: Any, terminal_types: set[str], *, limit: int = 25) -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = []
    for _ in range(limit):
        ev = ws.receive_json()
        events.append(ev)
        if ev["type"] in terminal_types:
            break
    return events


# ── 1. All 8 WS Events, Duplicate Protection, Reconnection & Cleanup ─────────
def test_phase9_session_lifecycle_all_events_dedup_and_reconnect(
    client: TestClient,
    user_a_headers: dict[str, str],
) -> None:
    # Create session
    created = client.post(
        "/api/v1/sessions",
        headers=user_a_headers,
        json={"title": "Phase 9 Live Romance Check"},
    )
    assert created.status_code == 201
    sess = created.json()
    session_id = sess["session_id"]
    ticket_1 = sess["ticket"]

    # Connect and send message #1
    with client.websocket_connect(f"/ws/v1/sessions/{session_id}?ticket={ticket_1}") as ws:
        ws.send_json(
            {
                "type": "message.append",
                "client_msg_id": "dup-001",
                "sender_role": "counterparty",
                "content": "I've never trusted anyone like this.",
            }
        )
        ev1 = _drain_until(ws, {"analysis.completed", "analysis.failed"})
        types_1 = [e["type"] for e in ev1]
        assert "message.received" in types_1
        assert "analysis.started" in types_1
        assert "analysis.progress" in types_1
        assert "analysis.updated" in types_1
        assert "finding.detected" in types_1
        assert "analysis.completed" in types_1

        # Duplicate message protection: re-sending same client_msg_id is ignored
        ws.send_json(
            {
                "type": "message.append",
                "client_msg_id": "dup-001",
                "sender_role": "counterparty",
                "content": "I've never trusted anyone like this.",
            }
        )
        dup_ev = ws.receive_json()
        assert dup_ev["type"] == "message.received"
        assert dup_ev["duplicate"] is True
        assert dup_ev["sequence_no"] == 1

    # Connection cleanup verified after disconnect
    after_disc = client.get(f"/api/v1/sessions/{session_id}", headers=user_a_headers).json()
    assert after_disc["active_connections"] == 0
    assert after_disc["message_count"] == 1

    # Reconnect / Resume session with fresh ticket and escalate risk
    resumed = client.post(f"/api/v1/sessions/{session_id}/resume", headers=user_a_headers)
    assert resumed.status_code == 200
    ticket_2 = resumed.json()["ticket"]

    with client.websocket_connect(f"/ws/v1/sessions/{session_id}?ticket={ticket_2}") as ws2:
        ws2.send_json(
            {
                "type": "message.append",
                "client_msg_id": "msg-002",
                "sender_role": "counterparty",
                "content": "Keep our plan between us and transfer Rs 20000 tonight via UPI!",
            }
        )
        ev2 = _drain_until(ws2, {"analysis.completed", "analysis.failed"})
        types_2 = [e["type"] for e in ev2]
        assert "risk.changed" in types_2
        assert "finding.detected" in types_2
        assert "analysis.completed" in types_2

    # End session -> subsequent resume returns 409
    end_res = client.post(f"/api/v1/sessions/{session_id}/end", headers=user_a_headers)
    assert end_res.status_code == 200
    assert end_res.json()["status"] == "ended"
    resume_ended = client.post(
        f"/api/v1/sessions/{session_id}/resume", headers=user_a_headers
    )
    assert resume_ended.status_code == 409

    # Delete session -> subsequent GET returns 404
    del_res = client.delete(f"/api/v1/sessions/{session_id}", headers=user_a_headers)
    assert del_res.status_code == 204
    assert client.get(f"/api/v1/sessions/{session_id}", headers=user_a_headers).status_code == 404


# ── 2. Authentication & Cross-Tenant Ownership Failures ──────────────────────
def test_phase9_auth_and_cross_tenant_isolation(
    client: TestClient,
    user_a_headers: dict[str, str],
    user_b_headers: dict[str, str],
) -> None:
    sess = client.post(
        "/api/v1/sessions",
        headers=user_a_headers,
        json={"title": "Private Session"},
    ).json()
    session_id = sess["session_id"]

    # User B cannot read, resume, end, or delete User A's session
    assert client.get(f"/api/v1/sessions/{session_id}", headers=user_b_headers).status_code == 404
    assert (
        client.post(f"/api/v1/sessions/{session_id}/resume", headers=user_b_headers).status_code
        == 404
    )
    assert (
        client.delete(f"/api/v1/sessions/{session_id}", headers=user_b_headers).status_code == 404
    )

    # Invalid ticket closes WS with 1008
    with (
        pytest.raises(WebSocketDisconnect) as exc,
        client.websocket_connect(f"/ws/v1/sessions/{session_id}?ticket=bad-ticket"),
    ):
        pass
    assert exc.value.code == 1008


# ── 3. Concurrent Connections Receiving Broadcasts ───────────────────────────
def test_phase9_concurrent_connections_receive_live_updates(
    client: TestClient,
    user_a_headers: dict[str, str],
) -> None:
    sess = client.post(
        "/api/v1/sessions",
        headers=user_a_headers,
        json={"title": "Multi-Tab Live Session"},
    ).json()
    session_id = sess["session_id"]
    ticket_a = sess["ticket"]
    ticket_b = client.post(
        f"/api/v1/sessions/{session_id}/resume", headers=user_a_headers
    ).json()["ticket"]

    with (
        client.websocket_connect(f"/ws/v1/sessions/{session_id}?ticket={ticket_a}") as ws_a,
        client.websocket_connect(f"/ws/v1/sessions/{session_id}?ticket={ticket_b}") as ws_b,
    ):
        status_now = client.get(f"/api/v1/sessions/{session_id}", headers=user_a_headers).json()
        assert status_now["active_connections"] == 2

        ws_a.send_json(
            {
                "type": "message.append",
                "client_msg_id": "conc-1",
                "sender_role": "counterparty",
                "content": "Share your OTP right now to stop account freeze!",
            }
        )
        ev_a = _drain_until(ws_a, {"analysis.completed"})
        ev_b = _drain_until(ws_b, {"analysis.completed"})
        assert any(e["type"] == "analysis.completed" for e in ev_a)
        assert any(e["type"] == "analysis.completed" for e in ev_b)

    # Both connections cleaned up cleanly
    after = client.get(f"/api/v1/sessions/{session_id}", headers=user_a_headers).json()
    assert after["active_connections"] == 0


# ── 4. Analysis Failure emits analysis.failed & Keeps Socket Alive ───────────
def test_phase9_analysis_failure_emits_failed_event_and_recovers(
    client: TestClient,
    user_a_headers: dict[str, str],
) -> None:
    sess = client.post(
        "/api/v1/sessions",
        headers=user_a_headers,
        json={"title": "Failure Recovery Session"},
    ).json()
    session_id = sess["session_id"]
    ticket = sess["ticket"]

    class _FailingOrchestrator:
        async def analyze_conversation(self, *args: Any, **kwargs: Any) -> Any:
            raise RuntimeError("Simulated downstream AI failure")

    client.app.dependency_overrides[get_analysis_orchestrator] = lambda: _FailingOrchestrator()  # type: ignore[union-attr]
    try:
        with client.websocket_connect(f"/ws/v1/sessions/{session_id}?ticket={ticket}") as ws:
            ws.send_json(
                {
                    "type": "message.append",
                    "client_msg_id": "fail-1",
                    "sender_role": "counterparty",
                    "content": "Hello, testing failure recovery.",
                }
            )
            events = _drain_until(ws, {"analysis.failed", "analysis.completed"})
            failed = [e for e in events if e["type"] == "analysis.failed"]
            assert len(failed) == 1
            assert failed[0]["code"] == "ANALYSIS_ERROR"
            assert failed[0]["recoverable"] is True

            # Socket stays alive after recoverable failure
            ws.send_json({"type": "ping", "ts": 999})
            assert ws.receive_json() == {"type": "pong", "ts": 999}
    finally:
        client.app.dependency_overrides.pop(get_analysis_orchestrator, None)  # type: ignore[union-attr]
