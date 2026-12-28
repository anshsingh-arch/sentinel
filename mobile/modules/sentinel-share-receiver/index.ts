import { requireOptionalNativeModule, type EventSubscription } from "expo-modules-core";
import { Platform } from "react-native";

export interface IncomingNativeShare {
  text?: string;
  imageUri?: string;
  mimeType?: string;
}

interface SentinelShareReceiverNativeModule {
  getInitialShare: () => IncomingNativeShare | null;
  clearInitialShare: () => void;
  addListener: (
    eventName: "onShareReceived",
    listener: (payload: IncomingNativeShare) => void,
  ) => EventSubscription;
}

const nativeModule =
  Platform.OS === "android"
    ? requireOptionalNativeModule<SentinelShareReceiverNativeModule>("SentinelShareReceiver")
    : null;

export function getInitialNativeShare(): IncomingNativeShare | null {
  if (!nativeModule) return null;
  try {
    return nativeModule.getInitialShare();
  } catch {
    return null;
  }
}

export function clearInitialNativeShare(): void {
  if (!nativeModule) return;
  try {
    nativeModule.clearInitialShare();
  } catch {
    // Ignore safely.
  }
}

export function subscribeToNativeShares(
  listener: (payload: IncomingNativeShare) => void,
): () => void {
  if (!nativeModule) return () => {};
  const sub = nativeModule.addListener("onShareReceived", listener);
  return () => {
    sub.remove();
  };
}
