"""Stage 1 facade combining all four modular SENTINEL detectors."""

from app.ai.detectors.base import DetectorRule, HeuristicHit
from app.ai.detectors.financial import detect_financial_fraud
from app.ai.detectors.psychological import detect_psychological_manipulation
from app.ai.detectors.romance_honeytrap import detect_romance_honeytrap
from app.ai.detectors.sextortion import detect_sextortion

__all__ = ["DetectorRule", "HeuristicHit", "evaluate_heuristics"]


def evaluate_heuristics(
    redacted_messages: list[tuple[int, str, str]],
) -> list[HeuristicHit]:
    """Run Modules 1-4 across (sequence_no, sender_role, redacted_text) items."""
    hits: list[HeuristicHit] = []
    hits.extend(detect_financial_fraud(redacted_messages))
    hits.extend(detect_romance_honeytrap(redacted_messages))
    hits.extend(detect_sextortion(redacted_messages))
    hits.extend(detect_psychological_manipulation(redacted_messages))
    return hits
