"use client";

import { ArrowUpRight, FileText, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import AnalyzeWorkspace from "@/app/analyze/page";
import { AppShell } from "@/components/layout/AppShell";
import { APIError, sentinelApi } from "@/lib/api-client";
import type { MessageCreate, RiskAssessmentResult, SenderRole, ThreatDomain } from "@/lib/types";

function parsePastedTranscript(raw: string): MessageCreate[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.map((line) => {
    const match = /^([A-Za-z][A-Za-z0-9 ._-]{0,24}):\s+(.+)$/.exec(line);
    if (match) {
      const speaker = match[1].toLowerCase();
      const role: SenderRole =
        speaker === "you" || speaker === "me" || speaker === "user" ? "user" : "counterparty";
      return { sender_role: role, content: match[2].trim() };
    }
    return { sender_role: "counterparty", content: line };
  });
}

export default function AnalysePage() {
  const [view, setView] = useState<"paste" | "interactive">("paste");
  const [title, setTitle] = useState("Pasted Conversation Scan");
  const [rawTranscript, setRawTranscript] = useState("");
  const [focusCategory, setFocusCategory] = useState<"all" | ThreatDomain>("all");
  const [saveToHistory, setSaveToHistory] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RiskAssessmentResult | null>(null);

  if (view === "interactive") {
    return <AnalyzeWorkspace />;
  }

  const handlePasteScan = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parsePastedTranscript(rawTranscript);
    if (parsed.length === 0) {
      setError("Paste at least one message line to analyse.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      let assessment: RiskAssessmentResult;
      if (saveToHistory) {
        const conv = await sentinelApi.createConversation({
          title: title.trim() || "Pasted Conversation Scan",
          source_channel: "manual",
          messages: parsed,
        });
        assessment = await sentinelApi.analyse({ conversation_id: conv.id });
      } else {
        assessment = await sentinelApi.analyse({ messages: parsed });
      }
      setResult(assessment);
    } catch (err) {
      if (err instanceof APIError && err.status === 401) {
        setError("Sign in first so your Bearer JWT can authenticate the analysis request.");
      } else {
        setError(err instanceof Error ? err.message : "Conversation scan failed.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold tracking-[0.14em] text-[var(--g)] uppercase">
            Conversation Scanner
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight md:text-4xl">
            Analyse a <em className="serif-accent">Conversation</em>
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setView("paste")}
            className="rounded-full border border-[var(--g)] bg-white/10 px-4 py-2 text-xs font-bold text-[var(--t)]"
          >
            Paste Transcript
          </button>
          <button
            type="button"
            onClick={() => setView("interactive")}
            className="rounded-full border border-[var(--line)] px-4 py-2 text-xs font-bold text-[var(--m)] hover:text-[var(--t)]"
          >
            Manual / Live WS / Screenshot OCR
          </button>
        </div>
      </div>

      {error && (
        <div className="sentinel-glass mb-6 flex items-center justify-between gap-3 border-[var(--a)] p-4 text-sm">
          <span>{error}</span>
          <Link href="/login" className="text-xs font-bold text-[var(--a)] underline">
            Sign In
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <form onSubmit={(e) => void handlePasteScan(e)} className="sentinel-glass space-y-4 p-6">
          <div className="flex items-center gap-2 text-sm font-bold">
            <FileText className="h-4 w-4 text-[var(--g)]" />
            Paste Multi-Turn Conversation
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="scan-title" className="mb-1 block text-xs text-[var(--m)]">
                Scan Title
              </label>
              <input
                id="scan-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-[var(--line)] bg-black/40 px-3 py-2 text-xs text-[var(--t)]"
              />
            </div>
            <div>
              <label htmlFor="scan-focus" className="mb-1 block text-xs text-[var(--m)]">
                Detection Category Focus
              </label>
              <select
                id="scan-focus"
                value={focusCategory}
                onChange={(e) => setFocusCategory(e.target.value as "all" | ThreatDomain)}
                className="w-full rounded-xl border border-[var(--line)] bg-black/40 px-3 py-2 text-xs text-[var(--t)]"
              >
                <option value="all">All 4 Threat Engines (Recommended)</option>
                <option value="financial_scam">Financial Scam & UPI/Bank Fraud</option>
                <option value="honey_trap">Romance Scam & Honey-Trap</option>
                <option value="sextortion">Sextortion & Blackmail</option>
                <option value="psychological_manipulation">
                  Psychological Manipulation (9 PreScam Tactics)
                </option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="scan-raw" className="mb-1 block text-xs text-[var(--m)]">
              Conversation Lines (optional speaker prefix like &ldquo;Caller: ...&rdquo; or
              &ldquo;You: ...&rdquo;)
            </label>
            <textarea
              id="scan-raw"
              rows={8}
              value={rawTranscript}
              onChange={(e) => setRawTranscript(e.target.value)}
              placeholder={
                "Caller: I've never trusted anyone like this.\nCaller: Keep our plan between us.\nCaller: Can you send ₹20,000 tonight?"
              }
              className="w-full rounded-2xl border border-[var(--line)] bg-black/40 p-3.5 text-sm text-[var(--t)] placeholder:text-[var(--m)]/60"
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs text-[var(--m)]">
            <input
              type="checkbox"
              checked={saveToHistory}
              onChange={(e) => setSaveToHistory(e.target.checked)}
              className="accent-[var(--g)]"
            />
            Save report to my encrypted history (enables shareable report view at /analysis/[id])
          </label>

          <button type="submit" disabled={loading} className="sentinel-btn w-full text-xs">
            <Sparkles className="h-3.5 w-3.5" />
            {loading ? "Running Hybrid AI, Multi-Turn & RAG Pipeline..." : "Run Threat Analysis"}
          </button>
        </form>

        {/* Inline Result Preview */}
        <div className="sentinel-glass flex flex-col gap-4 p-6">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold">Analysis Output</span>
            {result && (
              <span className="rounded-full border border-[var(--a)] px-3 py-0.5 text-xs font-bold text-[var(--a)]">
                {result.severity} · {result.overall_score}/100
              </span>
            )}
          </div>

          {!result ? (
            <p className="my-auto py-12 text-center text-sm text-[var(--m)]">
              Paste a conversation on the left or switch to Manual / Live WebSocket / Screenshot OCR
              mode to begin.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-black/25 px-4 py-2.5 text-xs">
                <span className="text-[var(--m)]">Detected Category</span>
                <b className="text-[var(--a)] uppercase">
                  {(result.detected_category ?? "benign").replace(/_/g, " ")}
                </b>
              </div>

              {focusCategory !== "all" && (
                <p className="text-xs text-[var(--g)]">
                  Focus score ({focusCategory.replace(/_/g, " ")}):{" "}
                  <b>{result.domain_scores[focusCategory]}/100</b>
                </p>
              )}

              <p className="text-sm text-[var(--t)]">{result.summary_explanation}</p>

              {(result.psychological_tactics ?? []).length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {result.psychological_tactics?.map((t) => (
                    <span key={t} className="sentinel-tag bg-black/30">
                      {t}
                    </span>
                  ))}
                </div>
              )}

              <ul className="space-y-1.5 text-xs">
                {result.recommended_actions.slice(0, 4).map((act) => (
                  <li
                    key={act}
                    className="rounded-xl border border-[var(--line)] bg-black/25 px-3 py-2"
                  >
                    {act}
                  </li>
                ))}
              </ul>

              {saveToHistory && (
                <Link
                  href={`/analysis/${result.assessment_id}`}
                  className="sentinel-btn-alt mt-auto justify-center py-2 text-xs"
                >
                  Open Full Analysis Report
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
}
