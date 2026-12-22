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

export interface SupportingMessageEvidence {
  sequence_no: number;
  domain: ThreatDomain;
  tactic_code: string;
  evidence_quote: string;
  explanation: string;
  prescam_tactic?: string | null;
}

export interface RiskTimelinePoint {
  sequence_no: number;
  sender_role: SenderRole;
  stage: string;
  detected_tactics: string[];
  risk_score: number;
  severity: Severity;
  risk_delta: number;
  new_findings: string[];
  reason_for_change: string;
}

export interface ConversationProgressionMetrics {
  current_stage: string;
  stage_sequence: string[];
  tactic_transitions: string[];
  suspicious_request_count: number;
  urgency_escalation_count: number;
  secrecy_isolation_count: number;
  financial_demand_count: number;
  threat_escalation_count: number;
  peak_risk_score: number;
  risk_velocity: number;
}

export interface EarlyWarningPrediction {
  target: string;
  probability: number;
  alert_triggered: boolean;
  rationale: string;
}

export interface NextActionForecast {
  likely_next_action: string;
  likely_next_tactic: string;
  probability: number;
  rationale: string;
  is_research_estimate: boolean;
  disclaimer: string;
}

export interface MultiTurnIntelligence {
  timeline: RiskTimelinePoint[];
  progression: ConversationProgressionMetrics;
  early_warnings: EarlyWarningPrediction[];
  overall_early_warning_score: number;
  early_warning_triggered: boolean;
  next_action_forecast?: NextActionForecast | null;
  model_version: string;
}

export interface VerifiedSourceReference {
  chunk_id: string;
  source_title: string;
  url: string;
  publication_date?: string | null;
  retrieval_date: string;
  jurisdiction: string;
  source_version: string;
  source_type: string;
  reliability_assessment: string;
  domain: ThreatDomain;
  tactic_code: string;
  verified_excerpt: string;
  official_guidance: string;
  similarity: number;
}

export interface KnowledgeGraphChain {
  suspicious_phrase: string;
  behavioural_signal: string;
  psychological_tactic: string;
  scam_category: ThreatDomain;
  recommended_safety_action: string;
  tactic_code: string;
}

export interface RAGIntelligenceResult {
  verified_sources: VerifiedSourceReference[];
  ai_contextual_explanation: string;
  knowledge_graph_chains: KnowledgeGraphChain[];
  retrieval_model: string;
  embedding_dimension: number;
  prompt_injection_sanitized: boolean;
  separation_notice: string;
}

export interface KnowledgeSourceMetadata {
  source_id?: string | null;
  source_title: string;
  url: string;
  publication_date?: string | null;
  retrieval_date: string;
  jurisdiction: string;
  source_version: string;
  source_type: string;
  reliability_assessment: string;
}

export interface KnowledgeChunkRecord {
  chunk_id: string;
  source: KnowledgeSourceMetadata;
  domain: ThreatDomain;
  tactic_code: string;
  title: string;
  content: string;
  guidance: string;
  similarity: number;
  rank_score: number;
}

export interface DashboardStatsResponse {
  total_conversations: number;
  active_conversations: number;
  total_analyses: number;
  open_alerts: number;
  high_or_critical_analyses: number;
  average_risk_score: number;
  severity_distribution: Record<Severity, number>;
  recent_conversations: ConversationSummary[];
}

export interface HistoryItem {
  assessment_id: string;
  conversation_id: string;
  conversation_title: string;
  overall_score: number;
  severity: Severity;
  confidence_band: ConfidenceBand;
  domain_scores: DomainScores;
  summary_explanation: string;
  created_at: string;
}

