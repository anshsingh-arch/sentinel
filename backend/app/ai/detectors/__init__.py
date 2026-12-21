"""Modular Phase 5 threat detectors for Financial, Romance/Honey-Trap, Sextortion, and PreScam."""

from app.ai.detectors.base import DetectorRule, HeuristicHit, run_rules
from app.ai.detectors.financial import FINANCIAL_RULES, detect_financial_fraud
from app.ai.detectors.psychological import PRESCAM_RULES, detect_psychological_manipulation
from app.ai.detectors.romance_honeytrap import ROMANCE_HONEYTRAP_RULES, detect_romance_honeytrap
from app.ai.detectors.sextortion import SEXTORTION_RULES, detect_sextortion

__all__ = [
    "DetectorRule",
    "FINANCIAL_RULES",
    "HeuristicHit",
    "PRESCAM_RULES",
    "ROMANCE_HONEYTRAP_RULES",
    "SEXTORTION_RULES",
    "detect_financial_fraud",
    "detect_psychological_manipulation",
    "detect_romance_honeytrap",
    "detect_sextortion",
    "run_rules",
]
