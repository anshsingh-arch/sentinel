"""Live Supabase PostgreSQL, pgvector, and Storage repository adapter.

Enforces a strict two-client security boundary:
- `_user_client` (publishable key + caller Bearer JWT): used for all user-initiated
  reads/writes (`conversations`, `messages`, `alerts` status updates, `playbooks`),
  always subject to PostgreSQL Row Level Security.
- `_system_client` (service_role key, backend-only): used strictly for derived
  system writes (`risk_assessments`, `detected_tactics`, `alerts` creation,
  `evidence_files` registration, `threat_knowledge_chunks` admin ingestion, and
  ticket-verified WebSocket operations where every query explicitly scopes `user_id`).
"""

from datetime import datetime
from pathlib import PurePosixPath
from typing import Any
from uuid import UUID, uuid4

from fastapi import status
from supabase import Client, ClientOptions, create_client

from app.ai.pii_redactor import redact_pii
from app.ai.preprocessor import preprocess_text
from app.core.config import Settings
from app.core.encryption import decrypt_field, encrypt_field
from app.core.exceptions import SentinelAPIError
from app.schemas.alert import AlertItem
from app.schemas.common import AlertStatus, Severity, ThreatDomain
from app.schemas.conversation import (
    ConversationCreate,
    ConversationDetail,
    ConversationSummary,
    DetectedTactic,
    DomainScores,
    MessageCreate,
    MessageItem,
    RiskAssessmentResult,
)
from app.schemas.dashboard import DashboardStats, SeverityBreakdown
from app.schemas.evidence import EvidenceItem, EvidenceUploadURLRequest
from app.schemas.playbook import PlaybookIngestChunk, PlaybookItem
from app.schemas.profile import UserProfileItem, UserProfileUpdate

_SEVERITY_ORDER: list[Severity] = ["LOW", "MODERATE", "HIGH", "CRITICAL"]


