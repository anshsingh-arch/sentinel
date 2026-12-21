"""Stage 4: Schema-bound LLM reasoner with multi-provider support and strict validation."""

import json
from typing import Protocol

import httpx
from pydantic import BaseModel, Field

from app.ai.heuristics import HeuristicHit
from app.ai.prompts.system_prompt import SYSTEM_PROMPT, build_reasoning_user_prompt
from app.ai.rag_retriever import RetrievedPlaybook
from app.core.config import Settings
from app.schemas.common import ThreatDomain
from app.schemas.conversation import DomainScores


class LLMReasoningOutput(BaseModel):
    """Strict schema enforced on Stage 4 LLM outputs."""

    domain_scores: DomainScores
    summary_explanation: str = Field(..., min_length=10, max_length=1200)
    recommended_actions: list[str] = Field(default_factory=list, max_length=8)


class LLMReasoner(Protocol):
    """Async interface for Stage 4 structured LLM reasoning."""

    async def reason(
        self,
        redacted_lines: list[str],
        hits: list[HeuristicHit],
        classifier_scores: dict[ThreatDomain, float],
        playbooks: list[RetrievedPlaybook],
    ) -> LLMReasoningOutput: ...


class MockLLMReasoner:
    """Deterministic structured synthesizer for offline tests and local development."""

    async def reason(
        self,
        redacted_lines: list[str],
        hits: list[HeuristicHit],
        classifier_scores: dict[ThreatDomain, float],
        playbooks: list[RetrievedPlaybook],
    ) -> LLMReasoningOutput:
        scores: dict[ThreatDomain, int] = {
            "financial_scam": int(round(classifier_scores.get("financial_scam", 0.0) * 100)),
            "honey_trap": int(round(classifier_scores.get("honey_trap", 0.0) * 100)),
            "sextortion": int(round(classifier_scores.get("sextortion", 0.0) * 100)),
            "psychological_manipulation": int(
                round(classifier_scores.get("psychological_manipulation", 0.0) * 100)
            ),
        }
        for hit in hits:
            scores[hit.domain] = max(scores[hit.domain], int(round(hit.weight * 100)))

        actions: list[str] = []
        for hit in hits:
            if hit.guidance and hit.guidance not in actions:
                actions.append(hit.guidance)
        for pb in playbooks:
            if pb.guidance and pb.guidance not in actions and len(actions) < 5:
                actions.append(pb.guidance)

        if hits:
            codes = ", ".join(dict.fromkeys(h.tactic_code for h in hits[:3]))
            rag_note = (
                f" Matched reference playbook(s): {', '.join(pb.title for pb in playbooks[:2])}."
                if playbooks
                else ""
            )
            summary = (
                f"Observed high-signal indicators ({codes}) across {len(redacted_lines)} "
                f"analyzed message(s).{rag_note}"
            )
        elif max(scores.values()) >= 35 and playbooks:
            summary = (
                f"Semantic and playbook signals show moderate overlap with "
                f"{playbooks[0].title}; review the conversation carefully before acting."
            )
        else:
            summary = (
                "No strong indicators of financial scam, honey-trap, sextortion, "
                "or psychological manipulation were found in the analyzed window."
            )

        return LLMReasoningOutput(
            domain_scores=DomainScores(**scores),
            summary_explanation=summary,
            recommended_actions=actions,
        )


def _strip_markdown_fences(raw: str) -> str:
    text = raw.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if len(lines) >= 2:
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        text = "\n".join(lines).strip()
    return text


class HTTPXLLMReasoner:
    """Calls OpenAI, Groq, or Gemini APIs with strict JSON schema validation."""

    def __init__(self, settings: Settings) -> None:
        self._provider = settings.llm_provider
        self._api_key = settings.llm_api_key
        self._model = settings.llm_model
        self._timeout = float(settings.llm_timeout_seconds)

    async def reason(
        self,
        redacted_lines: list[str],
        hits: list[HeuristicHit],
        classifier_scores: dict[ThreatDomain, float],
        playbooks: list[RetrievedPlaybook],
    ) -> LLMReasoningOutput:
        if not self._api_key:
            raise RuntimeError(f"LLM_API_KEY is not configured for provider '{self._provider}'.")

        user_prompt = build_reasoning_user_prompt(redacted_lines, hits, playbooks)

        if self._provider == "gemini":
            raw_json = await self._call_gemini(user_prompt)
        elif self._provider in ("openai", "groq"):
            raw_json = await self._call_openai_compatible(user_prompt)
        else:
            raise RuntimeError(f"Unsupported LLM provider: {self._provider}")

        cleaned = _strip_markdown_fences(raw_json)
        # Validate strictly against Pydantic v2 schema; rejects malformed/out-of-range outputs
        return LLMReasoningOutput.model_validate_json(cleaned)

    async def _call_gemini(self, user_prompt: str) -> str:
        url = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            f"{self._model}:generateContent"
        )
        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": self._api_key,
        }
        payload = {
            "systemInstruction": {"parts": [{"text": SYSTEM_PROMPT}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {
                "temperature": 0.1,
                "responseMimeType": "application/json",
            },
        }
        async with httpx.AsyncClient(timeout=self._timeout) as client:
            res = await client.post(url, headers=headers, json=payload)
            res.raise_for_status()
            data = res.json()
        return str(data["candidates"][0]["content"]["parts"][0]["text"])

    async def _call_openai_compatible(self, user_prompt: str) -> str:
        base_url = (
            "https://api.groq.com/openai/v1/chat/completions"
            if self._provider == "groq"
            else "https://api.openai.com/v1/chat/completions"
        )
        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": self._model,
            "temperature": 0.1,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": user_prompt},
            ],
        }
        async with httpx.AsyncClient(timeout=self._timeout) as client:
            res = await client.post(base_url, headers=headers, json=payload)
            res.raise_for_status()
            data = res.json()
        content = data["choices"][0]["message"]["content"]
        return content if isinstance(content, str) else json.dumps(content)


def build_llm_reasoner(settings: Settings) -> LLMReasoner:
    """Factory selecting the configured Stage 4 LLM reasoner."""
    if settings.llm_provider in ("openai", "gemini", "groq") and settings.llm_api_key:
        return HTTPXLLMReasoner(settings)
    return MockLLMReasoner()
