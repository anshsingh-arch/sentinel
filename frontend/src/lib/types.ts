export type ThreatDomain =
  | "financial_scam"
  | "honey_trap"
  | "sextortion"
  | "psychological_manipulation";

export type Severity = "LOW" | "MODERATE" | "HIGH" | "CRITICAL";
export type AlertSeverity = "HIGH" | "CRITICAL";
export type ConfidenceBand = "LOW" | "MEDIUM" | "HIGH";
export type SourceChannel = "manual" | "whatsapp_export" | "sms" | "email" | "live_ws";
export type SenderRole = "user" | "counterparty" | "unknown";
export type AlertStatus = "open" | "acknowledged" | "dismissed";

export interface MessageCreate {
  sender_role: SenderRole;
  content: string;
  sent_at?: string | null;
}

export interface MessageItem {
  id: string;
  conversation_id: string;
  sequence_no: number;
  sender_role: SenderRole;
  content_redacted: string;
  language_hint: string;
  sent_at?: string | null;
  created_at: string;
}

export interface DomainScores {
  financial_scam: number;
  honey_trap: number;
  sextortion: number;
  psychological_manipulation: number;
}

export interface DetectedTactic {
  domain: ThreatDomain;
  tactic_code: string;
  signal_strength: number;
  evidence_quote: string;
  playbook_ref_id?: string | null;
}

export interface RiskAssessmentResult {
  assessment_id: string;
  conversation_id?: string | null;
  up_to_sequence_no: number;
  overall_score: number;
  severity: Severity;
  confidence_band: ConfidenceBand;
  domain_scores: DomainScores;
  escalation_delta: number;
  detected_tactics: DetectedTactic[];
  summary_explanation: string;
  recommended_actions: string[];
  degraded_mode: boolean;
  pipeline_version: string;
  created_at: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  source_channel: SourceChannel;
  status: "active" | "archived" | "deleted";
  latest_risk_score: number;
  latest_severity: Severity;
  message_count: number;
  created_at: string;
  updated_at: string;
}

export interface ConversationDetail extends ConversationSummary {
  messages: MessageItem[];
  latest_assessment?: RiskAssessmentResult | null;
}

export interface AlertItem {
  id: string;
  conversation_id: string;
  assessment_id: string;
  severity: AlertSeverity;
  status: AlertStatus;
  title: string;
  guidance_summary: string;
  created_at: string;
  resolved_at?: string | null;
}

export interface PlaybookItem {
  id: string;
  domain: ThreatDomain;
  tactic_code: string;
  title: string;
  content: string;
  guidance: string;
  version: string;
  updated_at: string;
}

export interface WSTicketResponse {
  ticket: string;
  expires_in_seconds: number;
  ws_path: string;
}

export type WSServerEvent =
  | { type: "analysis.started"; assessment_id: string; sequence_no: number }
  | {
      type: "analysis.partial";
      assessment_id: string;
      stage: "heuristics" | "classifier";
      provisional_score: number;
      flags: string[];
    }
  | { type: "analysis.completed"; assessment: RiskAssessmentResult }
  | { type: "alert.triggered"; alert: AlertItem }
  | { type: "error"; code: string; message: string }
  | { type: "pong"; ts: number };
