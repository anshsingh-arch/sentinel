"use client";

import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  ExternalLink,
  GitBranch,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { AuthGuard } from "@/components/layout/AuthGuard";
import { sentinelApi } from "@/lib/api-client";
import type { ConversationDetail, MultiTurnIntelligence, RiskAssessmentResult } from "@/lib/types";

function ReportContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const assessmentId = params.id;

  const [assessment, setAssessment] = useState<RiskAssessmentResult | null>(null);
  const [conversation, setConversation] = useState<ConversationDetail | null>(null);
  const [timeline, setTimeline] = useState<MultiTurnIntelligence | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await sentinelApi.getAnalysis(assessmentId);
        if (!active) return;
        setAssessment(res);
        if (res.multiturn) setTimeline(res.multiturn);

        if (res.conversation_id) {
          const [conv, tl] = await Promise.all([
            sentinelApi.getConversation(res.conversation_id).catch(() => null),
            res.multiturn
              ? Promise.resolve(res.multiturn)
              : sentinelApi.getConversationTimeline(res.conversation_id).catch(() => null),
          ]);
          if (!active) return;
          if (conv) setConversation(conv);
          if (tl) setTimeline(tl);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Unable to load analysis report.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [assessmentId]);

  const handleDelete = async () => {
    if (!assessment?.conversation_id) return;
    await sentinelApi.deleteConversation(assessment.conversation_id);
    router.push("/history");
  };

  if (loading) {
    return (
      <div className="sentinel-glass p-8 text-center text-sm text-[var(--m)]">
        Loading analysis report...
      </div>
    );
  }

  if (error || !assessment) {
    return (
      <div className="sentinel-glass border-[var(--a)] p-6 text-sm">
        <p className="text-[var(--a)]">{error ?? "Analysis report not found."}</p>
        <Link href="/history" className="sentinel-btn-alt mt-4 inline-flex text-xs">
          Back to History
        </Link>
      </div>
    );
  }

  const suspiciousSeqs = new Set(
    (assessment.supporting_messages ?? []).map((m) => m.sequence_no),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/history"
          className="inline-flex items-center gap-1.5 text-xs text-[var(--m)] hover:text-[var(--t)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to History
        </Link>
        {assessment.conversation_id && (
          <button
            type="button"
            onClick={() => void handleDelete()}
            className="sentinel-btn-alt px-3.5 py-1.5 text-xs"
          >
            <Trash2 className="h-3.5 w-3.5 text-[var(--a)]" />
            Delete Conversation
          </button>
        )}
      </div>

      {/* Header Summary Card */}
      <div className="sentinel-glass grid grid-cols-1 gap-6 p-6 md:grid-cols-[0.8fr_1.2fr]">
        <div className="space-y-3 border-b border-[var(--line)] pb-5 md:border-r md:border-b-0 md:pr-6 md:pb-0">
          <p className="text-xs tracking-[0.14em] text-[var(--g)] uppercase">Risk Assessment</p>
          <div className="flex items-baseline gap-3">
            <span className="text-4xl font-bold text-[var(--a)]">{assessment.severity}</span>
            <span className="font-mono text-lg text-[var(--t)]">
              {assessment.overall_score}/100
            </span>
          </div>
          <p className="text-xs text-[var(--m)]">
            Category:{" "}
            <b className="text-[var(--t)] uppercase">
              {(assessment.detected_category ?? "benign").replace(/_/g, " ")}
            </b>{" "}
            · Confidence: {assessment.confidence_band}
          </p>
          {(assessment.psychological_tactics ?? []).length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {assessment.psychological_tactics?.map((t) => (
                <span key={t} className="sentinel-tag bg-black/30">
                  {t}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <h1 className="text-xl font-bold">
            {conversation?.title ?? "Individual Threat Analysis Report"}
          </h1>
          <p className="text-sm text-[var(--t)]">{assessment.summary_explanation}</p>
          <div>
            <h2 className="mb-2 text-xs font-bold tracking-wider text-[var(--g)] uppercase">
              Recommended Safety Actions
            </h2>
            <ul className="space-y-1.5 text-xs">
              {assessment.recommended_actions.map((act) => (
                <li
                  key={act}
                  className="rounded-xl border border-[var(--line)] bg-black/25 px-3 py-2"
                >
                  {act}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Highlighted Messages & Supporting Evidence */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="sentinel-glass p-6">
          <h2 className="mb-4 text-sm font-bold">Highlighted Messages (Redacted)</h2>
          {conversation && conversation.messages.length > 0 ? (
            <div className="space-y-2.5 text-xs">
              {conversation.messages.map((m) => {
                const flagged = suspiciousSeqs.has(m.sequence_no);
                return (
                  <div
                    key={m.id}
                    className={`rounded-xl border p-3 ${
                      flagged
                        ? "border-[var(--a)] bg-[var(--a)]/10"
                        : "border-[var(--line)] bg-black/25"
                    }`}
                  >
                    <div className="mb-1 flex justify-between text-[11px] text-[var(--m)]">
                      <span>
                        #{m.sequence_no} · {m.sender_role}
                      </span>
                      {flagged && (
                        <span className="font-bold text-[var(--a)]">Suspicious Indicator</span>
                      )}
                    </div>
                    <p className="text-[var(--t)]">{m.content_redacted}</p>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-[var(--m)]">
              Transcript was not stored (ephemeral analysis).
            </p>
          )}
        </div>

        <div className="sentinel-glass p-6">
          <h2 className="mb-4 text-sm font-bold">Supporting Evidence & Explanations</h2>
          {(assessment.supporting_messages ?? []).length === 0 ? (
            <p className="text-xs text-[var(--m)]">No suspicious evidence triggers recorded.</p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {assessment.supporting_messages?.map((ev, idx) => (
                <div
                  key={`${ev.sequence_no}-${ev.tactic_code}-${idx}`}
                  className="rounded-xl border border-[var(--line)] bg-black/25 p-3"
                >
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-bold text-[var(--a)]">
                      Msg #{ev.sequence_no} · {ev.tactic_code}
                    </span>
                    {ev.prescam_tactic && (
                      <span className="sentinel-tag text-[10px]">{ev.prescam_tactic}</span>
                    )}
                  </div>
                  <p className="font-mono text-[var(--g)]">&ldquo;{ev.evidence_quote}&rdquo;</p>
                  <p className="mt-1 text-[var(--m)]">{ev.explanation}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Multi-Turn Risk Timeline */}
      {timeline && timeline.timeline.length > 0 && (
        <div className="sentinel-glass p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold">Conversation Manipulation Timeline</h2>
            <span className="font-mono text-xs text-[var(--g)]">
              Current Stage: {timeline.progression.current_stage.replace(/_/g, " ")}
            </span>
          </div>
          <div className="space-y-2.5 text-xs">
            {timeline.timeline.map((pt) => (
              <div
                key={`tl-${pt.sequence_no}`}
                className="flex flex-col justify-between gap-2 rounded-xl border border-[var(--line)] bg-black/25 p-3.5 sm:flex-row sm:items-center"
              >
                <div>
                  <span className="font-mono font-bold text-[var(--g)]">
                    Turn #{pt.sequence_no}
                  </span>{" "}
                  ·{" "}
                  <span className="text-[var(--t)]">{pt.stage.replace(/_/g, " ")}</span>
                  <p className="mt-1 text-[var(--m)]">{pt.reason_for_change}</p>
                </div>
                <div className="shrink-0 font-mono text-xs">
                  <span className="font-bold text-[var(--a)]">{pt.risk_score}/100</span>{" "}
                  <span className="text-[var(--m)]">
                    ({pt.risk_delta >= 0 ? "+" : ""}
                    {pt.risk_delta})
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* RAG Verified Knowledge References & Knowledge Graph */}
      {assessment.rag_intelligence && (
        <div className="sentinel-glass space-y-5 p-6">
          <div className="flex items-center gap-2 text-sm font-bold">
            <BookOpen className="h-4 w-4 text-[var(--g)]" />
            Verified Fraud Intelligence & RAG References
          </div>

          <div className="rounded-xl border border-[var(--line)] bg-black/30 p-4 text-xs">
            <p className="font-semibold text-[var(--t)]">
              {assessment.rag_intelligence.ai_contextual_explanation}
            </p>
            <p className="mt-1.5 text-[11px] text-[var(--m)]">
              {assessment.rag_intelligence.separation_notice}
            </p>
          </div>

          {assessment.rag_intelligence.verified_sources.length > 0 && (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {assessment.rag_intelligence.verified_sources.map((src) => (
                <div
                  key={src.chunk_id}
                  className="rounded-xl border border-[var(--line)] bg-black/25 p-4 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-bold text-[var(--g)] hover:underline"
                    >
                      {src.source_title}
                      <ExternalLink className="ml-1 inline h-3 w-3" />
                    </a>
                    <span className="sentinel-tag shrink-0 text-[10px]">{src.jurisdiction}</span>
                  </div>
                  <p className="mt-2 text-[var(--t)]">{src.verified_excerpt}</p>
                  <p className="mt-2 text-[var(--mint)]">Official guidance: {src.official_guidance}</p>
                </div>
              ))}
            </div>
          )}

          {assessment.rag_intelligence.knowledge_graph_chains.length > 0 && (
            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold tracking-wider text-[var(--g)] uppercase">
                <GitBranch className="h-3.5 w-3.5" />
                Knowledge Graph Reasoning Chains
              </h3>
              <div className="space-y-2 text-xs">
                {assessment.rag_intelligence.knowledge_graph_chains.map((ch, idx) => (
                  <div
                    key={`${ch.tactic_code}-${idx}`}
                    className="rounded-xl border border-[var(--line)] bg-black/25 p-3 font-mono text-[11px]"
                  >
                    &ldquo;{ch.suspicious_phrase}&rdquo; → {ch.behavioural_signal} →{" "}
                    <span className="text-[var(--g)]">{ch.psychological_tactic}</span> →{" "}
                    <span className="text-[var(--a)]">{ch.scam_category}</span> →{" "}
                    <span className="text-[var(--mint)]">{ch.recommended_safety_action}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {assessment.degraded_mode && (
        <div className="sentinel-glass flex items-center gap-2 border-[var(--g)]/50 p-3 text-xs text-[var(--g)]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          Note: One or more external AI providers were unavailable during this scan; deterministic
          safety rules remained active.
        </div>
      )}
    </div>
  );
}

export default function AnalysisReportPage() {
  return (
    <AppShell>
      <AuthGuard>
        <ReportContent />
      </AuthGuard>
    </AppShell>
  );
}
