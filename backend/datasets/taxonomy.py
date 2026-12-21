"""Annotation taxonomy, public dataset license registry, and research-access policy."""

from dataclasses import dataclass
from typing import Literal

PrimaryCategory = Literal[
    "financial_scam",
    "honey_trap",
    "sextortion",
    "psychological_manipulation",
    "benign",
]

PRESCAM_TACTICS: tuple[str, ...] = (
    "Authority",
    "Phantom Riches",
    "Fear and Intimidation",
    "Liking",
    "Urgency and Scarcity",
    "Pretext and Trust",
    "Evoking Social Norms",
    "Consistency",
    "Social Proof",
)

PRIMARY_CATEGORIES: tuple[PrimaryCategory, ...] = (
    "financial_scam",
    "honey_trap",
    "sextortion",
    "psychological_manipulation",
    "benign",
)


@dataclass(frozen=True)
class DatasetSourceSpec:
    """Metadata describing an external or synthetic dataset source."""

    source_id: str
    name: str
    license: str
    access_status: Literal["bundled_synthetic", "public_verified", "research_access_required"]
    notes: str


DATASET_SOURCE_REGISTRY: tuple[DatasetSourceSpec, ...] = (
    DatasetSourceSpec(
        source_id="sentinel_synthetic_v1",
        name="SENTINEL Curated Multi-Turn Synthetic & Hard-Negative Conversations",
        license="MIT (project-authored synthetic data, zero real user PII)",
        access_status="bundled_synthetic",
        notes=(
            "Covers all 4 threat domains, all 9 PreScam psychological techniques, "
            "and benign hard negatives (isolated affection, isolated secrecy, isolated "
            "financial ask, legitimate bank alerts, and user-quoted scam terms)."
        ),
    ),
    DatasetSourceSpec(
        source_id="uci_sms_spam",
        name="UCI SMS Spam Collection",
        license="CC BY 4.0 (https://archive.ics.uci.edu/dataset/228/sms+spam+collection)",
        access_status="public_verified",
        notes=(
            "Publicly available single-turn SMS ham/spam corpus. Suitable for augmenting "
            "financial/phishing baseline negatives after deduplication."
        ),
    ),
    DatasetSourceSpec(
        source_id="enron_email_benign",
        name="Enron Email Dataset (Benign Workplace Subset)",
        license="Public Domain (FERC release)",
        access_status="public_verified",
        notes=(
            "Useful for benign workplace urgency and normal financial discussion negatives "
            "(invoices, meeting deadlines) after PII scrubbing."
        ),
    ),
    DatasetSourceSpec(
        source_id="prescam_research_corpus",
        name="PreScam Psychological Manipulation Research Dataset",
        license="Academic / Research Access Required",
        access_status="research_access_required",
        notes=(
            "NOT bundled and NOT assumed available. Must be requested from the original "
            "research authors with confirmed academic/commercial license compliance before "
            "ingesting into datasets/raw/."
        ),
    ),
    DatasetSourceSpec(
        source_id="romance_scam_research_corpus",
        name="Published Romance-Scam & Sextortion Research Corpora",
        license="Academic / Restricted Access Required",
        access_status="research_access_required",
        notes=(
            "NOT bundled and NOT assumed available. Requires verified institutional ethics "
            "approval and author permission before ingestion."
        ),
    ),
)
