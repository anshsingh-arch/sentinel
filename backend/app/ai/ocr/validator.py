"""Secure screenshot upload validation: magic bytes, dimensions, size, and polyglot defense."""

from __future__ import annotations

import struct
from dataclasses import dataclass

MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024  # 5 MiB
MAX_IMAGE_DIMENSION = 8000
MAX_IMAGE_PIXELS = 25_000_000
MIN_READABLE_WIDTH = 200
MIN_READABLE_HEIGHT = 120
MIN_VALID_DIMENSION = 16

ALLOWED_MIME_TYPES: frozenset[str] = frozenset(
    {"image/png", "image/jpeg", "image/webp"}
)

_MALICIOUS_SIGNATURES: tuple[bytes, ...] = (
    b"<script",
    b"<svg",
    b"<?php",
    b"<!doctype html",
    b"<html",
    b"javascript:",
)


@dataclass(frozen=True)
class ValidatedImage:
    """Verified image metadata derived strictly from binary magic bytes and headers."""

    mime_type: str
    extension: str
    width: int
    height: int
    file_size_bytes: int
    quality_warnings: list[str]


def _parse_png_dimensions(data: bytes) -> tuple[int, int]:
    if len(data) < 24 or data[12:16] != b"IHDR":
        raise ValueError("Corrupted PNG file: missing IHDR header.")
    width, height = struct.unpack(">II", data[16:24])
    return int(width), int(height)


def _parse_jpeg_dimensions(data: bytes) -> tuple[int, int]:
    idx = 2
    length = len(data)
    while idx + 4 < length:
        if data[idx] != 0xFF:
            idx += 1
            continue
        while idx < length and data[idx] == 0xFF:
            idx += 1
        if idx >= length:
            break
        marker = data[idx]
        idx += 1
        # Standalone markers without length field
        if marker in (0xD8, 0xD9, 0x01) or (0xD0 <= marker <= 0xD7):
            continue
        if idx + 2 > length:
            break
        seg_len = struct.unpack(">H", data[idx : idx + 2])[0]
        if seg_len < 2 or idx + seg_len > length:
            break
        # SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
        sof_markers = (
            0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7,
            0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF,
        )
        if marker in sof_markers and idx + 7 <= length:
            height, width = struct.unpack(">HH", data[idx + 3 : idx + 7])
            return int(width), int(height)
        idx += seg_len
    raise ValueError("Corrupted JPEG file: could not read image dimensions.")


def _parse_webp_dimensions(data: bytes) -> tuple[int, int]:
    if len(data) < 30 or data[0:4] != b"RIFF" or data[8:12] != b"WEBP":
        raise ValueError("Corrupted WebP file: invalid RIFF/WEBP header.")
    chunk_type = data[12:16]
    if chunk_type == b"VP8X" and len(data) >= 30:
        width = 1 + int.from_bytes(data[24:27], "little")
        height = 1 + int.from_bytes(data[27:30], "little")
        return width, height
    if chunk_type == b"VP8 " and len(data) >= 30:
        width = struct.unpack("<H", data[26:28])[0] & 0x3FFF
        height = struct.unpack("<H", data[28:30])[0] & 0x3FFF
        return int(width), int(height)
    if chunk_type == b"VP8L" and len(data) >= 25:
        bits = struct.unpack("<I", data[21:25])[0]
        width = (bits & 0x3FFF) + 1
        height = ((bits >> 14) & 0x3FFF) + 1
        return int(width), int(height)
    raise ValueError("Unsupported or corrupted WebP bitstream.")


def detect_image_format(data: bytes) -> tuple[str, str, int, int]:
    """Identify image MIME type, extension, width, and height from binary magic bytes."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        w, h = _parse_png_dimensions(data)
        return "image/png", "png", w, h
    if data.startswith(b"\xff\xd8\xff"):
        w, h = _parse_jpeg_dimensions(data)
        return "image/jpeg", "jpg", w, h
    if len(data) >= 12 and data[0:4] == b"RIFF" and data[8:12] == b"WEBP":
        w, h = _parse_webp_dimensions(data)
        return "image/webp", "webp", w, h
    raise ValueError(
        "Unsupported image format. Only valid PNG, JPG, JPEG, and WebP screenshots are allowed."
    )


def validate_screenshot_upload(
    data: bytes,
    *,
    declared_content_type: str | None = None,
    max_bytes: int = MAX_SCREENSHOT_BYTES,
) -> ValidatedImage:
    """Validate screenshot bytes against size, MIME, magic-byte, and malicious-payload checks."""
    if not data:
        raise ValueError("Uploaded file is empty.")
    if len(data) > max_bytes:
        raise ValueError(
            f"Screenshot exceeds maximum allowed size of {max_bytes // (1024 * 1024)} MiB."
        )

    # Reject executable headers and script/HTML/SVG polyglot payloads
    head_lower = data[:4096].lower()
    if data.startswith((b"MZ", b"\x7fELF", b"#!")):
        raise ValueError("Malicious or executable file upload rejected.")
    for sig in _MALICIOUS_SIGNATURES:
        if sig in head_lower:
            raise ValueError("Malicious script or SVG/HTML content detected in uploaded file.")

    mime_type, ext, width, height = detect_image_format(data)

    # If client declared a content type, reject obvious spoofing (e.g., application/pdf -> png)
    if declared_content_type:
        normalized_ct = declared_content_type.split(";")[0].strip().lower()
        if normalized_ct == "image/jpg":
            normalized_ct = "image/jpeg"
        if normalized_ct not in ("application/octet-stream", "") and normalized_ct != mime_type:
            raise ValueError(
                f"MIME type mismatch: declared '{declared_content_type}', "
                f"detected '{mime_type}'."
            )

    if width < MIN_VALID_DIMENSION or height < MIN_VALID_DIMENSION:
        raise ValueError("Image dimensions are too small to contain readable conversation text.")
    if width > MAX_IMAGE_DIMENSION or height > MAX_IMAGE_DIMENSION:
        raise ValueError("Image dimensions exceed maximum allowed limit (8000x8000).")
    if width * height > MAX_IMAGE_PIXELS:
        raise ValueError("Image pixel count exceeds safety limit (decompression bomb protection).")

    warnings: list[str] = []
    if width < MIN_READABLE_WIDTH or height < MIN_READABLE_HEIGHT:
        warnings.append(
            f"Low-resolution screenshot ({width}x{height}px): OCR text may be blurry or "
            "incomplete—please review carefully before analyzing."
        )

    return ValidatedImage(
        mime_type=mime_type,
        extension=ext,
        width=width,
        height=height,
        file_size_bytes=len(data),
        quality_warnings=warnings,
    )
