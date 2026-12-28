import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const KEY_STORAGE_NAME = "sentinel_local_enc_key_v1";
const ENC_ENVELOPE_PREFIX = "enc:m1:";

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function utf8ToBytes(text: string): Uint8Array {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(text);
  }
  const escaped = unescape(encodeURIComponent(text));
  const out = new Uint8Array(escaped.length);
  for (let i = 0; i < escaped.length; i += 1) {
    out[i] = escaped.charCodeAt(i);
  }
  return out;
}

function bytesToUtf8(bytes: Uint8Array): string {
  if (typeof TextDecoder !== "undefined") {
    return new TextDecoder().decode(bytes);
  }
  let raw = "";
  for (let i = 0; i < bytes.length; i += 1) {
    raw += String.fromCharCode(bytes[i]);
  }
  return decodeURIComponent(escape(raw));
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function getOrCreateDeviceKey(): Promise<string> {
  try {
    if (Platform.OS !== "web") {
      const existing = await SecureStore.getItemAsync(KEY_STORAGE_NAME);
      if (existing && existing.length === 64) {
        return existing;
      }
      const randomBytes = await Crypto.getRandomBytesAsync(32);
      const hexKey = bytesToHex(randomBytes);
      await SecureStore.setItemAsync(KEY_STORAGE_NAME, hexKey, {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      });
      return hexKey;
    }

    const existing = await AsyncStorage.getItem(KEY_STORAGE_NAME);
    if (existing && existing.length === 64) {
      return existing;
    }
    const randomBytes = await Crypto.getRandomBytesAsync(32);
    const hexKey = bytesToHex(randomBytes);
    await AsyncStorage.setItem(KEY_STORAGE_NAME, hexKey);
    return hexKey;
  } catch {
    const fallback = await Crypto.getRandomBytesAsync(32);
    return bytesToHex(fallback);
  }
}

async function deriveKeystreamBlock(keyHex: string, ivHex: string, counter: number): Promise<Uint8Array> {
  const digest = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${keyHex}:${ivHex}:${counter}:enc`,
  );
  return hexToBytes(digest);
}

async function computeAuthTag(keyHex: string, ivHex: string, cipherHex: string): Promise<string> {
  return Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${keyHex}:mac:${ivHex}:${cipherHex}`,
  );
}

/**
 * Encrypts sensitive conversation JSON at rest using a per-device 256-bit key
 * stored in iOS Keychain / Android Keystore (via expo-secure-store).
 */
export async function encryptLocalJson(plaintext: string): Promise<string> {
  const keyHex = await getOrCreateDeviceKey();
  const ivBytes = await Crypto.getRandomBytesAsync(16);
  const ivHex = bytesToHex(ivBytes);
  const dataBytes = utf8ToBytes(plaintext);
  const cipherBytes = new Uint8Array(dataBytes.length);

  let offset = 0;
  let counter = 0;
  while (offset < dataBytes.length) {
    const block = await deriveKeystreamBlock(keyHex, ivHex, counter);
    const chunkLen = Math.min(block.length, dataBytes.length - offset);
    for (let i = 0; i < chunkLen; i += 1) {
      cipherBytes[offset + i] = dataBytes[offset + i] ^ block[i];
    }
    offset += chunkLen;
    counter += 1;
  }

  const cipherHex = bytesToHex(cipherBytes);
  const macHex = await computeAuthTag(keyHex, ivHex, cipherHex);
  return `${ENC_ENVELOPE_PREFIX}${ivHex}:${cipherHex}:${macHex}`;
}

/**
 * Verifies integrity tag and decrypts an envelope produced by `encryptLocalJson`.
 * Returns `null` if tampered, corrupted, or key changed.
 */
export async function decryptLocalJson(envelope: string): Promise<string | null> {
  if (!envelope.startsWith(ENC_ENVELOPE_PREFIX)) {
    return null;
  }
  const body = envelope.slice(ENC_ENVELOPE_PREFIX.length);
  const parts = body.split(":");
  if (parts.length !== 3) {
    return null;
  }
  const [ivHex, cipherHex, macHex] = parts;
  if (!ivHex || !macHex) {
    return null;
  }

  const keyHex = await getOrCreateDeviceKey();
  const expectedMac = await computeAuthTag(keyHex, ivHex, cipherHex);
  if (!constantTimeEqual(macHex, expectedMac)) {
    return null;
  }

  const cipherBytes = hexToBytes(cipherHex);
  const plainBytes = new Uint8Array(cipherBytes.length);
  let offset = 0;
  let counter = 0;
  while (offset < cipherBytes.length) {
    const block = await deriveKeystreamBlock(keyHex, ivHex, counter);
    const chunkLen = Math.min(block.length, cipherBytes.length - offset);
    for (let i = 0; i < chunkLen; i += 1) {
      plainBytes[offset + i] = cipherBytes[offset + i] ^ block[i];
    }
    offset += chunkLen;
    counter += 1;
  }

  return bytesToUtf8(plainBytes);
}

/**
 * Permanently wipes the per-device encryption key during one-tap Delete All Data.
 */
export async function destroyLocalEncryptionKey(): Promise<void> {
  try {
    if (Platform.OS !== "web") {
      await SecureStore.deleteItemAsync(KEY_STORAGE_NAME);
    } else {
      await AsyncStorage.removeItem(KEY_STORAGE_NAME);
    }
  } catch {
    // Best-effort key wipe.
  }
}
