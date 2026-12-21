"""Evidence upload URL issuance route."""

from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.core.security import AuthenticatedUser, get_current_user
from app.db.repository import SentinelRepository, get_repository
from app.schemas.evidence import EvidenceUploadURLRequest, EvidenceUploadURLResponse

router = APIRouter(prefix="/evidence", tags=["evidence"])


@router.post("/upload-url", response_model=EvidenceUploadURLResponse)
async def create_evidence_upload_url(
    payload: EvidenceUploadURLRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
    settings: Settings = Depends(get_settings),
) -> EvidenceUploadURLResponse:
    """Validate evidence metadata and return a scoped private upload URL."""
    record = repo.register_evidence(user.user_id, payload)
    signer = getattr(repo, "create_signed_upload_url", None)
    if callable(signer):
        upload_url = str(signer(record.storage_path))
    else:
        base_url = settings.supabase_url.rstrip("/") or "https://storage.sentinel.local"
        upload_url = f"{base_url}/storage/v1/object/upload/sign/evidence/{record.storage_path}"
    return EvidenceUploadURLResponse(
        evidence_id=record.id,
        storage_path=record.storage_path,
        upload_url=upload_url,
        expires_in_seconds=300,
    )
