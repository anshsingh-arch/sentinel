import { getAccessToken } from "@/lib/supabase";
import type {
  AlertItem,
  AlertStatus,
  ConversationDetail,
  ConversationSummary,
  ExtractedChatMessage,
  MessageCreate,
  OCRLanguage,
  PlaybookItem,
  RiskAssessmentResult,
  ScreenshotAnalyseResponse,
  ScreenshotExtractResponse,
  SessionDetailResponse,
  SourceChannel,
  ThreatDomain,
  WSTicketResponse,
} from "@/lib/types";

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");

export class APIError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });

  if (!res.ok) {
    let code = "HTTP_ERROR";
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as {
        error?: { code?: string; message?: string };
        detail?: string;
      };
      if (body.error?.code) code = body.error.code;
      if (body.error?.message) message = body.error.message;
      else if (typeof body.detail === "string") message = body.detail;
    } catch {
      // keep default error message
    }
    throw new APIError(res.status, code, message);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export const sentinelApi = {
  health: () =>
    request<{ status: string; environment: string; llm_provider: string }>("/api/v1/health"),

  listConversations: () =>
    request<{ items: ConversationSummary[]; total: number }>("/api/v1/conversations"),

  createConversation: (payload: {
    title: string;
    source_channel: SourceChannel;
    messages?: MessageCreate[];
  }) =>
    request<ConversationDetail>("/api/v1/conversations", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getConversation: (id: string) => request<ConversationDetail>(`/api/v1/conversations/${id}`),

  deleteConversation: (id: string) =>
    request<void>(`/api/v1/conversations/${id}`, { method: "DELETE" }),

  appendMessages: (id: string, messages: MessageCreate[], runAnalysis = true) =>
    request<{
      conversation_id: string;
      messages: ConversationDetail["messages"];
      assessment: RiskAssessmentResult | null;
    }>(`/api/v1/conversations/${id}/messages`, {
      method: "POST",
      body: JSON.stringify({ messages, run_analysis: runAnalysis }),
    }),

  analyzeEphemeral: (messages: MessageCreate[], windowSize = 10) =>
    request<RiskAssessmentResult>("/api/v1/analysis/ephemeral", {
      method: "POST",
      body: JSON.stringify({ messages, window_size: windowSize }),
    }),

  issueWsTicket: (conversationId: string) =>
    request<WSTicketResponse>("/api/v1/auth/ws-ticket", {
      method: "POST",
      body: JSON.stringify({ conversation_id: conversationId }),
    }),

  listAlerts: (status?: AlertStatus) =>
    request<AlertItem[]>(`/api/v1/alerts${status ? `?status=${status}` : ""}`),

  updateAlertStatus: (alertId: string, status: AlertStatus) =>
    request<AlertItem>(`/api/v1/alerts/${alertId}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),

  listPlaybooks: (domain?: ThreatDomain) =>
    request<PlaybookItem[]>(`/api/v1/playbooks${domain ? `?domain=${domain}` : ""}`),

  extractScreenshot: (file: File, language: OCRLanguage = "en", retainImage = false) => {
    const form = new FormData();
    form.append("file", file);
    form.append("language", language);
    form.append("retain_image", String(retainImage));
    return request<ScreenshotExtractResponse>("/api/v1/screenshots/extract", {
      method: "POST",
      body: form,
    });
  },

  analyseScreenshot: (payload: {
    upload_id?: string | null;
    raw_extracted_text: string;
    messages: ExtractedChatMessage[];
    retain_image: boolean;
  }) =>
    request<ScreenshotAnalyseResponse>("/api/v1/screenshots/analyse", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  createRealtimeSession: (title: string) =>
    request<SessionDetailResponse>("/api/v1/sessions", {
      method: "POST",
      body: JSON.stringify({ title }),
    }),

  getRealtimeSession: (sessionId: string) =>
    request<SessionDetailResponse>(`/api/v1/sessions/${sessionId}`),

  resumeRealtimeSession: (sessionId: string) =>
    request<SessionDetailResponse>(`/api/v1/sessions/${sessionId}/resume`, {
      method: "POST",
    }),

  endRealtimeSession: (sessionId: string) =>
    request<SessionDetailResponse>(`/api/v1/sessions/${sessionId}/end`, {
      method: "POST",
    }),

  deleteRealtimeSession: (sessionId: string) =>
    request<void>(`/api/v1/sessions/${sessionId}`, { method: "DELETE" }),
};
