import Constants from "expo-constants";
import { Platform } from "react-native";

export interface CrashContext {
  screen?: string;
  errorName?: string;
  componentStack?: string;
  appVersion?: string;
  platform?: string;
  releaseChannel?: string;
  osVersion?: string;
  isFatal?: boolean;
}

export interface ScrubbedCrashEvent {
  id: string;
  timestamp: string;
  name: string;
  message: string;
  stackPreview: string | null;
  context: CrashContext;
}

const ALLOWED_CONTEXT_KEYS = new Set<keyof CrashContext>([
  "screen",
  "errorName",
  "componentStack",
  "appVersion",
  "platform",
  "releaseChannel",
  "osVersion",
  "isFatal",
]);

const MAX_BUFFER_SIZE = 25;
const MAX_STRING_LENGTH = 240;

const BEARER_RE = /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi;
const JWT_RE = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g;
const URL_RE = /\bhttps?:\/\/[^\s"'<>]+/gi;
const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const UPI_RE = /\b[a-zA-Z0-9.\-_]{2,64}@[a-zA-Z]{2,20}\b/g;
const PAN_RE = /\b[A-Z]{5}\d{4}[A-Z]\b/g;
const AADHAAR_RE = /(?<!\d)\d{4}[\s-]?\d{4}[\s-]?\d{4}(?!\d)/g;
const PHONE_RE = /(?<!\d)(?:\+?\d{1,3}[\s-]?)?\d{10}(?!\d)/g;

let crashReportingEnabled = false;
const crashBuffer: ScrubbedCrashEvent[] = [];

/**
 * Redacts tokens, JWTs, URLs, emails, UPI handles, PAN, Aadhaar, and phone numbers
 * from diagnostic strings before storage or optional upload.
 */
export function scrubDiagnosticText(input: string): string {
  const scrubbed = input
    .replace(BEARER_RE, "Bearer [REDACTED]")
    .replace(JWT_RE, "[JWT_REDACTED]")
    .replace(URL_RE, "[URL_REDACTED]")
    .replace(EMAIL_RE, "[EMAIL_REDACTED]")
    .replace(UPI_RE, "[UPI_REDACTED]")
    .replace(PAN_RE, "[PAN_REDACTED]")
    .replace(AADHAAR_RE, "[AADHAAR_REDACTED]")
    .replace(PHONE_RE, "[PHONE_REDACTED]");
  if (scrubbed.length > MAX_STRING_LENGTH) {
    return `${scrubbed.slice(0, MAX_STRING_LENGTH)}…`;
  }
  return scrubbed;
}

/**
 * Retains strictly whitelisted diagnostic keys and drops any conversation/PII fields.
 */
export function sanitizeCrashContext(raw?: Record<string, unknown>): CrashContext {
  const safe: CrashContext = {};
  if (!raw) return safe;

  for (const [key, value] of Object.entries(raw)) {
    if (!ALLOWED_CONTEXT_KEYS.has(key as keyof CrashContext)) continue;
    if (key === "isFatal" && typeof value === "boolean") {
      safe.isFatal = value;
    } else if (typeof value === "string") {
      (safe as Record<string, string | boolean | undefined>)[key] = scrubDiagnosticText(value);
    }
  }
  return safe;
}

export function setCrashReportingEnabled(enabled: boolean): void {
  crashReportingEnabled = enabled;
  if (!enabled) {
    crashBuffer.length = 0;
  }
}

export function isCrashReportingEnabled(): boolean {
  return crashReportingEnabled;
}

export function getDiagnosticBreadcrumbCount(): number {
  return crashBuffer.length;
}

export function getCrashBufferSnapshot(): readonly ScrubbedCrashEvent[] {
  return [...crashBuffer];
}

export function clearCrashBuffer(): void {
  crashBuffer.length = 0;
}

function parseSentryDsn(dsn: string): { endpoint: string; key: string } | null {
  const trimmed = dsn.trim();
  const match = /^(https?):\/\/([^@]+)@([^/]+)\/(\d+)$/.exec(trimmed);
  if (!match) return null;
  const [, protocol, key, host, projectId] = match;
  if (!protocol || !key || !host || !projectId) return null;
  return {
    endpoint: `${protocol}://${host}/api/${projectId}/envelope/`,
    key,
  };
}

/**
 * Records a PII-scrubbed crash event ONLY when the user has opted in.
 * Never transmits conversation transcripts, screenshots, quotes, or personal identifiers.
 */
export function captureException(
  error: unknown,
  rawContext?: Record<string, unknown>,
): ScrubbedCrashEvent | null {
  if (!crashReportingEnabled) {
    return null;
  }

  const errObj = error instanceof Error ? error : new Error(String(error));
  const sanitizedCtx = sanitizeCrashContext({
    appVersion: Constants.expoConfig?.version ?? "1.0.0",
    platform: Platform.OS,
    releaseChannel: process.env.EXPO_PUBLIC_RELEASE_CHANNEL ?? "development",
    osVersion: String(Platform.Version ?? "unknown"),
    errorName: errObj.name,
    ...rawContext,
  });

  const event: ScrubbedCrashEvent = {
    id: `cr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    name: scrubDiagnosticText(errObj.name || "Error"),
    message: scrubDiagnosticText(errObj.message || "Unhandled error"),
    stackPreview: errObj.stack
      ? scrubDiagnosticText(errObj.stack.split("\n").slice(0, 4).join(" | "))
      : null,
    context: sanitizedCtx,
  };

  crashBuffer.push(event);
  if (crashBuffer.length > MAX_BUFFER_SIZE) {
    crashBuffer.shift();
  }

  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
  if (dsn && typeof fetch === "function") {
    const parsed = parseSentryDsn(dsn);
    if (parsed) {
      const header = JSON.stringify({ event_id: event.id, sent_at: event.timestamp });
      const itemHeader = JSON.stringify({ type: "event" });
      const body = JSON.stringify({
        platform: "javascript",
        level: sanitizedCtx.isFatal ? "fatal" : "error",
        release: `sentinel-mobile@${sanitizedCtx.appVersion ?? "1.0.0"}`,
        environment: sanitizedCtx.releaseChannel ?? "production",
        exception: {
          values: [{ type: event.name, value: event.message }],
        },
        tags: {
          screen: sanitizedCtx.screen ?? "unknown",
          os: sanitizedCtx.platform ?? Platform.OS,
        },
      });
      void fetch(parsed.endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-sentry-envelope",
          "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${parsed.key}`,
        },
        body: `${header}\n${itemHeader}\n${body}`,
      }).catch(() => {
        // Crash reporting must never throw or disrupt UX.
      });
    }
  }

  return event;
}
