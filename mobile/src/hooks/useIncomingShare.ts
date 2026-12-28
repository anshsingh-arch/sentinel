import * as Linking from "expo-linking";
import { useCallback, useEffect, useState } from "react";
import {
  clearInitialNativeShare,
  getInitialNativeShare,
  subscribeToNativeShares,
} from "../../modules/sentinel-share-receiver";

export interface SharedPayload {
  text?: string;
  imageUri?: string;
  mimeType?: string;
}

export interface IncomingShareState {
  sharedPayload: SharedPayload | null;
  sharedText: string | null;
  clearSharedText: () => void;
  clearSharedPayload: () => void;
}

function parseDeepLinkShare(url: string | null): SharedPayload | null {
  if (!url) return null;
  try {
    const parsed = Linking.parse(url);
    const qp = parsed.queryParams;
    const rawText = qp?.text;
    const rawImg = qp?.imageUri;
    const text =
      typeof rawText === "string"
        ? rawText.trim()
        : Array.isArray(rawText)
          ? rawText[0]?.trim()
          : undefined;
    const imageUri =
      typeof rawImg === "string"
        ? rawImg.trim()
        : Array.isArray(rawImg)
          ? rawImg[0]?.trim()
          : undefined;
    if (text || imageUri) {
      return { text, imageUri };
    }
  } catch {
    // Malformed deep links are ignored safely.
  }
  return null;
}

/**
 * Unified Share-Sheet receiver for both platforms:
 * - iOS Share Extension & deep links (`sentinel://analyse?text=...&imageUri=...`)
 * - Android native `ACTION_SEND` / `ACTION_SEND_MULTIPLE` via `sentinel-share-receiver`
 */
export function useIncomingShare(): IncomingShareState {
  const [sharedPayload, setSharedPayload] = useState<SharedPayload | null>(null);

  useEffect(() => {
    let active = true;

    // 1. Check native Android Share Intent first
    const nativeInitial = getInitialNativeShare();
    if (nativeInitial && (nativeInitial.text || nativeInitial.imageUri)) {
      setSharedPayload(nativeInitial);
      clearInitialNativeShare();
    } else {
      // 2. Check iOS / URL deep-link initial launch
      void Linking.getInitialURL()
        .then((url) => {
          if (!active) return;
          const payload = parseDeepLinkShare(url);
          if (payload) setSharedPayload(payload);
        })
        .catch(() => {});
    }

    const unsubNative = subscribeToNativeShares((payload) => {
      if (payload.text || payload.imageUri) {
        setSharedPayload(payload);
        clearInitialNativeShare();
      }
    });

    const urlSub = Linking.addEventListener("url", ({ url }) => {
      const payload = parseDeepLinkShare(url);
      if (payload) setSharedPayload(payload);
    });

    return () => {
      active = false;
      unsubNative();
      urlSub.remove();
    };
  }, []);

  const clearSharedPayload = useCallback(() => {
    setSharedPayload(null);
  }, []);

  return {
    sharedPayload,
    sharedText: sharedPayload?.text ?? null,
    clearSharedText: clearSharedPayload,
    clearSharedPayload,
  };
}
