"""Unit and API tests for public-apis threat intelligence integration (URLhaus, Shodan, local)."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.ai.threat_intel import ThreatIntelService
from app.core.config import Settings


@pytest.mark.asyncio
async def test_local_url_heuristics_flag_phishing_and_allow_official_domains() -> None:
    service = ThreatIntelService(Settings(app_env="test", enable_external_threat_intel=False))

    phish = await service.check_indicator("https://sbi-kyc-verify-now.xyz/login")
    assert phish.indicator_type == "url"
    assert phish.verdict == "malicious"
    assert phish.risk_score_boost >= 35

    short = await service.check_indicator("https://bit.ly/claim-refund")
    assert short.verdict == "suspicious"

    safe = await service.check_indicator("https://cybercrime.gov.in/")
    assert safe.verdict == "clean"
    assert safe.risk_score_boost == 0


@pytest.mark.asyncio
async def test_urlhaus_and_shodan_enrichment_with_graceful_mocking(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    service = ThreatIntelService(Settings(app_env="test", enable_external_threat_intel=True))

    async def fake_urlhaus(indicator: str, ind_type: str) -> tuple[bool, str]:
        return True, "Listed in URLhaus (abuse.ch) as active threat: phishing."

    async def fake_shodan(ip: str) -> tuple[bool, str]:
        return True, "Shodan InternetDB flagged IP (tags=['compromised'], known CVEs=3)."

    monkeypatch.setattr(service, "_query_urlhaus", fake_urlhaus)
    monkeypatch.setattr(service, "_query_shodan_internetdb", fake_shodan)

    url_res = await service.check_indicator("https://suspicious-link.example/pay")
    assert url_res.verdict == "malicious"
    assert "URLhaus (abuse.ch)" in url_res.matched_feeds
    assert url_res.risk_score_boost >= 45

    ip_res = await service.check_indicator("198.51.100.42")
    assert ip_res.indicator_type == "ip"
    assert ip_res.verdict == "suspicious"
    assert "Shodan InternetDB" in ip_res.matched_feeds


def test_check_indicator_endpoint_authenticated(
    client: TestClient,
    user_a_headers: dict[str, str],
) -> None:
    res = client.post(
        "/api/v1/knowledge/check-indicator",
        headers=user_a_headers,
        json={"indicator": "http://198.51.100.12/kyc-update"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["indicator_type"] == "url"
    assert body["verdict"] == "suspicious"
    assert body["risk_score_boost"] >= 20
