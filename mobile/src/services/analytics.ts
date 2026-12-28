import Constants from "expo-constants";
import { Platform } from "react-native";
import { scrubDiagnosticText } from "@/services/crashReporting";

export type AnalyticsEventName =
  | "app_opened"
  | "onboarding_completed"
  | "consent_saved"
  | "scan_initiated"
  | "scan_completed"
  | "financial_pause_shown"
  | "financial_pause_action"
  | "false_alarm_feedback"
  | "complaint_confirmed"
  | "complaint_exported"
  | "monitor_toggled"
  | "data_deleted"
  | "data_exported";

export type AnalyticsPrimitive = string | number | boolean;

export type AnalyticsProperties = Record<string, AnalyticsPrimitive>;

export interface SanitizedAnalyticsEvent {
  event: AnalyticsEventName;
  timestamp: string;
  properties: AnalyticsProperties;
}

const ALLOWED_PROPERTY_KEYS = new Set<string>([
  "screen",
  "ocr_source",
  "risk_level",
  "confidence_band",
  "category",
  "action",
  "retention_policy",
  "platform",
  "app_version",
  "duration_ms",
  "is_offline",
  "confirmed",
  "channel_count",
  "source_app",
]);

const MAX_QUEUE_SIZE = 100;

let analyticsEnabled = false;
const analyticsQueue: SanitizedAnalyticsEvent[] = [];

/**
 * Strips every non-allowlisted property key (e.g. transcript, message, quote,
 * phone, upi, email, name, handle, ocrText) and scrubs accidental PII from strings.
 */
export function sanitizeAnalyticsProperties(
  raw?: Record<string, unknown>,
): AnalyticsProperties {
  const safe: AnalyticsProperties = {
    platform: Platform.OS,
    app_version: Constants.expoConfig?.version ?? "1.0.0",
  };
  if (!raw) return safe;

  for (const [key, value] of Object.entries(raw)) {
    if (!ALLOWED_PROPERTY_KEYS.has(key)) continue;
    if (typeof value === "boolean") {
      safe[key] = value;
    } else if (typeof value === "number" && Number.isFinite(value)) {
      safe[key] = value;
    } else if (typeof value === "string") {
      safe[key] = scrubDiagnosticText(value).slice(0, 80);
    }
  }
  return safe;
}

export function setAnalyticsEnabled(enabled: boolean): void {
  analyticsEnabled = enabled;
  if (!enabled) {
    analyticsQueue.length = 0;
  }
}

export function isAnalyticsEnabled(): boolean {
  return analyticsEnabled;
}

export function getQueuedAnalyticsEvents(): readonly SanitizedAnalyticsEvent[] {
  return [...analyticsQueue];
}

export function clearAnalyticsQueue(): void {
  analyticsQueue.length = 0;
}

/**
 * Records an anonymous, content-free usage event ONLY when the user has opted in.
 * Conversation text, screenshots, quotes, and personal identifiers are structurally forbidden.
 */
export function trackEvent(
  event: AnalyticsEventName,
  rawProperties?: Record<string, unknown>,
): SanitizedAnalyticsEvent | null {
  if (!analyticsEnabled) {
    return null;
  }

  const sanitized: SanitizedAnalyticsEvent = {
    event,
    timestamp: new Date().toISOString(),
    properties: sanitizeAnalyticsProperties(rawProperties),
  };

  analyticsQueue.push(sanitized);
  if (analyticsQueue.length > MAX_QUEUE_SIZE) {
    analyticsQueue.shift();
  }

  const endpoint = process.env.EXPO_PUBLIC_ANALYTICS_ENDPOINT;
  if (endpoint && typeof fetch === "function") {
    void fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sanitized),
    }).catch(() => {
      // Analytics must never interrupt app UX.
    });
  }

  return sanitized;
}
