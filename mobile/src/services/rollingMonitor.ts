import type { AnalyseApiRequest } from "@/services/analyseApi";
import type { IoniconsName, RiskLevel } from "@/theme/tokens";
import { redactClientPii } from "@/utils/piiRedact";

export type MonitorAppId = "whatsapp" | "instagram" | "snapchat";

export const MAX_TURNS_PER_CONTACT = 8;
export const DEDUP_WINDOW_MS = 60_000;
export const MAX_AUDIT_LOG = 50;

export interface MonitoredAppMeta {
  id: MonitorAppId;
  label: string;
  packages: string;
  icon: IoniconsName;
}

export const MONITORED_APPS: MonitoredAppMeta[] = [
  {
    id: "whatsapp",
    label: "WhatsApp",
    packages: "com.whatsapp / com.whatsapp.w4b",
    icon: "logo-whatsapp",
  },
  {
    id: "instagram",
    label: "Instagram",
    packages: "com.instagram.android",
    icon: "logo-instagram",
  },
  {
    id: "snapchat",
    label: "Snapchat",
    packages: "com.snapchat.android",
    icon: "logo-snapchat",
  },
];

export interface RollingTurn {
  id: string;
  rawText: string;
  redactedText: string;
  timestamp: number;
}

export interface ContactRollingThread {
  threadKey: string;
  app: MonitorAppId;
  contactDisplay: string;
  turns: RollingTurn[];
  latestRiskLevel: RiskLevel;
  latestRiskScore: number;
  latestTactics: string[];
  updatedAt: number;
}

export interface ReadAuditEntry {
  id: string;
  timestamp: number;
  app: MonitorAppId;
  contactDisplay: string;
  rawText: string;
  redactedText: string;
  sentToBackend: boolean;
  statusNote: string;
  riskLevel?: RiskLevel;
  riskScore?: number;
  tactics: string[];
}

export function buildThreadKey(app: MonitorAppId, contact: string): string {
  return `${app}:${contact.trim().toLowerCase() || "unknown"}`;
}

export function isDuplicateNotification(
  existing: ContactRollingThread | undefined,
  text: string,
  timestamp: number,
): boolean {
  if (!existing) return false;
  const normalized = text.trim();
  return existing.turns.some(
    (turn) =>
      turn.rawText.trim() === normalized && Math.abs(timestamp - turn.timestamp) <= DEDUP_WINDOW_MS,
  );
}

export function appendTurnToThread(
  existing: ContactRollingThread | undefined,
  app: MonitorAppId,
  contactDisplay: string,
  rawText: string,
  timestamp: number,
  eventId: string,
): { thread: ContactRollingThread; redactedText: string } {
  const redaction = redactClientPii(rawText.trim());
  const nextTurn: RollingTurn = {
    id: eventId,
    rawText: rawText.trim(),
    redactedText: redaction.redactedText,
    timestamp,
  };

  const mergedTurns = [...(existing?.turns ?? []), nextTurn].slice(-MAX_TURNS_PER_CONTACT);
  const thread: ContactRollingThread = {
    threadKey: buildThreadKey(app, contactDisplay),
    app,
    contactDisplay,
    turns: mergedTurns,
    latestRiskLevel: existing?.latestRiskLevel ?? "LOW",
    latestRiskScore: existing?.latestRiskScore ?? 0,
    latestTactics: existing?.latestTactics ?? [],
    updatedAt: timestamp,
  };

  return { thread, redactedText: redaction.redactedText };
}

export function buildRedactedRollingPayload(thread: ContactRollingThread): AnalyseApiRequest {
  return {
    messages: thread.turns.map((turn) => ({
      sender_role: "counterparty",
      content: turn.redactedText,
    })),
    ocr_source: "share_sheet",
    language_hint: "en",
    ephemeral: true,
  };
}
