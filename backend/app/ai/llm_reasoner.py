"""Stage 4: Schema-bound LLM reasoner with multi-provider support and strict validation."""

import json
import re
from typing import Protocol

import httpx
from pydantic import BaseModel, Field

from app.ai.heuristics import HeuristicHit
from app.ai.prompts.system_prompt import SYSTEM_PROMPT, build_reasoning_user_prompt
from app.ai.rag_retriever import RetrievedPlaybook
from app.core.config import Settings
from app.schemas.common import ThreatDomain
from app.schemas.conversation import DomainScores

DEFAULT_UNCERTAINTY_NOTE = (
    "SENTINEL evaluates behavioural patterns in the provided text and cannot determine "
    "intent with certainty or confirm criminal wrongdoing."
)

# Guardrail patterns that rewrite overly certain accusatory statements into pattern language.
_ACCUSATORY_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    (
        re.compile(
            r"\b(?:this person |the sender |they |he |she )?"
            r"is\s+(?:definitely|certainly|clearly|100%\s*)\s+"
            r"a\s+(?:scammer|fraudster|criminal|con\s*artist|blackmailer|perpetrator)\b",
            re.IGNORECASE,
        ),
        "shows patterns commonly associated with fraud or manipulation",
    ),
    (
        re.compile(
            r"\b(?:confirmed|proven|definite)\s+(?:scammer|fraudster|criminal|blackmailer)\b",
            re.IGNORECASE,
        ),
        "pattern consistent with elevated fraud risk",
    ),
    (
        re.compile(
            r"\b(?:is|are)\s+a\s+(?:criminal|scammer|fraudster|blackmailer)\b",
            re.IGNORECASE,
        ),
        "may exhibit patterns associated with fraud or coercion",
    ),
)


def ensure_non_accusatory(text: str) -> str:
    """Soften any definitive criminal-certainty claims into probabilistic pattern phrasing."""
    sanitized = text.strip()
    for pattern, replacement in _ACCUSATORY_PATTERNS:
        sanitized = pattern.sub(replacement, sanitized)
    return sanitized


class LLMEvidenceAnnotation(BaseModel):
    """Per-message quoted evidence returned by Stage 4 reasoning."""

    sequence_no: int = Field(..., ge=1)
    quoted_phrase: str = Field(..., min_length=1, max_length=500)
    tactic: str = Field(..., min_length=1, max_length=120)
    explanation: str = Field(..., min_length=4, max_length=600)


class LLMReasoningOutput(BaseModel):
    """Strict schema enforced on Stage 4 LLM outputs."""

    domain_scores: DomainScores
    summary_explanation: str = Field(..., min_length=10, max_length=1200)
    recommended_actions: list[str] = Field(default_factory=list, max_length=8)
    evidence_annotations: list[LLMEvidenceAnnotation] = Field(default_factory=list, max_length=20)
    uncertainty_note: str = Field(default=DEFAULT_UNCERTAINTY_NOTE, max_length=600)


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

        annotations: list[LLMEvidenceAnnotation] = [
            LLMEvidenceAnnotation(
                sequence_no=max(1, hit.sequence_no),
                quoted_phrase=hit.evidence_quote[:480],
                tactic=hit.tactic_code.replace("_", " ").title(),
                explanation=ensure_non_accusatory(hit.explanation)[:580],
            )
            for hit in hits[:12]
        ]

        if hits:
            codes = ", ".join(dict.fromkeys(h.tactic_code for h in hits[:3]))
            rag_note = (
                f" Matched reference playbook(s): {', '.join(pb.title for pb in playbooks[:2])}."
                if playbooks
                else ""
            )
            summary = (
                f"Observed behavioural indicators ({codes}) across {len(redacted_lines)} "
                f"analyzed message(s) that may suggest elevated fraud or manipulation risk."
                f"{rag_note}"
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
            summary_explanation=ensure_non_accusatory(summary),
            recommended_actions=actions,
            evidence_annotations=annotations,
            uncertainty_note=DEFAULT_UNCERTAINTY_NOTE,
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
        validated = LLMReasoningOutput.model_validate_json(cleaned)
        return validated.model_copy(
            update={
                "summary_explanation": ensure_non_accusatory(validated.summary_explanation),
                "uncertainty_note": ensure_non_accusatory(
                    validated.uncertainty_note or DEFAULT_UNCERTAINTY_NOTE
                ),
            }
        )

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
