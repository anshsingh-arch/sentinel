"""Phase 8 routes: Secure screenshot OCR extraction, user review, and AI pipeline analysis."""

from __future__ import annotations

import logging
import os
import tempfile
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status

from app.ai.ocr import (
    MAX_SCREENSHOT_BYTES,
    OCRProvider,
    build_ocr_provider,
    parse_ocr_lines_to_messages,
    validate_screenshot_upload,
)
from app.core.security import AuthenticatedUser, get_current_user
from app.db.repository import SentinelRepository, get_repository
from app.schemas.conversation import MessageCreate
from app.schemas.screenshot import (
    OCRLanguage,
    ScreenshotAnalyseRequest,
    ScreenshotAnalyseResponse,
    ScreenshotExtractResponse,
)
from app.services.analysis_orchestrator import (
    AnalysisOrchestrator,
    get_analysis_orchestrator,
)

logger = logging.getLogger("sentinel.ocr")

router = APIRouter(prefix="/screenshots", tags=["screenshots"])


def get_ocr_provider() -> OCRProvider:
    """FastAPI dependency returning the configured OCR provider (overridable in tests)."""
    return build_ocr_provider()


@router.post("/extract", response_model=ScreenshotExtractResponse)
async def extract_screenshot_text(
    file: UploadFile = File(...),
    language: OCRLanguage = Form(default="en"),
    retain_image: bool = Form(default=False),
    user: AuthenticatedUser = Depends(get_current_user),
    ocr_provider: OCRProvider = Depends(get_ocr_provider),
) -> ScreenshotExtractResponse:
    """Validate screenshot, run OCR, and return editable chat messages for user review.

    Temporary image files are always deleted immediately in a `finally` block when
    `retain_image=False` (default).
    """
    raw_bytes = await file.read(MAX_SCREENSHOT_BYTES + 1)
    if len(raw_bytes) > MAX_SCREENSHOT_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="Screenshot exceeds maximum allowed size of 5 MiB.",
        )

    try:
        validated = validate_screenshot_upload(
            raw_bytes,
            declared_content_type=file.content_type,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc

    upload_id = uuid4()
    tmp_path: str | None = None
    temp_deleted = False

    try:
        with tempfile.NamedTemporaryFile(
            prefix="sentinel_ocr_",
            suffix=f".{validated.extension}",
            delete=False,
        ) as tmp:
            tmp.write(raw_bytes)
            tmp_path = tmp.name

        try:
            ocr_result = ocr_provider.extract_lines(
                tmp_path,
                raw_bytes,
                language=language,
            )
        except Exception as exc:
            logger.warning("OCR extraction failed (%s)", type(exc).__name__)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="OCR processing failed. Please try a clearer screenshot or paste the text.",
            ) from exc
    finally:
        if tmp_path is not None and os.path.exists(tmp_path):
            os.unlink(tmp_path)
            temp_deleted = True

    messages = parse_ocr_lines_to_messages(ocr_result.lines)
    raw_text = "\n".join(line for line, _ in ocr_result.lines).strip()
    warnings = [*validated.quality_warnings, *ocr_result.warnings]
    if not messages and not any("No text detected" in w for w in warnings):
        warnings.append(
            "No readable messages were extracted from this screenshot. "
            "You can add or edit messages manually before analyzing."
        )

    storage_path = (
        f"evidence/{user.user_id}/screenshots/{upload_id}.{validated.extension}"
        if retain_image
        else None
    )
    retention_policy = (
        f"User opted into private retention under RLS-scoped path '{storage_path}'."
        if retain_image
        else "No retention requested: temporary screenshot file was deleted immediately after OCR."
    )

    return ScreenshotExtractResponse(
        upload_id=upload_id,
        mime_type=validated.mime_type,
        width=validated.width,
        height=validated.height,
        file_size_bytes=validated.file_size_bytes,
        ocr_engine=ocr_result.engine_name,
        language=language,
        raw_extracted_text=raw_text,
        messages=messages,
        quality_warnings=warnings,
        retained=retain_image,
        temp_file_deleted=temp_deleted,
        storage_path=storage_path,
        retention_policy=retention_policy,
    )


@router.post("/analyse", response_model=ScreenshotAnalyseResponse)
async def analyse_reviewed_screenshot(
    payload: ScreenshotAnalyseRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: SentinelRepository = Depends(get_repository),
    orchestrator: AnalysisOrchestrator = Depends(get_analysis_orchestrator),
) -> ScreenshotAnalyseResponse:
    """Send user-reviewed & corrected OCR messages through the existing SENTINEL AI pipeline."""
    ordered = sorted(payload.messages, key=lambda m: m.sequence_no)
    normalized_messages = [
        msg.model_copy(update={"sequence_no": idx})
        for idx, msg in enumerate(ordered, start=1)
    ]

    pipeline_messages = [
        MessageCreate(
            sender_role=m.sender_role,
            content=m.content,
            metadata={
                "source": "screenshot_ocr",
                "speaker_name": m.speaker_name,
                "timestamp_raw": m.timestamp_raw,
                "ocr_confidence": m.confidence,
            },
        )
        for m in normalized_messages
    ]

    if payload.conversation_id is not None:
        repo.append_messages(user.user_id, payload.conversation_id, pipeline_messages)
        assessment, _alert = await orchestrator.analyze_conversation(
            repo,
            user.user_id,
            payload.conversation_id,
        )
    else:
        assessment = await orchestrator.analyze_ephemeral(
            repo,
            pipeline_messages,
        )

    return ScreenshotAnalyseResponse(
        upload_id=payload.upload_id,
        raw_extracted_text=payload.raw_extracted_text,
        corrected_messages=normalized_messages,
        assessment=assessment,
        retained=payload.retain_image,
        temp_file_deleted=not payload.retain_image,
    )
