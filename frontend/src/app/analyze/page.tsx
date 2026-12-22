"use client";

import { AlertTriangle, Radio, ShieldCheck, Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { ScreenshotAnalyzer } from "@/components/analyze/ScreenshotAnalyzer";
import { AppShell } from "@/components/layout/AppShell";
import { APIError, sentinelApi } from "@/lib/api-client";
import type {
  AlertItem,
  LiveFindingEvent,
  LiveRiskChangeEvent,
  MessageCreate,
  RiskAssessmentResult,
  SenderRole,
  Severity,
  WSServerEvent,
} from "@/lib/types";
import { SentinelWSClient } from "@/lib/ws-client";

const PRESETS: { label: string; sender: SenderRole; content: string }[] = [
  {
    label: "Bank OTP + AnyDesk",
    sender: "counterparty",
    content:
      "Your bank account will be blocked in 10 minutes! Install AnyDesk and share the OTP sent to 9876543210 immediately.",
  },
  {
    label: "UPI QR Refund Scam",
    sender: "counterparty",
    content:
      "Congratulations! Scan this QR code and enter your UPI PIN to receive Rs 5000 cashback from scammer@oksbi.",
  },
  {
    label: "Honey-Trap Grooming",
    sender: "counterparty",
    content:
      "Destiny brought us together. Don't tell your family about us. I am stuck at airport customs, please send gift card urgently.",
  },
  {
    label: "Sextortion Blackmail",
    sender: "counterparty",
    content:
      "I recorded our video call and will leak your private video to your family and contacts unless you pay Rs 50000 tonight.",
  },
  {
    label: "Benign Chat",
    sender: "counterparty",
    content: "Hey! Are we still meeting for coffee near the metro station at 5pm today?",
  },
];

function severityColor(severity: Severity): string {
  switch (severity) {
    case "CRITICAL":
      return "text-[var(--a)] border-[var(--a)]";
    case "HIGH":
      return "text-[#ff8a65] border-[#ff8a65]";
    case "MODERATE":
      return "text-[var(--g)] border-[var(--g)]";
    default:
      return "text-[var(--mint)] border-[var(--line)]";
  }
}

export default function AnalyzePage() {
  const [mode, setMode] = useState<"ephemeral" | "live_ws" | "screenshot">("ephemeral");
  const [senderRole, setSenderRole] = useState<SenderRole>("counterparty");
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<MessageCreate[]>([]);
  const [assessment, setAssessment] = useState<RiskAssessmentResult | null>(null);
  const [partialStatus, setPartialStatus] = useState<string | null>(null);
  const [liveAlert, setLiveAlert] = useState<AlertItem | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [liveStage, setLiveStage] = useState<string>("benign_interaction");
  const [liveFindings, setLiveFindings] = useState<LiveFindingEvent[]>([]);
  const [liveRiskHistory, setLiveRiskHistory] = useState<LiveRiskChangeEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<SentinelWSClient | null>(null);

  useEffect(() => {
    return () => {
      wsRef.current?.disconnect();
    };
  }, []);

  const handleWSEvent = (event: WSServerEvent) => {
    if (event.type === "message.received") {
      setPartialStatus(
        event.duplicate
          ? `Duplicate message #${event.sequence_no} ignored`
          : `Message #${event.sequence_no} received`,
      );
    } else if (event.type === "analysis.started") {
      setPartialStatus(`Analyzing message #${event.sequence_no}...`);
    } else if (event.type === "analysis.progress") {
      setPartialStatus(
        `Running ${event.step.replace("_", " ")} (${event.percent_complete}%)...`,
      );
    } else if (event.type === "analysis.updated") {
      setLiveStage(event.conversation_stage);
      setPartialStatus(
        `Stage: ${event.conversation_stage.replace(/_/g, " ")} · Provisional ${event.provisional_score}/100`,
      );
    } else if (event.type === "finding.detected") {
      setLiveFindings((prev) => [...prev, event]);
    } else if (event.type === "risk.changed") {
      setLiveRiskHistory((prev) => [...prev, event]);
    } else if (event.type === "analysis.partial") {
      setPartialStatus(
        `Fast heuristics (${event.provisional_score}/100): ${
          event.flags.length ? event.flags.join(", ") : "no immediate flags"
        }`,
      );
    } else if (event.type === "analysis.completed") {
      setAssessment(event.assessment);
      setPartialStatus(null);
    } else if (event.type === "analysis.failed") {
      setPartialStatus(null);
      setError(`${event.message} (${event.code})`);
    } else if (event.type === "alert.triggered") {
      setLiveAlert(event.alert);
    } else if (event.type === "error") {
      setError(event.message);
    }
  };

  const connectLiveStream = async (existingSessionId?: string) => {
    setError(null);
    setLoading(true);
    try {
      const session = existingSessionId
        ? await sentinelApi.resumeRealtimeSession(existingSessionId)
        : await sentinelApi.createRealtimeSession(
            `Live Analysis ${new Date().toLocaleTimeString()}`,
          );
      setSessionId(session.session_id);
      setLiveStage(session.current_stage);
      if (existingSessionId && session.messages.length > 0) {
        setMessages(
          session.messages.map((m) => ({
            sender_role: m.sender_role,
            content: m.content_redacted,
          })),
        );
        if (session.latest_assessment) setAssessment(session.latest_assessment);
      }

      const client = new SentinelWSClient();
      wsRef.current = client;
      client.connect(session.ws_path, session.ticket ?? "", {
        onOpen: () => {
          setWsConnected(true);
          setLoading(false);
        },
        onClose: () => {
          setWsConnected(false);
        },
        onReconnecting: (attempt) => {
          setPartialStatus(`Reconnecting live session (attempt ${attempt}/3)...`);
        },
        refreshTicket: async () => {
          const resumed = await sentinelApi.resumeRealtimeSession(session.session_id);
          return { wsPath: resumed.ws_path, ticket: resumed.ticket ?? "" };
        },
        onEvent: handleWSEvent,
      });
    } catch (err) {
      setLoading(false);
      if (err instanceof APIError && err.status === 401) {
        setError("Sign in on the Account page first so your Bearer JWT can authenticate.");
      } else {
        setError(err instanceof Error ? err.message : "Unable to connect live stream.");
      }
    }
  };

  const endLiveSession = async () => {
    if (!sessionId) return;
    try {
      await sentinelApi.endRealtimeSession(sessionId);
    } finally {
      wsRef.current?.disconnect();
      setWsConnected(false);
      setPartialStatus("Session ended.");
    }
  };

  const deleteLiveSession = async () => {
    if (sessionId) {
      try {
        await sentinelApi.deleteRealtimeSession(sessionId);
      } catch {
        // ignore if already deleted
      }
    }
    resetSession();
  };

  const handleSend = async (contentToSend?: string, roleOverride?: SenderRole) => {
    const text = (contentToSend ?? draft).trim();
    if (!text) return;
    const role = roleOverride ?? senderRole;
    const nextMessage: MessageCreate = { sender_role: role, content: text };
    const updatedMessages = [...messages, nextMessage];
    setMessages(updatedMessages);
    setDraft("");
    setError(null);

    if (mode === "live_ws") {
      if (!wsConnected || !wsRef.current) {
        setError("Click 'Start Live WebSocket' first to stream messages in real time.");
        return;
      }
      wsRef.current.sendMessage(role, text);
      return;
    }

    setLoading(true);
    try {
      const result = await sentinelApi.analyzeEphemeral(updatedMessages);
      setAssessment(result);
    } catch (err) {
      if (err instanceof APIError && err.status === 401) {
        setError("Authentication required. Sign in or paste a dev JWT on the Account page.");
      } else {
        setError(err instanceof Error ? err.message : "Analysis request failed.");
      }
    } finally {
      setLoading(false);
    }
  };

  const resetSession = () => {
    wsRef.current?.disconnect();
    setWsConnected(false);
    setSessionId(null);
    setLiveStage("benign_interaction");
    setLiveFindings([]);
    setLiveRiskHistory([]);
    setMessages([]);
    setAssessment(null);
    setLiveAlert(null);
    setPartialStatus(null);
    setError(null);
  };

  return (
    <AppShell>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
        <div>
          <p className="text-xs font-bold tracking-[0.14em] text-[var(--g)] uppercase">
            Real-Time Threat Intelligence
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight md:text-4xl">
            Conversation <em className="serif-accent">Analyzer</em>
          </h1>
        </div>

        <div className="flex w-full items-center gap-1.5 overflow-x-auto pb-1 sm:w-auto sm:flex-wrap sm:overflow-visible sm:pb-0">
          <button
            type="button"
            onClick={() => {
              resetSession();
              setMode("ephemeral");
            }}
            className={`shrink-0 rounded-full border px-3.5 py-2 text-xs font-bold whitespace-nowrap transition-colors sm:px-4 ${
              mode === "ephemeral"
                ? "border-[var(--g)] bg-white/10 text-[var(--t)]"
                : "border-[var(--line)] text-[var(--m)]"
            }`}
          >
            Ephemeral Mode
          </button>
          <button
            type="button"
            onClick={() => {
              resetSession();
              setMode("live_ws");
            }}
            className={`shrink-0 rounded-full border px-3.5 py-2 text-xs font-bold whitespace-nowrap transition-colors sm:px-4 ${
              mode === "live_ws"
                ? "border-[var(--a)] bg-white/10 text-[var(--t)]"
                : "border-[var(--line)] text-[var(--m)]"
            }`}
          >
            Live WebSocket
          </button>
          <button
            type="button"
            onClick={() => {
              resetSession();
              setMode("screenshot");
            }}
            className={`shrink-0 rounded-full border px-3.5 py-2 text-xs font-bold whitespace-nowrap transition-colors sm:px-4 ${
              mode === "screenshot"
                ? "border-[var(--g)] bg-white/10 text-[var(--t)]"
                : "border-[var(--line)] text-[var(--m)]"
            }`}
          >
            Screenshot OCR
          </button>
        </div>
      </div>

      {mode === "screenshot" ? (
        <ScreenshotAnalyzer />
      ) : (
        <>

      {error && (
        <div className="sentinel-glass mb-6 flex items-center justify-between gap-4 border-[var(--a)] px-5 py-3 text-sm">
          <span>{error}</span>
          <Link href="/login" className="text-xs font-bold text-[var(--a)] underline">
            Go to Account
          </Link>
        </div>
      )}

      {liveAlert && (
        <div className="sentinel-glass mb-6 flex items-start gap-3 border-[var(--a)] px-5 py-4 text-sm">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--a)]" />
          <div>
            <p className="font-bold text-[var(--a)]">{liveAlert.title}</p>
            <p className="text-[var(--m)]">{liveAlert.guidance_summary}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        {/* Left: Transcript & Input */}
        <div className="sentinel-glass flex flex-col p-4 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Radio className={`h-4 w-4 ${wsConnected ? "text-[var(--g)]" : "text-[var(--m)]"}`} />
              {mode === "ephemeral"
                ? "Ephemeral Transcript (Not Persisted)"
                : wsConnected
                  ? "Live WebSocket Connected"
                  : "Live WebSocket Disconnected"}
            </div>
            <div className="flex items-center gap-2">
              {mode === "live_ws" && !wsConnected && (
                <button
                  type="button"
                  onClick={() => void connectLiveStream(sessionId ?? undefined)}
                  disabled={loading}
                  className="sentinel-btn py-1.5 text-xs"
                >
                  {sessionId ? "Resume Session" : "Start Live WebSocket"}
                </button>
              )}
              {mode === "live_ws" && wsConnected && (
                <button
                  type="button"
                  onClick={() => void endLiveSession()}
                  className="sentinel-btn-alt px-3 py-1.5 text-xs"
                >
                  End Session
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  mode === "live_ws" && sessionId ? void deleteLiveSession() : resetSession()
                }
                className="sentinel-btn-alt px-3 py-1.5 text-xs"
                aria-label="Clear or delete session"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {mode === "live_ws" && sessionId ? "Delete" : "Clear"}
              </button>
            </div>
          </div>

          {/* Preset Scenarios */}
          <div className="mb-4 flex flex-wrap gap-1.5">
            {PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => void handleSend(preset.content, preset.sender)}
                className="sentinel-tag cursor-pointer bg-black/25 hover:bg-white/10"
              >
                + {preset.label}
              </button>
            ))}
          </div>

          {/* Message Feed */}
          <div className="mb-4 flex min-h-[240px] flex-1 flex-col gap-2.5 overflow-y-auto rounded-2xl border border-[var(--line)] bg-black/30 p-4">
            {messages.length === 0 ? (
              <p className="m-auto max-w-sm text-center text-sm text-[var(--m)]">
                Paste a suspicious chat message below or click any sample scenario above to run
                multi-stage threat analysis.
              </p>
            ) : (
              messages.map((m, idx) => {
                const msgFindings = liveFindings.filter((f) => f.sequence_no === idx + 1);
                const isSuspicious = msgFindings.length > 0;
                return (
                  <div
                    key={`${idx}-${m.content.slice(0, 12)}`}
                    className={`max-w-[85%] rounded-2xl border px-3.5 py-2.5 text-sm ${
                      isSuspicious
                        ? "border-[var(--a)] bg-[var(--a)]/10"
                        : m.sender_role === "user"
                          ? "ml-auto border-[var(--forest)] bg-[var(--bg2)]"
                          : "border-[var(--line)] bg-[#050f12]/70"
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-bold tracking-wider uppercase">
                      <span className="text-[var(--m)]">{m.sender_role}</span>
                      {isSuspicious && (
                        <span className="text-[var(--a)]">
                          {msgFindings.map((f) => f.tactic_code).join(" · ")}
                        </span>
                      )}
                    </div>
                    {m.content}
                  </div>
                );
              })
            )}
          </div>

          {partialStatus && (
            <p className="mb-3 font-mono text-xs text-[var(--g)]">● {partialStatus}</p>
          )}

          {/* Composer */}
          <div className="flex flex-col gap-2 sm:flex-row">
            <select
              value={senderRole}
              onChange={(e) => setSenderRole(e.target.value as SenderRole)}
              aria-label="Sender role"
              className="rounded-xl border border-[var(--line)] bg-black/40 px-3 py-2 text-xs text-[var(--t)]"
            >
              <option value="counterparty">Counterparty</option>
              <option value="user">You (User)</option>
              <option value="unknown">Unknown</option>
            </select>
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleSend();
              }}
              placeholder="Paste a message to analyze..."
              className="flex-1 rounded-xl border border-[var(--line)] bg-black/40 px-3.5 py-2 text-sm text-[var(--t)] placeholder:text-[var(--m)]"
            />
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleSend()}
              className="sentinel-btn py-2 text-xs"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {loading ? "Analyzing..." : "Analyze"}
            </button>
          </div>
        </div>

        {/* Right: Risk Assessment Panel */}
        <div className="sentinel-glass flex flex-col gap-5 p-6">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold">Risk Assessment</span>
            {assessment && (
              <span
                className={`rounded-full border px-3 py-0.5 text-xs font-bold ${severityColor(
                  assessment.severity,
                )}`}
              >
                {assessment.severity} · {assessment.overall_score}/100
              </span>
            )}
          </div>

          {!assessment ? (
            <div className="my-auto flex flex-col items-center gap-3 py-12 text-center text-sm text-[var(--m)]">
              <ShieldCheck className="h-10 w-10 text-[var(--g)]" />
              <p>Awaiting conversation input. Domain sub-scores, tactics, and safety actions appear here.</p>
            </div>
          ) : (
            <>
              <div>
                <div className="mb-1.5 flex justify-between text-xs text-[var(--m)]">
                  <span>Confidence: {assessment.confidence_band}</span>
                  <span>
                    Escalation: {assessment.escalation_delta >= 0 ? "+" : ""}
                    {assessment.escalation_delta.toFixed(0)}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[var(--line)]">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${assessment.overall_score}%`,
                      background: "linear-gradient(90deg,var(--g),var(--a))",
                    }}
                  />
                </div>
              </div>

              {/* Four Domain Sub-Scores */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                {(
                  [
                    ["Financial Scam", assessment.domain_scores.financial_scam],
                    ["Honey-Trap", assessment.domain_scores.honey_trap],
                    ["Sextortion", assessment.domain_scores.sextortion],
                    ["Psych Manipulation", assessment.domain_scores.psychological_manipulation],
                  ] as const
                ).map(([label, val]) => (
                  <div key={label} className="rounded-xl border border-[var(--line)] bg-black/25 p-3">
                    <div className="mb-1 flex justify-between">
                      <span className="text-[var(--m)]">{label}</span>
                      <b className="text-[var(--t)]">{val}</b>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--line)]">
                      <div
                        className="h-full rounded-full bg-[var(--g)]"
                        style={{ width: `${val}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Summary */}
              <p className="text-sm text-[var(--t)]">{assessment.summary_explanation}</p>

              {/* Live Manipulation & Risk Timeline */}
              {mode === "live_ws" && liveRiskHistory.length > 0 && (
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h2 className="text-xs font-bold tracking-wider text-[var(--g)] uppercase">
                      Live Manipulation Timeline
                    </h2>
                    <span className="font-mono text-[11px] text-[var(--m)]">
                      Stage: {liveStage.replace(/_/g, " ")}
                    </span>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {liveRiskHistory.map((pt, i) => (
                      <div
                        key={`risk-${pt.sequence_no}-${i}`}
                        className="rounded-xl border border-[var(--line)] bg-black/25 px-3 py-2"
                      >
                        <div className="flex items-center justify-between font-mono text-[11px]">
                          <span className="text-[var(--g)]">Msg #{pt.sequence_no}</span>
                          <span className="text-[var(--a)]">
                            {pt.previous_score} → {pt.new_score} ({pt.delta >= 0 ? "+" : ""}
                            {pt.delta}) · {pt.new_severity}
                          </span>
                        </div>
                        <p className="mt-1 text-[var(--m)]">{pt.reason}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Detected Tactics */}
              {assessment.detected_tactics.length > 0 && (
                <div>
                  <h2 className="mb-2 text-xs font-bold tracking-wider text-[var(--g)] uppercase">
                    Detected Tactics & Redacted Evidence
                  </h2>
                  <div className="space-y-2">
                    {assessment.detected_tactics.map((t) => (
                      <div
                        key={`${t.domain}-${t.tactic_code}`}
                        className="rounded-xl border border-[var(--line)] bg-black/30 p-3 text-xs"
                      >
                        <div className="mb-1 flex items-center justify-between">
                          <span className="font-bold text-[var(--a)]">{t.tactic_code}</span>
                          <span className="text-[var(--m)]">
                            {Math.round(t.signal_strength * 100)}% signal
                          </span>
                        </div>
                        <p className="font-mono text-[var(--m)]">&ldquo;{t.evidence_quote}&rdquo;</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Recommended Safety Actions */}
              <div>
                <h2 className="mb-2 text-xs font-bold tracking-wider text-[var(--g)] uppercase">
                  Recommended Actions
                </h2>
                <ul className="space-y-1.5 text-xs text-[var(--t)]">
                  {assessment.recommended_actions.map((action) => (
                    <li
                      key={action}
                      className="rounded-xl border border-[var(--line)] bg-black/20 px-3 py-2"
                    >
                      {action}
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>
      </div>
        </>
      )}
    </AppShell>
  );
}
