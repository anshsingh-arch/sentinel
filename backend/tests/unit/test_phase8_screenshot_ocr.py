"""Phase 8 tests: Screenshot upload security, OCR parsing, privacy, and AI integration."""

from __future__ import annotations

import struct
import zlib

from fastapi.testclient import TestClient

from app.ai.ocr import (
    OCRRawResult,
    parse_ocr_lines_to_messages,
    validate_screenshot_upload,
)
from app.api.v1.routes.screenshots import get_ocr_provider
from app.schemas.screenshot import OCRLanguage


def _make_png(width: int, height: int, *, ocr_text: str | None = None) -> bytes:
    """Build a valid minimal PNG with optional `tEXt` chunk for deterministic OCR tests."""

    def _chunk(ctype: bytes, payload: bytes) -> bytes:
        crc = zlib.crc32(ctype + payload) & 0xFFFFFFFF
        return struct.pack(">I", len(payload)) + ctype + payload + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    parts = [b"\x89PNG\r\n\x1a\n", _chunk(b"IHDR", ihdr)]
    if ocr_text is not None:
        parts.append(_chunk(b"tEXt", b"OCRText\x00" + ocr_text.encode("utf-8")))
    parts.append(_chunk(b"IDAT", zlib.compress(b"\x00\x00\x00\x00")))
    parts.append(_chunk(b"IEND", b""))
    return b"".join(parts)


def _make_jpeg(width: int, height: int) -> bytes:
    """Build a minimal valid JPEG with SOF0 dimensions."""
    sof0 = b"\xff\xc0" + struct.pack(">HBHHB", 11, 8, height, width, 1) + b"\x01\x11\x00"
    return b"\xff\xd8" + sof0 + b"\xff\xd9"


def _make_webp(width: int, height: int) -> bytes:
    """Build a minimal valid VP8X WebP header with given dimensions."""
    w_bytes = (width - 1).to_bytes(3, "little")
    h_bytes = (height - 1).to_bytes(3, "little")
    vp8x = b"VP8X" + struct.pack("<I", 10) + b"\x00\x00\x00\x00" + w_bytes + h_bytes
    riff_size = 4 + len(vp8x)
    return b"RIFF" + struct.pack("<I", riff_size) + b"WEBP" + vp8x


# ── 1. Image Sizes, Formats & Blurry/Low-Res Detection ───────────────────────
def test_valid_png_jpeg_webp_and_low_res_blur_warning() -> None:
    png_ok = validate_screenshot_upload(_make_png(1080, 1920), declared_content_type="image/png")
    assert png_ok.mime_type == "image/png"
    assert png_ok.width == 1080 and png_ok.height == 1920
    assert png_ok.quality_warnings == []

    jpg_ok = validate_screenshot_upload(_make_jpeg(720, 1280), declared_content_type="image/jpeg")
    assert jpg_ok.mime_type == "image/jpeg"
    assert jpg_ok.width == 720 and jpg_ok.height == 1280

    webp_ok = validate_screenshot_upload(_make_webp(800, 600), declared_content_type="image/webp")
    assert webp_ok.mime_type == "image/webp"
    assert webp_ok.width == 800 and webp_ok.height == 600

    # Blurry / low-resolution screenshot emits warning instead of silently failing
    low_res = validate_screenshot_upload(_make_png(150, 100), declared_content_type="image/png")
    assert len(low_res.quality_warnings) == 1
    assert "blurry" in low_res.quality_warnings[0].lower()


# ── 2. Multiple Messages & Never Inventing Missing Speakers / Timestamps ─────
def test_chat_parser_preserves_order_and_never_invents_missing_fields() -> None:
    lines = [
        ("[12/04, 10:15 PM] Alex: I've never trusted anyone like this.", 0.94),
        ("Keep our plan between us.", 0.88),
        ("You: Why should we keep it secret?", 0.91),
        ("10:18 PM", 0.95),
        ("Can you send Rs 20000 tonight? 10:20 PM", 0.90),
    ]
    msgs = parse_ocr_lines_to_messages(lines)
    assert len(msgs) == 4

    assert msgs[0].sequence_no == 1
    assert msgs[0].speaker_name == "Alex"
    assert msgs[0].sender_role == "counterparty"
    assert msgs[0].timestamp_raw == "12/04, 10:15 PM"

    # Message 2 had NO speaker and NO timestamp -> MUST remain None / unknown
    assert msgs[1].sequence_no == 2
    assert msgs[1].speaker_name is None
    assert msgs[1].sender_role == "unknown"
    assert msgs[1].timestamp_raw is None

    # Message 3 had standalone timestamp attached from next line
    assert msgs[2].sender_role == "user"
    assert msgs[2].timestamp_raw == "10:18 PM"

    # Message 4 had trailing timestamp only -> speaker remains None
    assert msgs[3].speaker_name is None
    assert msgs[3].timestamp_raw == "10:20 PM"


