"""Stage 2: Dense embedding providers (Mock deterministic + Hugging Face Inference API)."""

import hashlib
import math
import re
from typing import Protocol

import httpx

from app.core.config import Settings

_TOKEN_RE = re.compile(r"[a-zA-Z0-9_]+")


class EmbeddingProvider(Protocol):
    """Async interface for generating normalized dense embeddings."""

    dimension: int

    async def embed(self, text: str) -> list[float]: ...


def cosine_similarity(vec_a: list[float], vec_b: list[float]) -> float:
    """Compute cosine similarity between two equal-length vectors."""
    if not vec_a or len(vec_a) != len(vec_b):
        return 0.0
    dot = sum(a * b for a, b in zip(vec_a, vec_b, strict=True))
    norm_a = math.sqrt(sum(a * a for a in vec_a))
    norm_b = math.sqrt(sum(b * b for b in vec_b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return dot / (norm_a * norm_b)


class MockEmbeddingProvider:
    """Deterministic feature-hashing embedder for offline dev and unit tests.

    Maps unigrams and bigrams into a unit-normalized vector so cosine similarity
    meaningfully reflects lexical/topical overlap without external network calls.
    """

    def __init__(self, dimension: int = 384) -> None:
        self.dimension = dimension

    async def embed(self, text: str) -> list[float]:
        vec = [0.0] * self.dimension
        tokens = _TOKEN_RE.findall(text.lower())
        if not tokens:
            return vec

        features: list[str] = list(tokens)
        features.extend(f"{tokens[i]}_{tokens[i + 1]}" for i in range(len(tokens) - 1))

        for feat in features:
            digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
            idx = int.from_bytes(digest[:4], "little") % self.dimension
            sign = 1.0 if (digest[4] & 1) == 0 else -1.0
            vec[idx] += sign

        norm = math.sqrt(sum(v * v for v in vec))
        if norm > 0.0:
            vec = [v / norm for v in vec]
        return vec


class HFInferenceEmbeddingProvider:
    """Calls Hugging Face Inference API feature-extraction endpoint."""

    def __init__(self, settings: Settings) -> None:
        self.dimension = settings.embedding_dimension
        self._model = settings.hf_embedding_model
        self._token = settings.hf_api_token
        self._timeout = float(settings.llm_timeout_seconds)

    async def embed(self, text: str) -> list[float]:
        if not self._token:
            raise RuntimeError("HF_API_TOKEN is not configured for hf_api embedding mode.")

        url = f"https://api-inference.huggingface.co/pipeline/feature-extraction/{self._model}"
        headers = {"Authorization": f"Bearer {self._token}"}
        async with httpx.AsyncClient(timeout=self._timeout) as client:
            res = await client.post(url, headers=headers, json={"inputs": text})
            res.raise_for_status()
            raw = res.json()

        # Feature extraction may return [dim] or [[token_dim...]]
        if isinstance(raw, list) and raw and isinstance(raw[0], list):
            # Mean pool across token dimension
            num_tokens = len(raw)
            dim = len(raw[0])
            pooled = [
                sum(float(token_vec[i]) for token_vec in raw) / num_tokens for i in range(dim)
            ]
            return pooled[: self.dimension]
        if isinstance(raw, list):
            return [float(x) for x in raw[: self.dimension]]
        raise ValueError("Unexpected Hugging Face embedding response shape.")


def build_embedding_provider(settings: Settings) -> EmbeddingProvider:
    """Factory selecting the configured embedding provider."""
    if settings.hf_provider_mode == "hf_api" and settings.hf_api_token:
        return HFInferenceEmbeddingProvider(settings)
    return MockEmbeddingProvider(dimension=settings.embedding_dimension)
