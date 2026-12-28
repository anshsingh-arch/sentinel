import { requireOptionalNativeModule, type EventSubscription } from "expo-modules-core";
import { Platform } from "react-native";

export type MonitoredAppKey = "whatsapp" | "instagram" | "snapchat";

export interface NativeMonitorConfig {
  enabled: boolean;
  paused: boolean;
  whatsapp: boolean;
  instagram: boolean;
  snapchat: boolean;
}

export interface NotificationMessageEvent {
  id: string;
  app: MonitoredAppKey;
  packageName: string;
  contact: string;
  text: string;
  timestamp: number;
}

interface SentinelNotificationMonitorNativeModule {
  isPermissionGranted: () => boolean;
  openNotificationListenerSettings: () => boolean;
  setConfig: (config: NativeMonitorConfig) => void;
  getConfig: () => NativeMonitorConfig;
  drainBufferedEvents: () => NotificationMessageEvent[];
  addListener: (
    eventName: "onNotificationMessage",
    listener: (event: NotificationMessageEvent) => void,
  ) => EventSubscription;
}

const nativeModule =
  Platform.OS === "android"
    ? requireOptionalNativeModule<SentinelNotificationMonitorNativeModule>(
        "SentinelNotificationMonitor",
      )
    : null;

export function isNativeNotificationMonitorAvailable(): boolean {
  return nativeModule !== null;
}

export function isNotificationPermissionGranted(): boolean {
  if (!nativeModule) return false;
  try {
    return Boolean(nativeModule.isPermissionGranted());
  } catch {
    return false;
  }
}

export function openNotificationSettings(): boolean {
  if (!nativeModule) return false;
  try {
    return Boolean(nativeModule.openNotificationListenerSettings());
  } catch {
    return false;
  }
}

export function syncNativeMonitorConfig(config: NativeMonitorConfig): void {
  if (!nativeModule) return;
  try {
    nativeModule.setConfig(config);
  } catch {
    // Ignore native bridge sync failures in non-dev environments.
  }
}

export function drainNativeBufferedEvents(): NotificationMessageEvent[] {
  if (!nativeModule) return [];
  try {
    const items = nativeModule.drainBufferedEvents();
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

export function subscribeToNotificationMessages(
  listener: (event: NotificationMessageEvent) => void,
): () => void {
  if (!nativeModule) return () => {};
  const sub = nativeModule.addListener("onNotificationMessage", listener);
  return () => {
    sub.remove();
  };
}