# ── 3. Unsupported, Empty, Oversized & Malicious Uploads ─────────────────────
def test_unsupported_empty_and_malicious_uploads_rejected(
    client: TestClient,
    user_a_headers: dict[str, str],
) -> None:
    # Empty 0-byte upload
    r_empty = client.post(
        "/api/v1/screenshots/extract",
        headers=user_a_headers,
        files={"file": ("empty.png", b"", "image/png")},
    )
    assert r_empty.status_code == 422

    # Unsupported file format (GIF / plain text)
    r_gif = client.post(
        "/api/v1/screenshots/extract",
        headers=user_a_headers,
        files={"file": ("anim.gif", b"GIF89a\x01\x00\x01\x00", "image/gif")},
    )
    assert r_gif.status_code == 422

    # Malicious SVG/script polyglot disguised as PNG
    svg_payload = b"<svg onload='alert(1)'><script>x()</script></svg>"
    r_svg = client.post(
        "/api/v1/screenshots/extract",
        headers=user_a_headers,
        files={"file": ("fake.png", svg_payload, "image/png")},
    )
    assert r_svg.status_code == 422

    # Malicious Windows PE executable disguised as JPG
    r_exe = client.post(
        "/api/v1/screenshots/extract",
        headers=user_a_headers,
        files={"file": ("payload.jpg", b"MZ\x90\x00\x03\x00\x00\x00", "image/jpeg")},
    )
    assert r_exe.status_code == 422

    # Decompression bomb dimensions (> 8000x8000)
    r_bomb = client.post(
        "/api/v1/screenshots/extract",
        headers=user_a_headers,
        files={"file": ("bomb.png", _make_png(9500, 9500), "image/png")},
    )
    assert r_bomb.status_code == 422


# ── 4. Empty Screenshot, OCR Failure, Privacy & Full AI Pipeline Integration ─
def test_empty_screenshot_and_ocr_failure_handling(
    client: TestClient,
    user_a_headers: dict[str, str],
) -> None:
    # Blank valid PNG (no text) -> 200 with empty messages and warning, temp deleted
    blank_png = _make_png(600, 800)
    res_blank = client.post(
        "/api/v1/screenshots/extract",
        headers=user_a_headers,
        files={"file": ("blank.png", blank_png, "image/png")},
    )
    assert res_blank.status_code == 200
    body = res_blank.json()
    assert body["messages"] == []
    assert len(body["quality_warnings"]) >= 1
    assert body["temp_file_deleted"] is True
    assert body["retained"] is False

    # Simulate OCR engine crash -> graceful 502
    class _BrokenOCR:
        engine_name = "broken-ocr"

        def extract_lines(
            self,
            image_path: str,
            image_bytes: bytes,
            *,
            language: OCRLanguage = "en",
        ) -> OCRRawResult:
            raise RuntimeError("Simulated OCR crash")

    client.app.dependency_overrides[get_ocr_provider] = lambda: _BrokenOCR()  # type: ignore[union-attr]
    try:
        res_fail = client.post(
            "/api/v1/screenshots/extract",
            headers=user_a_headers,
            files={"file": ("chat.png", _make_png(600, 800), "image/png")},
        )
        assert res_fail.status_code == 502
    finally:
        client.app.dependency_overrides.pop(get_ocr_provider, None)  # type: ignore[union-attr]


def test_full_screenshot_extract_review_and_sentinel_ai_pipeline_integration(
    client: TestClient,
    user_a_headers: dict[str, str],
) -> None:
    chat_text = (
        "Priya: I've never trusted anyone like this.\n"
        "Priya: Keep our plan between us.\n"
        "Priya: Can you send ₹20,000 tonight?"
    )
    png_bytes = _make_png(720, 1280, ocr_text=chat_text)

    # Step 1: Extract OCR with default privacy (no retention)
    ext_res = client.post(
        "/api/v1/screenshots/extract",
        headers=user_a_headers,
        files={"file": ("chat.png", png_bytes, "image/png")},
        data={"language": "en", "retain_image": "false"},
    )
    assert ext_res.status_code == 200
    ext = ext_res.json()
    assert ext["retained"] is False
    assert ext["temp_file_deleted"] is True
    assert ext["storage_path"] is None
    assert len(ext["messages"]) == 3

    # Step 2: User reviews/confirms messages and submits to existing SENTINEL AI pipeline
    analyse_res = client.post(
        "/api/v1/screenshots/analyse",
        headers=user_a_headers,
        json={
            "upload_id": ext["upload_id"],
            "raw_extracted_text": ext["raw_extracted_text"],
            "messages": ext["messages"],
            "retain_image": False,
        },
    )
    assert analyse_res.status_code == 200
    body = analyse_res.json()
    assessment = body["assessment"]
    assert assessment["severity"] in ("HIGH", "CRITICAL")
    assert assessment["detected_category"] == "honey_trap"
    assert assessment["multiturn"] is not None
    assert assessment["rag_intelligence"] is not None
    assert len(assessment["recommended_actions"]) >= 1
    assert body["temp_file_deleted"] is True

    # Step 3: Verify opt-in user-scoped retention path
    ret_res = client.post(
        "/api/v1/screenshots/extract",
        headers=user_a_headers,
        files={"file": ("chat.png", png_bytes, "image/png")},
        data={"language": "en", "retain_image": "true"},
    )
    assert ret_res.status_code == 200
    assert ret_res.json()["retained"] is True
    assert ret_res.json()["storage_path"].startswith("evidence/")
