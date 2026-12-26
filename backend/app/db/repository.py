"""Repository protocol and user-isolated InMemoryRepository for SENTINEL.

Every user-owned method explicitly requires `user_id` and enforces ownership
matching the PostgreSQL RLS policies defined in migrations/002_rls_policies.sql.
"""

from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import PurePosixPath
from typing import Protocol
from uuid import UUID, uuid4

from fastapi import Depends, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.ai.pii_redactor import redact_pii
from app.ai.preprocessor import preprocess_text
from app.core.config import Settings, get_settings
from app.core.encryption import decrypt_field, encrypt_field
from app.core.exceptions import SentinelAPIError
from app.schemas.alert import AlertItem
from app.schemas.common import AlertStatus, Severity, ThreatDomain
from app.schemas.conversation import (
    ConversationCreate,
    ConversationDetail,
    ConversationSummary,
    MessageCreate,
    MessageItem,
    RiskAssessmentResult,
)
from app.schemas.dashboard import DashboardStats, SeverityBreakdown
from app.schemas.evidence import EvidenceItem, EvidenceUploadURLRequest
from app.schemas.playbook import PlaybookIngestChunk, PlaybookItem
from app.schemas.profile import UserProfileItem, UserProfileUpdate


class SentinelRepository(Protocol):
    """Persistence contract implemented by InMemoryRepository and SupabaseRepository."""

    def ping_health(self) -> bool: ...

    def get_profile(
        self, user_id: UUID, *, role: str = "user"
    ) -> UserProfileItem: ...

    def update_profile(
        self, user_id: UUID, payload: UserProfileUpdate
    ) -> UserProfileItem: ...

    def create_conversation(
        self, user_id: UUID, payload: ConversationCreate
    ) -> ConversationDetail: ...

    def list_conversations(
        self,
        user_id: UUID,
        limit: int = 20,
        offset: int = 0,
        min_severity: Severity | None = None,
    ) -> list[ConversationSummary]: ...

    def count_conversations(
        self,
        user_id: UUID,
        min_severity: Severity | None = None,
    ) -> int: ...

    def get_conversation(self, user_id: UUID, conversation_id: UUID) -> ConversationDetail: ...

    def delete_conversation(self, user_id: UUID, conversation_id: UUID) -> None: ...

    def append_messages(
        self,
        user_id: UUID,
        conversation_id: UUID,
        messages: list[MessageCreate],
    ) -> list[MessageItem]: ...

    def list_messages(
        self,
        user_id: UUID,
        conversation_id: UUID,
        *,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[MessageItem], int]: ...

    def save_assessment(
        self,
        user_id: UUID,
        conversation_id: UUID,
        assessment: RiskAssessmentResult,
    ) -> RiskAssessmentResult: ...

    def get_assessment(
        self, user_id: UUID, assessment_id: UUID
    ) -> RiskAssessmentResult: ...

    def list_assessments(
        self, user_id: UUID, conversation_id: UUID
    ) -> list[RiskAssessmentResult]: ...

    def list_history(
        self, user_id: UUID, *, limit: int = 20, offset: int = 0
    ) -> tuple[list[RiskAssessmentResult], int]: ...

    def get_dashboard_stats(self, user_id: UUID) -> DashboardStats: ...

    def list_alerts(
        self,
        user_id: UUID,
        status_filter: AlertStatus | None = None,
    ) -> list[AlertItem]: ...

    def create_alert(self, user_id: UUID, alert: AlertItem) -> AlertItem: ...

    def update_alert_status(
        self, user_id: UUID, alert_id: UUID, new_status: AlertStatus
    ) -> AlertItem: ...

    def register_evidence(
        self, user_id: UUID, payload: EvidenceUploadURLRequest
    ) -> EvidenceItem: ...

    def list_playbooks(self, domain: ThreatDomain | None = None) -> list[PlaybookItem]: ...

    def upsert_playbooks(self, chunks: list[PlaybookIngestChunk]) -> int: ...


@dataclass
class _StoredConversation:
    id: UUID
    user_id: UUID
    title: str
    source_channel: str
    status: str
    latest_risk_score: int
    latest_severity: Severity
    created_at: datetime
    updated_at: datetime
    messages: list[MessageItem] = field(default_factory=list)
    assessments: list[RiskAssessmentResult] = field(default_factory=list)


