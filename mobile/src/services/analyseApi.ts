import type { MockCase, MockMessage, ThreatCategory } from "@/data/mockData";
import type { RiskLevel } from "@/theme/tokens";

export type OcrSource = "text_paste" | "on_device_ocr" | "server_ocr" | "share_sheet";
export type ConfidenceBand = "LOW" | "MEDIUM" | "HIGH";
export type ConfidenceLabel = "Low Confidence" | "Medium Confidence" | "High Confidence";
export const RISK_DISCLAIMER_TEXT =
  "Risk indicator, not proof. SENTINEL highlights observable behavioural patterns and cannot prove legal guilt or criminal intent.";

export function formatConfidenceLabel(band: ConfidenceBand): ConfidenceLabel {
  if (band === "HIGH") return "High Confidence";
  if (band === "MEDIUM") return "Medium Confidence";
  return "Low Confidence";
}
export type AnalyseCategory =
  | "Financial Fraud"
  | "Romance Scam"
  | "Sextortion"
  | "Impersonation"
  | "Psychological Manipulation"
  | "Benign";

export interface AnalyseMessagePayload {
  sender_role: "user" | "counterparty" | "unknown";
  content: string;
}

export interface AnalyseApiRequest {
  transcript?: string;
  messages?: AnalyseMessagePayload[];
  ocr_source: OcrSource;
  language_hint?: string;
  ephemeral?: boolean;
}

export interface MessageEvidenceItem {
  sequence_no: number;
  sender_role: "user" | "counterparty" | "unknown";
  quoted_phrase: string;
  tactic: string;
  trigger_label: string;
  explanation: string;
  domain: string;
}

export interface TimelinePointItem {
  sequence_no: number;
  sender_role: "user" | "counterparty" | "unknown";
  stage: string;
  risk_score: number;
  risk_level: RiskLevel;
  risk_delta: number;
  detected_tactics: string[];
  reason_for_change: string;
}

export interface AnalyseApiResponse {
  analysis_id: string;
  risk_level: RiskLevel;
  risk_score: number;
  category: AnalyseCategory;
  manipulation_tactics: string[];
  message_evidence: MessageEvidenceItem[];
  timeline: TimelinePointItem[];
  recommended_actions: string[];
  summary: string;
  uncertainty_note: string;
  disclaimer?: string;
  confidence_band: ConfidenceBand;
  confidence_label?: ConfidenceLabel;
  confidence_score?: number;
  ocr_source: OcrSource;
  degraded_mode: boolean;
  model_version: string;
  created_at: string;
}

export type AnalyseApiErrorKind =
  | "offline"
  | "timeout"
  | "validation"
  | "rate_limited"
  | "abuse_blocked"
  | "server"
  | "network";

export class AnalyseApiError extends Error {
  readonly kind: AnalyseApiErrorKind;
  readonly statusCode?: number;

  constructor(kind: AnalyseApiErrorKind, message: string, statusCode?: number) {
    super(message);
    this.name = "AnalyseApiError";
    this.kind = kind;
    this.statusCode = statusCode;
  }
}

export const DEFAULT_API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL?.trim() || "https://sentinel-api-yf4c.onrender.com";

/**
 * Calls the SENTINEL backend POST /analyse endpoint with timeout & structured error mapping.
 */
export async function analyseConversationApi(
  baseUrl: string,
  payload: AnalyseApiRequest,
  options?: { signal?: AbortSignal; timeoutMs?: number },
): Promise<AnalyseApiResponse> {
  const endpoint = `${baseUrl.replace(/\/+$/, "")}/analyse`;
  const timeoutMs = options?.timeoutMs ?? 55_000;
  const controller = new AbortController();

  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const forwardAbort = () => controller.abort();
  options?.signal?.addEventListener("abort", forwardAbort);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!response.ok) {
      let detail = `Server returned HTTP ${response.status}.`;
      let errCode = "";
      try {
        const errJson = (await response.json()) as {
          detail?: unknown;
          error?: { code?: string; message?: string };
        };
        if (typeof errJson.detail === "string") {
          detail = errJson.detail;
        } else if (errJson.error?.message) {
          detail = errJson.error.message;
        }
        errCode = errJson.error?.code ?? "";
      } catch {
        // Keep generic HTTP error message.
      }
      if (response.status === 429 || errCode === "RATE_LIMIT_EXCEEDED" || errCode === "ABUSE_TARGET_LIMIT_EXCEEDED") {
        throw new AnalyseApiError("rate_limited", detail, response.status);
      }
      if (errCode === "ABUSE_PREVENTION_BLOCKED") {
        throw new AnalyseApiError("abuse_blocked", detail, response.status);
      }
      if (response.status === 400 || response.status === 422) {
        throw new AnalyseApiError("validation", detail, response.status);
      }
      throw new AnalyseApiError("server", detail, response.status);
    }

    return (await response.json()) as AnalyseApiResponse;
  } catch (err) {
    if (err instanceof AnalyseApiError) {
      throw err;
    }
    if (timedOut) {
      throw new AnalyseApiError(
        "timeout",
        "The server took too long to respond. If it was sleeping on free tier, please retry.",
      );
    }
    if (err instanceof Error && err.name === "AbortError") {
      throw err;
    }
    throw new AnalyseApiError(
      "network",
      "Could not reach the SENTINEL server. Check your internet connection or API URL.",
    );
  } finally {
    clearTimeout(timeoutId);
    options?.signal?.removeEventListener("abort", forwardAbort);
  }
}

function mapCategoryToThreatCategory(category: AnalyseCategory): ThreatCategory {
  if (category === "Psychological Manipulation") return "Financial Fraud";
  return category;
}

/**
 * Converts a live backend AnalyseApiResponse into a MockCase entry for the Cases tab.
 */
export function mapApiResponseToCase(
  res: AnalyseApiResponse,
  submittedMessages: AnalyseMessagePayload[],
): MockCase {
  const sourceLabels: Record<OcrSource, string> = {
    text_paste: "Pasted Chat",
    on_device_ocr: "On-Device OCR",
    server_ocr: "Server OCR",
    share_sheet: "Share Sheet",
  };

  const messages: MockMessage[] = submittedMessages.map((msg, idx) => {
    const seq = idx + 1;
    const hit = res.message_evidence.find((e) => e.sequence_no === seq);
    return {
      id: `live-msg-${res.analysis_id}-${seq}`,
      sender: msg.sender_role === "user" ? "user" : "counterparty",
      text: msg.content,
      time: `Turn ${seq}`,
      flagged: Boolean(hit),
      tactic: hit?.tactic,
    };
  });

  const lastStage =
    res.timeline[res.timeline.length - 1]?.stage ??
    (res.risk_level === "LOW" ? "Benign Conversation" : "Escalation Detected");

  return {
    id: res.analysis_id,
    title:
      res.category === "Benign"
        ? "Verified Scan — No Strong Threat"
        : `${res.category} — Analysed Scan`,
    category: mapCategoryToThreatCategory(res.category),
    sourceChannel: sourceLabels[res.ocr_source],
    riskLevel: res.risk_level,
    riskScore: res.risk_score,
    stage: lastStage,
    tactics: res.manipulation_tactics.slice(0, 4),
    summary: res.summary,
    evidence: res.message_evidence.map((ev, idx) => ({
      id: `ev-${res.analysis_id}-${idx}`,
      quote: ev.quoted_phrase,
      tactic: ev.tactic,
      explanation: ev.explanation,
    })),
    safetyActions: res.recommended_actions,
    messages,
    createdAt: "Just now",
  };
}