export interface PaginatedHistoryResponse {
  items: HistoryItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface UserProfileResponse {
  user_id: string;
  role: string;
  display_name?: string | null;
  locale: string;
  ephemeral_default: boolean;
}

export interface RiskAssessmentResult {
  assessment_id: string;
  conversation_id?: string | null;
  up_to_sequence_no: number;
  overall_score: number;
  severity: Severity;
  detected_category?: ThreatDomain | "benign";
  confidence_band: ConfidenceBand;
  confidence_score?: number;
  domain_scores: DomainScores;
  escalation_delta: number;
  detected_tactics: DetectedTactic[];
  supporting_messages?: SupportingMessageEvidence[];
  psychological_tactics?: string[];
  summary_explanation: string;
  recommended_actions: string[];
  multiturn?: MultiTurnIntelligence | null;
  rag_intelligence?: RAGIntelligenceResult | null;
  degraded_mode: boolean;
  pipeline_version: string;
  created_at: string;
}

export type OCRLanguage = "en" | "hi" | "kn";

export interface ExtractedChatMessage {
  sequence_no: number;
  speaker_name?: string | null;
  sender_role: SenderRole;
  timestamp_raw?: string | null;
  content: string;
  confidence: number;
}

export interface ScreenshotExtractResponse {
  upload_id: string;
  mime_type: string;
  width: number;
  height: number;
  file_size_bytes: number;
  ocr_engine: string;
  language: OCRLanguage;
  raw_extracted_text: string;
  messages: ExtractedChatMessage[];
  quality_warnings: string[];
  retained: boolean;
  temp_file_deleted: boolean;
  storage_path?: string | null;
  retention_policy: string;
}

export interface ScreenshotAnalyseResponse {
  upload_id?: string | null;
  raw_extracted_text: string;
  corrected_messages: ExtractedChatMessage[];
  assessment: RiskAssessmentResult;
  retained: boolean;
  temp_file_deleted: boolean;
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

export interface SessionDetailResponse {
  session_id: string;
  title: string;
  status: "active" | "ended";
  message_count: number;
  latest_risk_score: number;
  latest_severity: Severity;
  current_stage: string;
  active_connections: number;
  messages: MessageItem[];
  latest_assessment?: RiskAssessmentResult | null;
  ws_path: string;
  ticket?: string | null;
  ticket_expires_in_seconds?: number | null;
  created_at: string;
  updated_at: string;
}

export interface LiveFindingEvent {
  sequence_no: number;
  domain: ThreatDomain;
  tactic_code: string;
  evidence_quote: string;
  explanation: string;
  prescam_tactic?: string | null;
}

export interface LiveRiskChangeEvent {
  sequence_no: number;
  previous_score: number;
  new_score: number;
  previous_severity: Severity;
  new_severity: Severity;
  delta: number;
  reason: string;
}

export type WSServerEvent =
  | {
      type: "message.received";
      session_id: string;
      client_msg_id: string;
      sequence_no: number;
      sender_role: SenderRole;
      content_redacted: string;
      duplicate: boolean;
    }
  | { type: "analysis.started"; assessment_id: string; sequence_no: number }
  | {
      type: "analysis.partial";
      assessment_id: string;
      stage: "heuristics" | "classifier";
      provisional_score: number;
      flags: string[];
    }
  | {
      type: "analysis.progress";
      assessment_id: string;
      sequence_no: number;
      step: "heuristics" | "multiturn_stage" | "ml_and_rag" | "scoring";
      percent_complete: number;
    }
  | {
      type: "analysis.updated";
      assessment_id: string;
      sequence_no: number;
      conversation_stage: string;
      psychological_tactics: string[];
      provisional_score: number;
    }
  | ({ type: "risk.changed" } & LiveRiskChangeEvent)
  | ({ type: "finding.detected" } & LiveFindingEvent)
  | { type: "analysis.completed"; assessment: RiskAssessmentResult }
  | {
      type: "analysis.failed";
      assessment_id: string;
      sequence_no: number;
      code: string;
      message: string;
      recoverable: boolean;
    }
  | { type: "alert.triggered"; alert: AlertItem }
  | { type: "error"; code: string; message: string }
  | { type: "pong"; ts: number };