_SEVERITY_RANK: dict[Severity, int] = {
    "LOW": 0,
    "MODERATE": 1,
    "HIGH": 2,
    "CRITICAL": 3,
}


def _seed_default_playbooks() -> dict[tuple[str, str], PlaybookItem]:
    now = datetime.now(UTC)
    seeds: list[tuple[ThreatDomain, str, str, str, str]] = [
        (
            "financial_scam",
            "BANK_IMPERSONATION_OTP",
            "Bank / KYC Impersonation & OTP Harvesting",
            (
                "Impersonator claims to be from a bank or KYC desk warning an account will be "
                "blocked unless an OTP, PIN, or remote-access app is shared."
            ),
            (
                "Never share an OTP, PIN, or CVV. Verify only via your bank's official app "
                "or helpline."
            ),
        ),
        (
            "financial_scam",
            "UPI_COLLECT_QR_FRAUD",
            "UPI Collect Request & QR Code Refund Scam",
            (
                "Scammer instructs the victim to scan a QR code or approve a UPI collect "
                "request and enter a UPI PIN to receive funds."
            ),
            "You never enter a UPI PIN to receive money. Decline the collect request immediately.",
        ),
        (
            "honey_trap",
            "ACCELERATED_INTIMACY_GROOMING",
            "Love-Bombing & Accelerated Intimacy",
            (
                "Unusually rapid affection and emotional dependency from an unverified "
                "online stranger."
            ),
            (
                "Slow down personal sharing and avoid sending private photos or money to "
                "unverified contacts."
            ),
        ),
        (
            "sextortion",
            "INTIMATE_MEDIA_BLACKMAIL",
            "Sextortion & Threat to Leak Private Material",
            (
                "Perpetrator threatens to share private or fabricated intimate media with "
                "contacts unless money is paid."
            ),
            (
                "Do not pay. Preserve screenshots of threats and payment accounts, block, "
                "and report to cybercrime authorities."
            ),
        ),
        (
            "psychological_manipulation",
            "ARTIFICIAL_URGENCY_SCARCITY",
            "Artificial Urgency, Deadlines & Scarcity Pressure",
            (
                "Creates intense time pressure to bypass critical thinking and force "
                "immediate compliance."
            ),
            "Pause whenever someone demands instant action and verify independently.",
        ),
    ]
    result: dict[tuple[str, str], PlaybookItem] = {}
    for domain, code, title, content, guidance in seeds:
        result[(code, "v1")] = PlaybookItem(
            id=uuid4(),
            domain=domain,
            tactic_code=code,
            title=title,
            content=content,
            guidance=guidance,
            version="v1",
            updated_at=now,
        )
    return result


