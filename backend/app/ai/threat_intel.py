"""External Threat Intelligence Enrichment powered by curated APIs from public-apis.

Integrates free, zero-key HTTPS threat feeds extracted from
https://github.com/public-apis/public-apis:
- URLhaus (abuse.ch): malicious/phishing URL & host database
- Shodan InternetDB: IP open ports, tags, and known CVEs
Plus deterministic local URL/domain phishing heuristics (always available offline).
"""

from __future__ import annotations

import ipaddress
import re
from typing import Literal
from urllib.parse import urlparse

import httpx
from pydantic import BaseModel, Field

from app.core.config import Settings

IndicatorType = Literal["url", "domain", "ip"]
IntelVerdict = Literal["malicious", "suspicious", "clean", "unknown"]

_SUSPICIOUS_TLDS = frozenset({".xyz", ".top", ".tk", ".ml", ".ga", ".cf", ".gq", ".icu", ".buzz"})
_URL_SHORTENERS = frozenset(
    {"bit.ly", "tinyurl.com", "t.co", "rb.gy", "is.gd", "cutt.ly", "shorturl.at", "ow.ly"}
)
_PHISHING_HOST_KEYWORDS = re.compile(
    r"(?:kyc|verify|unblock|secure-?bank|hdfc|sbi|icici|upi-?refund|aadhaar|pan-?update|login-?now)",
    re.IGNORECASE,
)


class ThreatIntelVerdict(BaseModel):
    """Structured reputation verdict for a URL, domain, or IP indicator."""

    indicator: str
    indicator_type: IndicatorType
    verdict: IntelVerdict
    risk_score_boost: int = Field(default=0, ge=0, le=50)
    sources_checked: list[str] = Field(default_factory=list)
    matched_feeds: list[str] = Field(default_factory=list)
    details: list[str] = Field(default_factory=list)


def _classify_indicator(raw: str) -> tuple[IndicatorType, str]:
    cleaned = raw.strip()
    try:
        ipaddress.ip_address(cleaned)
        return "ip", cleaned
    except ValueError:
        pass
    if cleaned.startswith(("http://", "https://")):
        return "url", cleaned
    return "domain", cleaned.lower().strip("/")


def evaluate_local_url_heuristics(
    indicator: str,
    ind_type: IndicatorType,
) -> tuple[IntelVerdict, int, list[str]]:
    """Deterministic offline checks for typosquatting, shorteners, and IP-literal phishing URLs."""
    reasons: list[str] = []
    boost = 0

    if ind_type == "ip":
        try:
            ip_obj = ipaddress.ip_address(indicator)
            if ip_obj.is_private or ip_obj.is_loopback:
                return "clean", 0, ["Private or loopback IP address."]
        except ValueError:
            pass
        return "unknown", 0, []

    parsed = urlparse(indicator if ind_type == "url" else f"https://{indicator}")
    host = (parsed.hostname or "").lower()
    if not host:
        return "unknown", 0, ["Unable to parse hostname."]

    # 1. IP-literal URL (e.g. http://198.51.100.12/kyc-login)
    try:
        ipaddress.ip_address(host)
        reasons.append("URL uses a raw IP address instead of a verified domain name.")
        boost += 25
    except ValueError:
        pass

    # 2. URL shortener obscuring destination
    if host in _URL_SHORTENERS:
        reasons.append(f"Uses URL shortener ({host}) that hides the true destination.")
        boost += 15

    # 3. High-abuse TLD
    if any(host.endswith(tld) for tld in _SUSPICIOUS_TLDS):
        reasons.append("Domain uses a high-abuse TLD commonly associated with phishing campaigns.")
        boost += 18

    # 4. Banking/KYC impersonation keywords in non-official domain
    if _PHISHING_HOST_KEYWORDS.search(host) and not host.endswith(
        (".gov.in", ".nic.in", ".rbi.org.in", "sbi.co.in", "hdfcbank.com", "icicibank.com")
    ):
        reasons.append(
            "Domain contains banking/KYC verification keywords on an unverified host."
        )
        boost += 25

    if boost >= 35:
        return "malicious", min(50, boost), reasons
    if boost >= 15:
        return "suspicious", min(35, boost), reasons
    return "clean", 0, ["No local URL/domain phishing heuristics triggered."]


class ThreatIntelService:
    """Queries local heuristics + zero-key public-apis threat feeds (URLhaus, Shodan InternetDB)."""

    def __init__(self, settings: Settings) -> None:
        self._enabled = settings.enable_external_threat_intel
        self._timeout = float(settings.threat_intel_timeout_seconds)

    async def check_indicator(self, raw_indicator: str) -> ThreatIntelVerdict:
        ind_type, normalized = _classify_indicator(raw_indicator)
        verdict, boost, details = evaluate_local_url_heuristics(normalized, ind_type)
        sources = ["sentinel_local_url_heuristics"]
        matched: list[str] = []

        if self._enabled:
            if ind_type in ("url", "domain"):
                uh_hit, uh_detail = await self._query_urlhaus(normalized, ind_type)
                sources.append("urlhaus_abuse_ch")
                if uh_hit:
                    matched.append("URLhaus (abuse.ch)")
                    details.append(uh_detail)
                    verdict = "malicious"
                    boost = max(boost, 45)
            elif ind_type == "ip":
                sh_hit, sh_detail = await self._query_shodan_internetdb(normalized)
                sources.append("shodan_internetdb")
                if sh_hit:
                    matched.append("Shodan InternetDB")
                    details.append(sh_detail)
                    verdict = "suspicious" if verdict != "malicious" else "malicious"
                    boost = max(boost, 25)

        return ThreatIntelVerdict(
            indicator=normalized,
            indicator_type=ind_type,
            verdict=verdict,
            risk_score_boost=min(50, boost),
            sources_checked=sources,
            matched_feeds=matched,
            details=details,
        )

    async def _query_urlhaus(self, indicator: str, ind_type: IndicatorType) -> tuple[bool, str]:
        """Query abuse.ch URLhaus API (free, no API key required, HTTPS)."""
        endpoint = (
            "https://urlhaus-api.abuse.ch/v1/url/"
            if ind_type == "url"
            else "https://urlhaus-api.abuse.ch/v1/host/"
        )
        form_key = "url" if ind_type == "url" else "host"
        try:
            async with httpx.AsyncClient(timeout=self._timeout) as client:
                res = await client.post(endpoint, data={form_key: indicator})
                res.raise_for_status()
                body = res.json()
            if body.get("query_status") == "ok":
                threat = str(body.get("threat") or "malware/phishing")
                return True, f"Listed in URLhaus (abuse.ch) as active threat: {threat}."
        except Exception:
            pass
        return False, ""

    async def _query_shodan_internetdb(self, ip: str) -> tuple[bool, str]:
        """Query Shodan InternetDB API (free, no API key required, HTTPS)."""
        try:
            async with httpx.AsyncClient(timeout=self._timeout) as client:
                res = await client.get(f"https://internetdb.shodan.io/{ip}")
                if res.status_code != 200:
                    return False, ""
                body = res.json()
            vulns = body.get("vulns") or []
            tags = body.get("tags") or []
            if vulns or any(t in ("compromised", "malware", "tor", "vpn") for t in tags):
                return (
                    True,
                    f"Shodan InternetDB flagged IP (tags={tags[:4]}, known CVEs={len(vulns)}).",
                )
        except Exception:
            pass
        return False, ""
