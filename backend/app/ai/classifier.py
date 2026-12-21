"""Stage 2: Multi-domain transformer threat classifiers (Mock + HF Zero-Shot API)."""

import re
from typing import Protocol

import httpx

from app.core.config import Settings
from app.schemas.common import ThreatDomain

_LABEL_TO_DOMAIN: dict[str, ThreatDomain] = {
    "financial scam or payment fraud": "financial_scam",
    "romance scam or honey-trap grooming": "honey_trap",
    "sextortion or intimate blackmail": "sextortion",
    "psychological manipulation or coercion": "psychological_manipulation",
}

_MOCK_DOMAIN_KEYWORDS: dict[ThreatDomain, tuple[str, ...]] = {
    "financial_scam": (
        "otp",
        "upi",
        "kyc",
        "bank",
        "refund",
        "cashback",
        "anydesk",
        "salary",
        "deposit",
        "crypto",
        "profit",
        "investment",
    ),
    "honey_trap": (
        "soulmate",
        "destiny",
        "secret",
        "intimate",
        "airport",
        "customs",
        "lonely",
        "private",
        "video",
    ),
    "sextortion": (
        "leak",
        "nude",
        "naked",
        "recorded",
        "viral",
        "expose",
        "blackmail",
        "family",
        "contacts",
    ),
    "psychological_manipulation": (
        "urgent",
        "immediately",
        "minutes",
        "arrest",
        "police",
        "blocked",
        "frozen",
        "turant",
        "warning",
        "secret",
    ),
}


class ThreatClassifier(Protocol):
    """Async multi-label classifier returning [0, 1] scores per SENTINEL threat domain."""

    async def classify(self, redacted_window_text: str) -> dict[ThreatDomain, float]: ...


class MockThreatClassifier:
    """Deterministic lightweight classifier for offline tests and local development."""

    async def classify(self, redacted_window_text: str) -> dict[ThreatDomain, float]:
        tokens = set(re.findall(r"[a-zA-Z]+", redacted_window_text.lower()))
        scores: dict[ThreatDomain, float] = {}
        for domain, keywords in _MOCK_DOMAIN_KEYWORDS.items():
            matched = sum(1 for kw in keywords if kw in tokens)
            # Saturate smoothly between 0.0 and 0.90
            scores[domain] = round(min(0.90, matched * 0.22), 3)
        return scores


class HFZeroShotClassifier:
    """Calls Hugging Face Inference API zero-shot classification endpoint."""

    def __init__(self, settings: Settings) -> None:
        self._model = settings.hf_classifier_model
        self._token = settings.hf_api_token
        self._timeout = float(settings.llm_timeout_seconds)

    async def classify(self, redacted_window_text: str) -> dict[ThreatDomain, float]:
        if not self._token:
            raise RuntimeError("HF_API_TOKEN is not configured for hf_api classifier mode.")

        url = f"https://api-inference.huggingface.co/models/{self._model}"
        headers = {"Authorization": f"Bearer {self._token}"}
        payload = {
            "inputs": redacted_window_text,
            "parameters": {
                "candidate_labels": list(_LABEL_TO_DOMAIN.keys()),
                "multi_label": True,
            },
        }
        async with httpx.AsyncClient(timeout=self._timeout) as client:
            res = await client.post(url, headers=headers, json=payload)
            res.raise_for_status()
            body = res.json()

        labels = body.get("labels", [])
        raw_scores = body.get("scores", [])
        mapped: dict[ThreatDomain, float] = {
            "financial_scam": 0.0,
            "honey_trap": 0.0,
            "sextortion": 0.0,
            "psychological_manipulation": 0.0,
        }
        for label, score in zip(labels, raw_scores, strict=False):
            domain = _LABEL_TO_DOMAIN.get(str(label))
            if domain is not None:
                mapped[domain] = round(max(0.0, min(1.0, float(score))), 3)
        return mapped


def build_threat_classifier(settings: Settings) -> ThreatClassifier:
    """Factory selecting the configured classifier provider."""
    if settings.hf_provider_mode == "hf_api" and settings.hf_api_token:
        return HFZeroShotClassifier(settings)
    return MockThreatClassifier()
