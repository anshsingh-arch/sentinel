"""Application-layer AES-256-GCM field encryption for stored conversations."""

from __future__ import annotations

import base64
import hashlib
import os

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

ENC_PREFIX = "enc:v1:"
_NONCE_BYTES = 12


def derive_aes256_key(secret: str) -> bytes:
    """Derive a deterministic 32-byte AES-256 key from a server-side secret."""
    return hashlib.sha256(f"sentinel-aes256gcm-v1:{secret}".encode()).digest()


def encrypt_field(plaintext: str, secret: str) -> str:
    """Encrypt a UTF-8 field using AES-256-GCM.

    Returns plaintext unchanged when no encryption key is configured (e.g., local tests
    without a key) or if the value is already encrypted with `ENC_PREFIX`.
    """
    if not secret or not plaintext or plaintext.startswith(ENC_PREFIX):
        return plaintext
    key = derive_aes256_key(secret)
    nonce = os.urandom(_NONCE_BYTES)
    ciphertext = AESGCM(key).encrypt(nonce, plaintext.encode("utf-8"), None)
    blob = base64.urlsafe_b64encode(nonce + ciphertext).decode("ascii")
    return f"{ENC_PREFIX}{blob}"


def decrypt_field(value: str, secret: str) -> str:
    """Decrypt an AES-256-GCM field encrypted with `encrypt_field`.

    Gracefully returns legacy plaintext values unchanged if not prefixed with `ENC_PREFIX`.
    """
    if not value or not value.startswith(ENC_PREFIX) or not secret:
        return value
    raw_b64 = value[len(ENC_PREFIX) :]
    raw = base64.urlsafe_b64decode(raw_b64.encode("ascii"))
    nonce, ciphertext = raw[:_NONCE_BYTES], raw[_NONCE_BYTES:]
    key = derive_aes256_key(secret)
    plaintext_bytes = AESGCM(key).decrypt(nonce, ciphertext, None)
    return plaintext_bytes.decode("utf-8")