class InMemoryRepository:
    """Thread-safe-enough single-process store mirroring Supabase RLS semantics for dev/tests."""

    def __init__(self, encryption_key: str = "") -> None:
        self._encryption_key = encryption_key
        self._profiles: dict[UUID, UserProfileItem] = {}
        self._conversations: dict[UUID, _StoredConversation] = {}
        self._alerts: dict[UUID, tuple[UUID, AlertItem]] = {}
        self._evidence: dict[UUID, tuple[UUID, EvidenceItem]] = {}
        self._playbooks: dict[tuple[str, str], PlaybookItem] = _seed_default_playbooks()

    def _decrypt_message(self, item: MessageItem) -> MessageItem:
        if not self._encryption_key:
            return item
        return item.model_copy(
            update={"content_redacted": decrypt_field(item.content_redacted, self._encryption_key)}
        )

    def ping_health(self) -> bool:
        return True

    def get_profile(self, user_id: UUID, *, role: str = "user") -> UserProfileItem:
        existing = self._profiles.get(user_id)
        if existing is not None:
            return existing
        now = datetime.now(UTC)
        profile = UserProfileItem(
            id=user_id,
            role="analyst_admin" if role == "analyst_admin" else "user",
            created_at=now,
            updated_at=now,
        )
        self._profiles[user_id] = profile
        return profile

    def update_profile(self, user_id: UUID, payload: UserProfileUpdate) -> UserProfileItem:
        current = self.get_profile(user_id)
        updates: dict[str, object] = {"updated_at": datetime.now(UTC)}
        if payload.retention_days is not None:
            updates["retention_days"] = payload.retention_days
        if payload.ephemeral_default is not None:
            updates["ephemeral_default"] = payload.ephemeral_default
        if payload.alert_preferences is not None:
            updates["alert_preferences"] = payload.alert_preferences
        updated = current.model_copy(update=updates)
        self._profiles[user_id] = updated
        return updated

    def _require_owned_conversation(
        self, user_id: UUID, conversation_id: UUID
    ) -> _StoredConversation:
        conv = self._conversations.get(conversation_id)
        if conv is None or conv.user_id != user_id:
            raise SentinelAPIError(
                code="CONVERSATION_NOT_FOUND",
                message="Conversation not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return conv

    def create_conversation(
        self, user_id: UUID, payload: ConversationCreate
    ) -> ConversationDetail:
        now = datetime.now(UTC)
        conv_id = uuid4()
        stored = _StoredConversation(
            id=conv_id,
            user_id=user_id,
            title=payload.title,
            source_channel=payload.source_channel,
            status="active",
            latest_risk_score=0,
            latest_severity="LOW",
            created_at=now,
            updated_at=now,
        )
        self._conversations[conv_id] = stored
        if payload.messages:
            self.append_messages(user_id, conv_id, payload.messages)
        return self.get_conversation(user_id, conv_id)

    def list_conversations(
        self,
        user_id: UUID,
        limit: int = 20,
        offset: int = 0,
        min_severity: Severity | None = None,
    ) -> list[ConversationSummary]:
        min_rank = _SEVERITY_RANK[min_severity] if min_severity else 0
        owned = [
            c
            for c in self._conversations.values()
            if c.user_id == user_id and _SEVERITY_RANK[c.latest_severity] >= min_rank
        ]
        owned.sort(key=lambda c: c.updated_at, reverse=True)
        return [
            ConversationSummary(
                id=c.id,
                title=c.title,
                source_channel=c.source_channel,  # type: ignore[arg-type]
                status=c.status,  # type: ignore[arg-type]
                latest_risk_score=c.latest_risk_score,
                latest_severity=c.latest_severity,
                message_count=len(c.messages),
                created_at=c.created_at,
                updated_at=c.updated_at,
            )
            for c in owned[offset : offset + limit]
        ]

    def count_conversations(
        self,
        user_id: UUID,
        min_severity: Severity | None = None,
    ) -> int:
        min_rank = _SEVERITY_RANK[min_severity] if min_severity else 0
        return sum(
            1
            for c in self._conversations.values()
            if c.user_id == user_id and _SEVERITY_RANK[c.latest_severity] >= min_rank
        )

    def get_conversation(self, user_id: UUID, conversation_id: UUID) -> ConversationDetail:
        c = self._require_owned_conversation(user_id, conversation_id)
        latest = c.assessments[-1] if c.assessments else None
        return ConversationDetail(
            id=c.id,
            title=c.title,
            source_channel=c.source_channel,  # type: ignore[arg-type]
            status=c.status,  # type: ignore[arg-type]
            latest_risk_score=c.latest_risk_score,
            latest_severity=c.latest_severity,
            message_count=len(c.messages),
            created_at=c.created_at,
            updated_at=c.updated_at,
            messages=[self._decrypt_message(m) for m in c.messages],
            latest_assessment=latest,
        )

    def delete_conversation(self, user_id: UUID, conversation_id: UUID) -> None:
        self._require_owned_conversation(user_id, conversation_id)
        del self._conversations[conversation_id]
        alert_ids = [
            aid for aid, (_, a) in self._alerts.items() if a.conversation_id == conversation_id
        ]
        for aid in alert_ids:
            del self._alerts[aid]
        evidence_ids = [
            eid for eid, (_, e) in self._evidence.items() if e.conversation_id == conversation_id
        ]
        for eid in evidence_ids:
            del self._evidence[eid]

    def append_messages(
        self,
        user_id: UUID,
        conversation_id: UUID,
        messages: list[MessageCreate],
    ) -> list[MessageItem]:
        c = self._require_owned_conversation(user_id, conversation_id)
        now = datetime.now(UTC)
        next_seq = len(c.messages) + 1
        created: list[MessageItem] = []
        for msg in messages:
            pre = preprocess_text(msg.content)
            redacted = redact_pii(pre.normalized)
            stored_text = encrypt_field(redacted.redacted_text, self._encryption_key)
            stored_item = MessageItem(
                id=uuid4(),
                conversation_id=conversation_id,
                sequence_no=next_seq,
                sender_role=msg.sender_role,
                content_redacted=stored_text,
                language_hint=pre.language_hint,
                sent_at=msg.sent_at,
                created_at=now,
            )
            c.messages.append(stored_item)
            created.append(self._decrypt_message(stored_item))
            next_seq += 1
        c.updated_at = now
        return created

    def list_messages(
        self,
        user_id: UUID,
        conversation_id: UUID,
        *,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[MessageItem], int]:
        c = self._require_owned_conversation(user_id, conversation_id)
        total = len(c.messages)
        return [self._decrypt_message(m) for m in c.messages[offset : offset + limit]], total

    def save_assessment(
        self,
        user_id: UUID,
        conversation_id: UUID,
        assessment: RiskAssessmentResult,
    ) -> RiskAssessmentResult:
        c = self._require_owned_conversation(user_id, conversation_id)
        c.assessments.append(assessment)
        c.latest_risk_score = assessment.overall_score
        c.latest_severity = assessment.severity
        c.updated_at = datetime.now(UTC)
        return assessment

    def get_assessment(self, user_id: UUID, assessment_id: UUID) -> RiskAssessmentResult:
        for conv in self._conversations.values():
            if conv.user_id != user_id:
                continue
            for assessment in conv.assessments:
                if assessment.assessment_id == assessment_id:
                    return assessment
        raise SentinelAPIError(
            code="ANALYSIS_NOT_FOUND",
            message="Analysis record not found.",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    def list_assessments(
        self, user_id: UUID, conversation_id: UUID
    ) -> list[RiskAssessmentResult]:
        c = self._require_owned_conversation(user_id, conversation_id)
        return list(c.assessments)

    def list_history(
        self, user_id: UUID, *, limit: int = 20, offset: int = 0
    ) -> tuple[list[RiskAssessmentResult], int]:
        all_items: list[RiskAssessmentResult] = []
        for conv in self._conversations.values():
            if conv.user_id == user_id:
                all_items.extend(conv.assessments)
        all_items.sort(key=lambda a: a.created_at, reverse=True)
        return all_items[offset : offset + limit], len(all_items)

    def get_dashboard_stats(self, user_id: UUID) -> DashboardStats:
        from app.schemas.conversation import DomainScores

        owned = [c for c in self._conversations.values() if c.user_id == user_id]
        all_assessments: list[RiskAssessmentResult] = [
            a for c in owned for a in c.assessments
        ]
        breakdown = SeverityBreakdown(
            LOW=sum(1 for c in owned if c.latest_severity == "LOW"),
            MODERATE=sum(1 for c in owned if c.latest_severity == "MODERATE"),
            HIGH=sum(1 for c in owned if c.latest_severity == "HIGH"),
            CRITICAL=sum(1 for c in owned if c.latest_severity == "CRITICAL"),
        )
        if all_assessments:
            n = len(all_assessments)
            avg = DomainScores(
                financial_scam=round(
                    sum(a.domain_scores.financial_scam for a in all_assessments) / n
                ),
                honey_trap=round(
                    sum(a.domain_scores.honey_trap for a in all_assessments) / n
                ),
                sextortion=round(
                    sum(a.domain_scores.sextortion for a in all_assessments) / n
                ),
                psychological_manipulation=round(
                    sum(a.domain_scores.psychological_manipulation for a in all_assessments) / n
                ),
            )
            latest_scan = max(a.created_at for a in all_assessments)
        else:
            avg = DomainScores()
            latest_scan = None

        open_alerts = sum(
            1 for owner_id, a in self._alerts.values() if owner_id == user_id and a.status == "open"
        )
        return DashboardStats(
            total_conversations=len(owned),
            total_messages=sum(len(c.messages) for c in owned),
            total_analyses=len(all_assessments),
            open_alerts=open_alerts,
            high_risk_conversations=breakdown.HIGH + breakdown.CRITICAL,
            severity_breakdown=breakdown,
            domain_averages=avg,
            latest_scan_at=latest_scan,
        )

    def list_alerts(
        self,
        user_id: UUID,
        status_filter: AlertStatus | None = None,
    ) -> list[AlertItem]:
        items = [
            alert
            for owner_id, alert in self._alerts.values()
            if owner_id == user_id and (status_filter is None or alert.status == status_filter)
        ]
        items.sort(key=lambda a: a.created_at, reverse=True)
        return items

    def create_alert(self, user_id: UUID, alert: AlertItem) -> AlertItem:
        self._alerts[alert.id] = (user_id, alert)
        return alert

    def update_alert_status(
        self, user_id: UUID, alert_id: UUID, new_status: AlertStatus
    ) -> AlertItem:
        entry = self._alerts.get(alert_id)
        if entry is None or entry[0] != user_id:
            raise SentinelAPIError(
                code="ALERT_NOT_FOUND",
                message="Alert not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        existing = entry[1]
        resolved_at = datetime.now(UTC) if new_status in ("acknowledged", "dismissed") else None
        updated = existing.model_copy(update={"status": new_status, "resolved_at": resolved_at})
        self._alerts[alert_id] = (user_id, updated)
        return updated

    def register_evidence(
        self, user_id: UUID, payload: EvidenceUploadURLRequest
    ) -> EvidenceItem:
        self._require_owned_conversation(user_id, payload.conversation_id)
        safe_name = PurePosixPath(payload.filename).name
        if not safe_name or safe_name in (".", ".."):
            raise SentinelAPIError(
                code="INVALID_FILENAME",
                message="Invalid evidence filename.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        evidence_id = uuid4()
        storage_path = f"{user_id}/{payload.conversation_id}/{evidence_id}_{safe_name}"
        item = EvidenceItem(
            id=evidence_id,
            conversation_id=payload.conversation_id,
            storage_path=storage_path,
            mime_type=payload.mime_type,
            size_bytes=payload.size_bytes,
            sha256_hash=payload.sha256_hash.lower(),
            created_at=datetime.now(UTC),
        )
        self._evidence[evidence_id] = (user_id, item)
        return item

    def list_playbooks(self, domain: ThreatDomain | None = None) -> list[PlaybookItem]:
        items = [
            pb for pb in self._playbooks.values() if domain is None or pb.domain == domain
        ]
        items.sort(key=lambda pb: (pb.domain, pb.tactic_code))
        return items

    def upsert_playbooks(self, chunks: list[PlaybookIngestChunk]) -> int:
        now = datetime.now(UTC)
        for chunk in chunks:
            key = (chunk.tactic_code, chunk.version)
            existing = self._playbooks.get(key)
            self._playbooks[key] = PlaybookItem(
                id=existing.id if existing else uuid4(),
                domain=chunk.domain,
                tactic_code=chunk.tactic_code,
                title=chunk.title,
                content=chunk.content,
                guidance=chunk.guidance,
                version=chunk.version,
                updated_at=now,
            )
        return len(chunks)

    def reset(self) -> None:
        self._profiles.clear()
        self._conversations.clear()
        self._alerts.clear()
        self._evidence.clear()
        self._playbooks = _seed_default_playbooks()


_default_repo = InMemoryRepository()
_optional_bearer = HTTPBearer(auto_error=False)


def get_in_memory_repository() -> InMemoryRepository:
    """Return the singleton InMemoryRepository (used in tests and local dev)."""
    return _default_repo


def get_ws_repository(
    settings: Settings = Depends(get_settings),
) -> SentinelRepository:
    """WebSocket-safe repository dependency (does not depend on HTTP Authorization header)."""
    if settings.data_backend == "supabase":
        from app.db.supabase_repository import SupabaseRepository

        return SupabaseRepository(settings, user_jwt=None)
    return _default_repo


def get_repository(
    settings: Settings = Depends(get_settings),
    credentials: HTTPAuthorizationCredentials | None = Depends(_optional_bearer),
) -> SentinelRepository:
    """Return SupabaseRepository in production or InMemoryRepository in memory mode."""
    if settings.data_backend == "supabase":
        from app.db.supabase_repository import SupabaseRepository

        token = credentials.credentials if credentials else None
        return SupabaseRepository(settings, user_jwt=token)
    return _default_repo