class SupabaseRepository:
    """Production persistence adapter backed by Supabase PostgreSQL + pgvector + Storage."""

    def __init__(self, settings: Settings, user_jwt: str | None = None) -> None:
        if not settings.supabase_url:
            raise SentinelAPIError(
                code="SUPABASE_NOT_CONFIGURED",
                message="SUPABASE_URL is required when DATA_BACKEND=supabase.",
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        self._encryption_key = settings.conversation_encryption_key
        self._system_client: Client | None = None
        if settings.supabase_service_role_key:
            self._system_client = create_client(
                settings.supabase_url,
                settings.supabase_service_role_key,
            )

        if user_jwt and settings.supabase_publishable_key:
            self._user_client: Client = create_client(
                settings.supabase_url,
                settings.supabase_publishable_key,
                options=ClientOptions(headers={"Authorization": f"Bearer {user_jwt}"}),
            )
        elif self._system_client is not None:
            # Used for ticket-verified WebSocket sessions where no HTTP Bearer header exists
            self._user_client = self._system_client
        else:
            raise SentinelAPIError(
                code="SUPABASE_NOT_CONFIGURED",
                message="Supabase publishable or service_role key is required.",
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

    def _require_system_client(self) -> Client:
        if self._system_client is None:
            raise SentinelAPIError(
                code="SUPABASE_SYSTEM_KEY_MISSING",
                message="SUPABASE_SERVICE_ROLE_KEY is required for system-level writes.",
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        return self._system_client

    # -------------------------------------------------------------------------
    # Health & User Profile operations (RLS-enforced via _user_client)
    # -------------------------------------------------------------------------
    def ping_health(self) -> bool:
        try:
            client = self._system_client or self._user_client
            client.table("threat_knowledge_chunks").select("id").limit(1).execute()
            return True
        except Exception:
            return False

    def get_profile(self, user_id: UUID, *, role: str = "user") -> UserProfileItem:
        rows = _as_rows(
            self._user_client.table("profiles")
            .select("*")
            .eq("id", str(user_id))
            .limit(1)
            .execute()
            .data
        )
        if not rows:
            raise SentinelAPIError(
                code="PROFILE_NOT_FOUND",
                message="User profile not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        r = rows[0]
        return UserProfileItem(
            id=UUID(str(r["id"])),
            role=r.get("role", "user"),
            retention_days=int(r.get("retention_days", 30)),
            ephemeral_default=bool(r.get("ephemeral_default", False)),
            alert_preferences=dict(r.get("alert_preferences") or {}),
            created_at=datetime.fromisoformat(str(r["created_at"])),
            updated_at=datetime.fromisoformat(str(r["updated_at"])),
        )

    def update_profile(self, user_id: UUID, payload: UserProfileUpdate) -> UserProfileItem:
        updates = payload.model_dump(exclude_none=True)
        if not updates:
            return self.get_profile(user_id)
        rows = _as_rows(
            self._user_client.table("profiles")
            .update(updates)
            .eq("id", str(user_id))
            .execute()
            .data
        )
        if not rows:
            raise SentinelAPIError(
                code="PROFILE_NOT_FOUND",
                message="User profile not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        r = rows[0]
        return UserProfileItem(
            id=UUID(str(r["id"])),
            role=r.get("role", "user"),
            retention_days=int(r.get("retention_days", 30)),
            ephemeral_default=bool(r.get("ephemeral_default", False)),
            alert_preferences=dict(r.get("alert_preferences") or {}),
            created_at=datetime.fromisoformat(str(r["created_at"])),
            updated_at=datetime.fromisoformat(str(r["updated_at"])),
        )

    # -------------------------------------------------------------------------
    # User-scoped operations (RLS-enforced via _user_client)
    # -------------------------------------------------------------------------
    def create_conversation(
        self, user_id: UUID, payload: ConversationCreate
    ) -> ConversationDetail:
        res = (
            self._user_client.table("conversations")
            .insert(
                {
                    "user_id": str(user_id),
                    "title": payload.title,
                    "source_channel": payload.source_channel,
                }
            )
            .execute()
        )
        rows = _as_rows(res.data)
        if not rows:
            raise SentinelAPIError(
                code="DB_INSERT_FAILED",
                message="Failed to create conversation.",
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        conv_id = UUID(str(rows[0]["id"]))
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
        query = (
            self._user_client.table("conversations")
            .select("*")
            .eq("user_id", str(user_id))
            .order("updated_at", desc=True)
            .range(offset, offset + limit - 1)
        )
        if min_severity is not None:
            allowed = _SEVERITY_ORDER[_SEVERITY_ORDER.index(min_severity) :]
            query = query.in_("latest_severity", allowed)
        rows = _as_rows(query.execute().data)
        return [_row_to_summary(row) for row in rows]

    def count_conversations(
        self,
        user_id: UUID,
        min_severity: Severity | None = None,
    ) -> int:
        query = (
            self._user_client.table("conversations")
            .select("id")
            .eq("user_id", str(user_id))
        )
        if min_severity is not None:
            allowed = _SEVERITY_ORDER[_SEVERITY_ORDER.index(min_severity) :]
            query = query.in_("latest_severity", allowed)
        return len(_as_rows(query.execute().data))

    def get_conversation(self, user_id: UUID, conversation_id: UUID) -> ConversationDetail:
        conv_rows = _as_rows(
            self._user_client.table("conversations")
            .select("*")
            .eq("id", str(conversation_id))
            .eq("user_id", str(user_id))
            .limit(1)
            .execute()
            .data
        )
        if not conv_rows:
            raise SentinelAPIError(
                code="CONVERSATION_NOT_FOUND",
                message="Conversation not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        msg_rows = _as_rows(
            self._user_client.table("messages")
            .select("*")
            .eq("conversation_id", str(conversation_id))
            .order("sequence_no", desc=False)
            .execute()
            .data
        )
        messages = [_row_to_message(r, self._encryption_key) for r in msg_rows]
        assessments = self.list_assessments(user_id, conversation_id)
        summary = _row_to_summary(conv_rows[0], message_count=len(messages))
        return ConversationDetail(
            **summary.model_dump(),
            messages=messages,
            latest_assessment=assessments[-1] if assessments else None,
        )

    def delete_conversation(self, user_id: UUID, conversation_id: UUID) -> None:
        self.get_conversation(user_id, conversation_id)
        self._user_client.table("conversations").delete().eq("id", str(conversation_id)).eq(
            "user_id", str(user_id)
        ).execute()

    def append_messages(
        self,
        user_id: UUID,
        conversation_id: UUID,
        messages: list[MessageCreate],
    ) -> list[MessageItem]:
        # Verify ownership; `messages_assign_sequence` trigger assigns race-free sequence_no
        self.get_conversation(user_id, conversation_id)
        records: list[dict[str, Any]] = []
        for msg in messages:
            pre = preprocess_text(msg.content)
            redacted = redact_pii(pre.normalized)
            records.append(
                {
                    "conversation_id": str(conversation_id),
                    "user_id": str(user_id),
                    "sender_role": msg.sender_role,
                    "content_raw": encrypt_field(msg.content, self._encryption_key),
                    "content_redacted": encrypt_field(redacted.redacted_text, self._encryption_key),
                    "language_hint": pre.language_hint,
                    "metadata": msg.metadata,
                    "sent_at": msg.sent_at.isoformat() if msg.sent_at else None,
                }
            )

        inserted = _as_rows(self._user_client.table("messages").insert(records).execute().data)
        return [_row_to_message(r, self._encryption_key) for r in inserted]

    def list_messages(
        self,
        user_id: UUID,
        conversation_id: UUID,
        *,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[MessageItem], int]:
        detail = self.get_conversation(user_id, conversation_id)
        rows = _as_rows(
            self._user_client.table("messages")
            .select("*")
            .eq("conversation_id", str(conversation_id))
            .eq("user_id", str(user_id))
            .order("sequence_no", desc=False)
            .range(offset, offset + limit - 1)
            .execute()
            .data
        )
        return [_row_to_message(r, self._encryption_key) for r in rows], detail.message_count

    def get_assessment(self, user_id: UUID, assessment_id: UUID) -> RiskAssessmentResult:
        rows = _as_rows(
            self._user_client.table("risk_assessments")
            .select("*, detected_tactics(*)")
            .eq("id", str(assessment_id))
            .eq("user_id", str(user_id))
            .limit(1)
            .execute()
            .data
        )
        if not rows:
            raise SentinelAPIError(
                code="ANALYSIS_NOT_FOUND",
                message="Analysis record not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return _row_to_assessment(rows[0])

    def list_assessments(
        self, user_id: UUID, conversation_id: UUID
    ) -> list[RiskAssessmentResult]:
        rows = _as_rows(
            self._user_client.table("risk_assessments")
            .select("*, detected_tactics(*)")
            .eq("conversation_id", str(conversation_id))
            .eq("user_id", str(user_id))
            .order("created_at", desc=False)
            .execute()
            .data
        )
        return [_row_to_assessment(r) for r in rows]

    def list_history(
        self, user_id: UUID, *, limit: int = 20, offset: int = 0
    ) -> tuple[list[RiskAssessmentResult], int]:
        all_rows = _as_rows(
            self._user_client.table("risk_assessments")
            .select("*, detected_tactics(*)")
            .eq("user_id", str(user_id))
            .order("created_at", desc=True)
            .execute()
            .data
        )
        total = len(all_rows)
        page = [_row_to_assessment(r) for r in all_rows[offset : offset + limit]]
        return page, total

    def get_dashboard_stats(self, user_id: UUID) -> DashboardStats:
        convs = _as_rows(
            self._user_client.table("conversations")
            .select("latest_severity, message_count")
            .eq("user_id", str(user_id))
            .execute()
            .data
        )
        assessments, total_analyses = self.list_history(user_id, limit=500, offset=0)
        open_alerts = len(self.list_alerts(user_id, status_filter="open"))
        breakdown = SeverityBreakdown(
            LOW=sum(1 for c in convs if c.get("latest_severity") == "LOW"),
            MODERATE=sum(1 for c in convs if c.get("latest_severity") == "MODERATE"),
            HIGH=sum(1 for c in convs if c.get("latest_severity") == "HIGH"),
            CRITICAL=sum(1 for c in convs if c.get("latest_severity") == "CRITICAL"),
        )
        if assessments:
            n = len(assessments)
            avg = DomainScores(
                financial_scam=round(
                    sum(a.domain_scores.financial_scam for a in assessments) / n
                ),
                honey_trap=round(sum(a.domain_scores.honey_trap for a in assessments) / n),
                sextortion=round(sum(a.domain_scores.sextortion for a in assessments) / n),
                psychological_manipulation=round(
                    sum(a.domain_scores.psychological_manipulation for a in assessments) / n
                ),
            )
            latest_scan = assessments[0].created_at
        else:
            avg = DomainScores()
            latest_scan = None

        return DashboardStats(
            total_conversations=len(convs),
            total_messages=sum(int(c.get("message_count", 0)) for c in convs),
            total_analyses=total_analyses,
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
        query = (
            self._user_client.table("alerts")
            .select("*")
            .eq("user_id", str(user_id))
            .order("created_at", desc=True)
        )
        if status_filter is not None:
            query = query.eq("status", status_filter)
        rows = _as_rows(query.execute().data)
        return [_row_to_alert(r) for r in rows]

    def update_alert_status(
        self, user_id: UUID, alert_id: UUID, new_status: AlertStatus
    ) -> AlertItem:
        # `alerts_set_resolution` trigger manages `resolved_at` automatically;
        # authenticated users only hold UPDATE (status) privilege.
        rows = _as_rows(
            self._user_client.table("alerts")
            .update({"status": new_status})
            .eq("id", str(alert_id))
            .eq("user_id", str(user_id))
            .execute()
            .data
        )
        if not rows:
            raise SentinelAPIError(
                code="ALERT_NOT_FOUND",
                message="Alert not found.",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return _row_to_alert(rows[0])

    def list_playbooks(self, domain: ThreatDomain | None = None) -> list[PlaybookItem]:
        query = self._user_client.table("threat_knowledge_chunks").select("*")
        if domain is not None:
            query = query.eq("domain", domain)
        rows = _as_rows(query.execute().data)
        return [
            PlaybookItem(
                id=UUID(str(r["id"])),
                domain=r["domain"],
                tactic_code=str(r["tactic_code"]),
                title=str(r["title"]),
                content=str(r["content"]),
                guidance=str(r["guidance"]),
                version=str(r.get("version", "v1")),
                updated_at=datetime.fromisoformat(str(r["updated_at"])),
            )
            for r in rows
        ]

    def match_playbooks_vector(
        self,
        query_embedding: list[float],
        *,
        match_threshold: float = 0.45,
        match_count: int = 5,
        filter_domain: ThreatDomain | None = None,
    ) -> list[dict[str, Any]]:
        """Invoke SECURITY INVOKER pgvector RPC under the caller's RLS context."""
        res = self._user_client.rpc(
            "match_threat_knowledge_chunks",
            {
                "query_embedding": query_embedding,
                "match_threshold": match_threshold,
                "match_count": match_count,
                "filter_domain": filter_domain,
            },
        ).execute()
        return _as_rows(res.data)

    # -------------------------------------------------------------------------
    # System-scoped derived writes (_system_client — backend service_role only)
    # -------------------------------------------------------------------------
    def save_assessment(
        self,
        user_id: UUID,
        conversation_id: UUID,
        assessment: RiskAssessmentResult,
    ) -> RiskAssessmentResult:
        sys_client = self._require_system_client()
        sys_client.table("risk_assessments").insert(
            {
                "id": str(assessment.assessment_id),
                "conversation_id": str(conversation_id),
                "user_id": str(user_id),
                "up_to_sequence_no": assessment.up_to_sequence_no,
                "overall_score": assessment.overall_score,
                "severity": assessment.severity,
                "domain_scores": assessment.domain_scores.model_dump(),
                "escalation_delta": assessment.escalation_delta,
                "confidence_band": assessment.confidence_band,
                "summary_explanation": assessment.summary_explanation,
                "recommended_actions": assessment.recommended_actions,
                "degraded_mode": assessment.degraded_mode,
                "pipeline_version": assessment.pipeline_version,
            }
        ).execute()

        if assessment.detected_tactics:
            tactic_rows = [
                {
                    "assessment_id": str(assessment.assessment_id),
                    "conversation_id": str(conversation_id),
                    "user_id": str(user_id),
                    "knowledge_chunk_id": (
                        str(t.playbook_ref_id) if t.playbook_ref_id else None
                    ),
                    "domain": t.domain,
                    "tactic_code": t.tactic_code,
                    "signal_strength": t.signal_strength,
                    "evidence_quote_redacted": t.evidence_quote,
                }
                for t in assessment.detected_tactics
            ]
            sys_client.table("detected_tactics").insert(tactic_rows).execute()

        sys_client.table("conversations").update(
            {
                "latest_risk_score": assessment.overall_score,
                "latest_severity": assessment.severity,
            }
        ).eq("id", str(conversation_id)).eq("user_id", str(user_id)).execute()
        return assessment

    def create_alert(self, user_id: UUID, alert: AlertItem) -> AlertItem:
        sys_client = self._require_system_client()
        sys_client.table("alerts").insert(
            {
                "id": str(alert.id),
                "user_id": str(user_id),
                "conversation_id": str(alert.conversation_id),
                "assessment_id": str(alert.assessment_id),
                "severity": alert.severity,
                "status": alert.status,
                "title": alert.title,
                "guidance_summary": alert.guidance_summary,
            }
        ).execute()
        return alert

    def register_evidence(
        self, user_id: UUID, payload: EvidenceUploadURLRequest
    ) -> EvidenceItem:
        # Confirm caller owns the conversation under RLS before registering metadata
        self.get_conversation(user_id, payload.conversation_id)
        safe_name = PurePosixPath(payload.filename).name
        if not safe_name or safe_name in (".", ".."):
            raise SentinelAPIError(
                code="INVALID_FILENAME",
                message="Invalid evidence filename.",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        evidence_id = uuid4()
        storage_path = f"{user_id}/{payload.conversation_id}/{evidence_id}_{safe_name}"
        sys_client = self._require_system_client()
        rows = _as_rows(
            sys_client.table("evidence_files")
            .insert(
                {
                    "id": str(evidence_id),
                    "user_id": str(user_id),
                    "conversation_id": str(payload.conversation_id),
                    "storage_path": storage_path,
                    "mime_type": payload.mime_type,
                    "size_bytes": payload.size_bytes,
                    "sha256_hash": payload.sha256_hash.lower(),
                }
            )
            .execute()
            .data
        )
        row = rows[0]
        return EvidenceItem(
            id=UUID(str(row["id"])),
            conversation_id=UUID(str(row["conversation_id"])),
            storage_path=str(row["storage_path"]),
            mime_type=str(row["mime_type"]),
            size_bytes=int(row["size_bytes"]),
            sha256_hash=str(row["sha256_hash"]),
            created_at=datetime.fromisoformat(str(row["created_at"])),
        )

    def create_signed_upload_url(self, storage_path: str) -> str:
        sys_client = self._require_system_client()
        res = sys_client.storage.from_("evidence").create_signed_upload_url(storage_path)
        return str(res.get("signed_url") or res.get("signedURL") or "")

    def upsert_playbooks(self, chunks: list[PlaybookIngestChunk]) -> int:
        sys_client = self._require_system_client()
        payload = [
            {
                "domain": c.domain,
                "tactic_code": c.tactic_code,
                "title": c.title,
                "content": c.content,
                "guidance": c.guidance,
                "metadata": c.metadata,
                "version": c.version,
            }
            for c in chunks
        ]
        sys_client.table("threat_knowledge_chunks").upsert(
            payload, on_conflict="tactic_code,version"
        ).execute()
        return len(chunks)


def _as_rows(data: Any) -> list[dict[str, Any]]:
    if isinstance(data, list):
        return [r for r in data if isinstance(r, dict)]
    return []


def _row_to_summary(row: dict[str, Any], message_count: int | None = None) -> ConversationSummary:
    count = message_count if message_count is not None else int(row.get("message_count", 0))
    return ConversationSummary(
        id=UUID(str(row["id"])),
        title=str(row["title"]),
        source_channel=row["source_channel"],
        status=row["status"],
        latest_risk_score=int(row["latest_risk_score"]),
        latest_severity=row["latest_severity"],
        message_count=count,
        created_at=datetime.fromisoformat(str(row["created_at"])),
        updated_at=datetime.fromisoformat(str(row["updated_at"])),
    )


def _row_to_message(row: dict[str, Any], encryption_key: str = "") -> MessageItem:
    sent_raw = row.get("sent_at")
    return MessageItem(
        id=UUID(str(row["id"])),
        conversation_id=UUID(str(row["conversation_id"])),
        sequence_no=int(row["sequence_no"]),
        sender_role=row["sender_role"],
        content_redacted=decrypt_field(str(row["content_redacted"]), encryption_key),
        language_hint=str(row.get("language_hint", "unknown")),
        sent_at=datetime.fromisoformat(str(sent_raw)) if sent_raw else None,
        created_at=datetime.fromisoformat(str(row["created_at"])),
    )


def _row_to_assessment(row: dict[str, Any]) -> RiskAssessmentResult:
    raw_scores = row.get("domain_scores") or {}
    tactics: list[DetectedTactic] = []
    for raw_t in row.get("detected_tactics") or []:
        if not isinstance(raw_t, dict):
            continue
        chunk_id = raw_t.get("knowledge_chunk_id") or raw_t.get("playbook_ref_id")
        tactics.append(
            DetectedTactic(
                domain=raw_t["domain"],
                tactic_code=str(raw_t["tactic_code"]),
                signal_strength=float(raw_t["signal_strength"]),
                evidence_quote=str(
                    raw_t.get("evidence_quote_redacted") or raw_t.get("evidence_quote") or ""
                ),
                playbook_ref_id=UUID(str(chunk_id)) if chunk_id else None,
            )
        )
    return RiskAssessmentResult(
        assessment_id=UUID(str(row["id"])),
        conversation_id=UUID(str(row["conversation_id"])),
        up_to_sequence_no=int(row["up_to_sequence_no"]),
        overall_score=int(row["overall_score"]),
        severity=row["severity"],
        confidence_band=row["confidence_band"],
        domain_scores=DomainScores(**raw_scores),
        escalation_delta=float(row.get("escalation_delta", 0.0)),
        detected_tactics=tactics,
        summary_explanation=str(row["summary_explanation"]),
        recommended_actions=list(row.get("recommended_actions") or []),
        degraded_mode=bool(row.get("degraded_mode", False)),
        pipeline_version=str(row.get("pipeline_version", "v1.0.0")),
        created_at=datetime.fromisoformat(str(row["created_at"])),
    )


def _row_to_alert(row: dict[str, Any]) -> AlertItem:
    resolved = row.get("resolved_at")
    return AlertItem(
        id=UUID(str(row["id"])),
        conversation_id=UUID(str(row["conversation_id"])),
        assessment_id=UUID(str(row["assessment_id"])),
        severity=row["severity"],
        status=row["status"],
        title=str(row["title"]),
        guidance_summary=str(row["guidance_summary"]),
        created_at=datetime.fromisoformat(str(row["created_at"])),
        resolved_at=datetime.fromisoformat(str(resolved)) if resolved else None,
    )
