"""PostgreSQL-aligned Fraud Knowledge Graph (no separate graph DB required).

Models explicit 5-hop explainable relationships:
Suspicious phrase -> Behavioural signal -> Psychological tactic -> Scam category -> Safety action
"""

from __future__ import annotations

from app.schemas.common import ThreatDomain
from app.schemas.rag import (
    KnowledgeGraphChain,
    KnowledgeGraphEdge,
    KnowledgeGraphNode,
)


class FraudKnowledgeGraph:
    """Relational node/edge knowledge graph mirroring `fraud_kg_nodes` & `fraud_kg_edges`."""

    def __init__(self) -> None:
        self._nodes: dict[tuple[str, str], KnowledgeGraphNode] = {}
        self._edges: list[KnowledgeGraphEdge] = []
        self._chains: list[KnowledgeGraphChain] = []
        self._seed_default_chains()

    def add_chain(self, chain: KnowledgeGraphChain) -> None:
        """Insert a 5-node fraud intelligence chain (zero-retraining update)."""
        if any(
            c.tactic_code == chain.tactic_code
            and c.suspicious_phrase.lower() == chain.suspicious_phrase.lower()
            for c in self._chains
        ):
            return

        self._chains.append(chain)
        phrase_key = f"phrase:{chain.tactic_code}:{chain.suspicious_phrase.lower()[:40]}"
        signal_key = f"signal:{chain.tactic_code}"
        tactic_key = f"tactic:{chain.psychological_tactic.lower()}"
        cat_key = f"category:{chain.scam_category}"
        action_key = f"action:{chain.tactic_code}"

        nodes = [
            KnowledgeGraphNode(
                node_type="suspicious_phrase",
                canonical_key=phrase_key,
                label=chain.suspicious_phrase,
            ),
            KnowledgeGraphNode(
                node_type="behavioural_signal",
                canonical_key=signal_key,
                label=chain.behavioural_signal,
            ),
            KnowledgeGraphNode(
                node_type="psychological_tactic",
                canonical_key=tactic_key,
                label=chain.psychological_tactic,
            ),
            KnowledgeGraphNode(
                node_type="scam_category",
                canonical_key=cat_key,
                label=chain.scam_category,
            ),
            KnowledgeGraphNode(
                node_type="safety_action",
                canonical_key=action_key,
                label=chain.recommended_safety_action,
            ),
        ]
        for node in nodes:
            self._nodes[(node.node_type, node.canonical_key)] = node

        self._edges.extend(
            [
                KnowledgeGraphEdge(
                    from_key=phrase_key,
                    to_key=signal_key,
                    relation_type="INDICATES_SIGNAL",
                ),
                KnowledgeGraphEdge(
                    from_key=signal_key,
                    to_key=tactic_key,
                    relation_type="USES_TACTIC",
                ),
                KnowledgeGraphEdge(
                    from_key=tactic_key,
                    to_key=cat_key,
                    relation_type="BELONGS_TO_CATEGORY",
                ),
                KnowledgeGraphEdge(
                    from_key=cat_key,
                    to_key=action_key,
                    relation_type="RECOMMENDS_ACTION",
                ),
            ]
        )

    def _seed_default_chains(self) -> None:
        defaults = [
            KnowledgeGraphChain(
                tactic_code="BANK_IMPERSONATION_OTP",
                suspicious_phrase="Share the 6-digit OTP to unblock your account",
                behavioural_signal="Credential & OTP harvesting under account freeze pretext",
                psychological_tactic="Fear and Intimidation",
                scam_category="financial_scam",
                recommended_safety_action=(
                    "Never share OTP, CVV, or PIN. Verify independently via your bank's "
                    "official app or helpline; call 1930 (India) if money was lost."
                ),
            ),
            KnowledgeGraphChain(
                tactic_code="UPI_COLLECT_QR_FRAUD",
                suspicious_phrase="Scan QR / enter UPI PIN to receive refund or cashback",
                behavioural_signal="Reverse-UPI payment authorization trap",
                psychological_tactic="Pretext and Trust",
                scam_category="financial_scam",
                recommended_safety_action=(
                    "You never enter a UPI PIN or scan a QR code to receive money. "
                    "Decline the collect request immediately."
                ),
            ),
            KnowledgeGraphChain(
                tactic_code="REMOTE_ACCESS_APP_TRAP",
                suspicious_phrase="Install AnyDesk / TeamViewer to process refund",
                behavioural_signal="Remote device takeover attempt",
                psychological_tactic="Pretext and Trust",
                scam_category="financial_scam",
                recommended_safety_action=(
                    "Never install remote screen-sharing apps for bank or customer support."
                ),
            ),
            KnowledgeGraphChain(
                tactic_code="FAKE_JOB_PREPAID_TASK",
                suspicious_phrase="Pay registration fee or complete prepaid VIP task to withdraw",
                behavioural_signal="Advance-fee employment task escalation",
                psychological_tactic="Phantom Riches",
                scam_category="financial_scam",
                recommended_safety_action=(
                    "Stop paying upfront deposits; legitimate employers never charge fees "
                    "to release earned salary."
                ),
            ),
            KnowledgeGraphChain(
                tactic_code="INVESTMENT_GUARANTEED_RETURN",
                suspicious_phrase="Guaranteed daily returns / pay tax to withdraw profit",
                behavioural_signal="Fraudulent high-yield investment & withdrawal-tax trap",
                psychological_tactic="Phantom Riches",
                scam_category="financial_scam",
                recommended_safety_action=(
                    "Do not transfer additional withdrawal fees or taxes; verify investment "
                    "entities with SEBI / national financial regulators."
                ),
            ),
            KnowledgeGraphChain(
                tactic_code="ACCELERATED_INTIMACY_GROOMING",
                suspicious_phrase="I've never trusted anyone like this / destiny brought us",
                behavioural_signal="Rapid emotional bonding & love-bombing",
                psychological_tactic="Liking",
                scam_category="honey_trap",
                recommended_safety_action=(
                    "Slow down and verify identity independently before sharing money or "
                    "private media (affection alone is not proof of fraud)."
                ),
            ),
            KnowledgeGraphChain(
                tactic_code="SUSPICIOUS_SECRECY_REQUEST",
                suspicious_phrase="Keep our plan strictly between us",
                behavioural_signal="Secrecy & social-support isolation",
                psychological_tactic="Evoking Social Norms",
                scam_category="honey_trap",
                recommended_safety_action=(
                    "Discuss unexpected requests for secrecy or money with a trusted friend "
                    "or family member before acting."
                ),
            ),
            KnowledgeGraphChain(
                tactic_code="FABRICATED_EMERGENCY_MONEY",
                suspicious_phrase="Stuck at customs / urgent hospital bill, send wire or crypto",
                behavioural_signal="Crisis-driven relationship financial exploitation",
                psychological_tactic="Urgency and Scarcity",
                scam_category="honey_trap",
                recommended_safety_action=(
                    "Do not send money, UPI, gift cards, or crypto to an online-only contact."
                ),
            ),
            KnowledgeGraphChain(
                tactic_code="INTIMATE_MEDIA_BLACKMAIL",
                suspicious_phrase="Pay now or I will leak your recorded video call to family",
                behavioural_signal="Intimate-content sextortion & reputational coercion",
                psychological_tactic="Fear and Intimidation",
                scam_category="sextortion",
                recommended_safety_action=(
                    "Do NOT pay—paying rarely stops blackmail. Preserve screenshots, lock "
                    "social privacy, block the sender, and report to cybercrime authorities."
                ),
            ),
            KnowledgeGraphChain(
                tactic_code="PRESCAM_AUTHORITY",
                suspicious_phrase="CBI officer / digital arrest warrant—stay on video call",
                behavioural_signal="Law-enforcement impersonation & coercive isolation",
                psychological_tactic="Authority",
                scam_category="psychological_manipulation",
                recommended_safety_action=(
                    "Law enforcement never conducts 'digital arrests' or demands transfers "
                    "over video calls. Hang up and call official police/1930 directly."
                ),
            ),
        ]
        for chain in defaults:
            self.add_chain(chain)

    def query_chains(
        self,
        *,
        tactic_codes: list[str] | None = None,
        scam_category: ThreatDomain | None = None,
        observed_quotes_by_tactic: dict[str, str] | None = None,
    ) -> list[KnowledgeGraphChain]:
        """Traverse graph chains matching detected tactics or scam category."""
        quotes = observed_quotes_by_tactic or {}
        results: list[KnowledgeGraphChain] = []
        for chain in self._chains:
            if tactic_codes is not None and chain.tactic_code not in tactic_codes:
                continue
            if scam_category is not None and chain.scam_category != scam_category:
                continue
            # Substitute the actual observed phrase from the conversation when available
            phrase = quotes.get(chain.tactic_code, chain.suspicious_phrase)
            results.append(chain.model_copy(update={"suspicious_phrase": phrase}))
        return results

    @property
    def node_count(self) -> int:
        return len(self._nodes)

    @property
    def edge_count(self) -> int:
        return len(self._edges)
