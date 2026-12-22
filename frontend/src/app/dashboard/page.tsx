"use client";

import { Activity, AlertTriangle, ArrowUpRight, ShieldCheck, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { AuthGuard } from "@/components/layout/AuthGuard";
import { sentinelApi } from "@/lib/api-client";
import type { DashboardStatsResponse, HistoryItem, Severity } from "@/lib/types";

function severityBadge(sev: Severity): string {
  switch (sev) {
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

function DashboardContent() {
  const [stats, setStats] = useState<DashboardStatsResponse | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [statsRes, histRes] = await Promise.all([
        sentinelApi.getDashboardStats(),
        sentinelApi.getHistory({ limit: 12 }),
      ]);
      setStats(statsRes);
      setHistory(histRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard metrics.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleDeleteConversation = async (id: string) => {
    try {
      await sentinelApi.deleteConversation(id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete conversation.");
    }
  };

  // Compute real category averages strictly from actual scan history (never fabricated)
  const categoryAverages =
    history.length > 0
      ? ([
          [
            "Financial Scam",
            Math.round(
              history.reduce((acc, h) => acc + h.domain_scores.financial_scam, 0) / history.length,
            ),
          ],
          [
            "Honey-Trap / Romance",
            Math.round(
              history.reduce((acc, h) => acc + h.domain_scores.honey_trap, 0) / history.length,
            ),
          ],
          [
            "Sextortion / Blackmail",
            Math.round(
              history.reduce((acc, h) => acc + h.domain_scores.sextortion, 0) / history.length,
            ),
          ],
          [
            "Psychological Manipulation",
            Math.round(
              history.reduce((acc, h) => acc + h.domain_scores.psychological_manipulation, 0) /
                history.length,
            ),
          ],
        ] as const)
      : [];

  const trendPoints = [...history].reverse();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold tracking-[0.14em] text-[var(--g)] uppercase">
            Protection Overview
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight md:text-4xl">
            Threat <em className="serif-accent">Dashboard</em>
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/history" className="sentinel-btn-alt px-4 py-2 text-xs">
            View History
          </Link>
          <Link href="/analyse" className="sentinel-btn px-4 py-2 text-xs">
            + Analyse Conversation
          </Link>
        </div>
      </div>

      {error && (
        <div className="sentinel-glass flex items-center gap-3 border-[var(--a)] p-4 text-sm">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--a)]" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="sentinel-glass h-28 animate-pulse p-5" />
          ))}
        </div>
      ) : !stats || (stats.total_analyses === 0 && stats.total_conversations === 0) ? (
        <div className="sentinel-glass p-10 text-center">
          <ShieldCheck className="mx-auto mb-3 h-10 w-10 text-[var(--g)]" />
          <h2 className="text-lg font-bold">No scans recorded yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--m)]">
            SENTINEL never fabricates dashboard statistics. Paste a conversation, upload a
            screenshot, or start a live WebSocket stream to populate your real risk analytics.
          </p>
          <Link href="/analyse" className="sentinel-btn mt-6 inline-flex text-xs">
            Start First Scan
          </Link>
        </div>
      ) : (
        <>
          {/* KPI Grid */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <div className="sentinel-glass p-4 sm:p-5">
              <p className="text-xs text-[var(--m)]">Total Scans</p>
              <p className="mt-1.5 text-2xl font-bold sm:mt-2 sm:text-3xl">{stats.total_analyses}</p>
              <p className="mt-1 text-[11px] text-[var(--m)]">
                Across {stats.total_conversations} conversation(s)
              </p>
            </div>
            <div className="sentinel-glass p-4 sm:p-5">
              <p className="text-xs text-[var(--m)]">High / Critical Threats</p>
              <p className="mt-1.5 text-2xl font-bold text-[var(--a)] sm:mt-2 sm:text-3xl">
                {stats.high_or_critical_analyses}
              </p>
              <p className="mt-1 text-[11px] text-[var(--m)]">
                {stats.open_alerts} open alert(s)
              </p>
            </div>
            <div className="sentinel-glass p-4 sm:p-5">
              <p className="text-xs text-[var(--m)]">Average Risk Score</p>
              <p className="mt-1.5 text-2xl font-bold text-[var(--g)] sm:mt-2 sm:text-3xl">
                {Math.round(stats.average_risk_score)}
                <span className="text-sm text-[var(--m)] sm:text-base">/100</span>
              </p>
              <p className="mt-1 text-[11px] text-[var(--m)]">Real backend mean</p>
            </div>
            <div className="sentinel-glass p-4 sm:p-5">
              <p className="text-xs text-[var(--m)]">Active Sessions</p>
              <p className="mt-1.5 text-2xl font-bold sm:mt-2 sm:text-3xl">{stats.active_conversations}</p>
              <p className="mt-1 text-[11px] text-[var(--m)]">Protected by RLS</p>
            </div>
          </div>

          {/* Charts Row: Risk Distribution + Threat Categories + Score Trend */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Risk Distribution */}
            <div className="sentinel-glass p-6">
              <h2 className="mb-4 text-sm font-bold">Risk Distribution</h2>
              <div className="space-y-3 text-xs">
                {(["CRITICAL", "HIGH", "MODERATE", "LOW"] as Severity[]).map((sev) => {
                  const count = stats.severity_distribution[sev] ?? 0;
                  const pct =
                    stats.total_analyses > 0 ? Math.round((count / stats.total_analyses) * 100) : 0;
                  return (
                    <div key={sev}>
                      <div className="mb-1 flex justify-between">
                        <span className="font-semibold text-[var(--t)]">{sev}</span>
                        <span className="text-[var(--m)]">
                          {count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--line)]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${pct}%`,
                            background:
                              sev === "CRITICAL"
                                ? "var(--a)"
                                : sev === "HIGH"
                                  ? "#ff8a65"
                                  : sev === "MODERATE"
                                    ? "var(--g)"
                                    : "var(--mint)",
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Threat Category Averages */}
            <div className="sentinel-glass p-6">
              <h2 className="mb-4 text-sm font-bold">Threat Category Signal Means</h2>
              {categoryAverages.length === 0 ? (
                <p className="text-xs text-[var(--m)]">No completed analyses yet.</p>
              ) : (
                <div className="space-y-3 text-xs">
                  {categoryAverages.map(([label, score]) => (
                    <div key={label}>
                      <div className="mb-1 flex justify-between">
                        <span className="text-[var(--m)]">{label}</span>
                        <b className="text-[var(--t)]">{score}/100</b>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--line)]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[var(--g)] to-[var(--a)]"
                          style={{ width: `${score}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Trend Chart */}
            <div className="sentinel-glass flex flex-col p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-bold">Recent Risk Trend</h2>
                <Activity className="h-4 w-4 text-[var(--g)]" />
              </div>
              {trendPoints.length === 0 ? (
                <p className="my-auto text-xs text-[var(--m)]">No trend data yet.</p>
              ) : (
                <div className="mt-auto flex h-36 items-end gap-2 pt-2">
                  {trendPoints.map((pt) => (
                    <Link
                      key={pt.assessment_id}
                      href={`/analysis/${pt.assessment_id}`}
                      title={`${pt.conversation_title}: ${pt.overall_score}/100 (${pt.severity})`}
                      className="group flex flex-1 flex-col items-center gap-1"
                    >
                      <span className="font-mono text-[10px] text-[var(--m)] group-hover:text-[var(--t)]">
                        {pt.overall_score}
                      </span>
                      <div className="flex h-24 w-full items-end rounded-lg bg-black/30 p-0.5">
                        <div
                          className="w-full rounded-md transition-opacity group-hover:opacity-90"
                          style={{
                            height: `${Math.max(8, pt.overall_score)}%`,
                            background:
                              pt.overall_score >= 50
                                ? "linear-gradient(180deg, var(--a), #8b2d7d)"
                                : "linear-gradient(180deg, var(--g), var(--forest))",
                          }}
                        />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Recent Reports & Activity */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="sentinel-glass p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-bold">Recent Analysis Reports</h2>
                <Link href="/history" className="text-xs text-[var(--g)] hover:underline">
                  All reports
                </Link>
              </div>
              {history.length === 0 ? (
                <p className="text-xs text-[var(--m)]">No analysis reports yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {history.slice(0, 5).map((item) => (
                    <Link
                      key={item.assessment_id}
                      href={`/analysis/${item.assessment_id}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-black/25 p-3.5 transition-colors hover:border-[var(--g)]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{item.conversation_title}</p>
                        <p className="truncate text-xs text-[var(--m)]">
                          {item.summary_explanation}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${severityBadge(
                            item.severity,
                          )}`}
                        >
                          {item.overall_score}
                        </span>
                        <ArrowUpRight className="h-4 w-4 text-[var(--m)]" />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <div className="sentinel-glass p-6">
              <h2 className="mb-4 text-sm font-bold">Recent Activity & Conversations</h2>
              <div className="space-y-2.5">
                {stats.recent_conversations.map((conv) => (
                  <div
                    key={conv.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-black/25 p-3.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{conv.title}</p>
                      <p className="text-xs text-[var(--m)]">
                        {conv.message_count} msg(s) · {conv.source_channel} ·{" "}
                        <b className="text-[var(--a)]">
                          {conv.latest_severity} ({conv.latest_risk_score})
                        </b>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteConversation(conv.id)}
                      aria-label={`Delete ${conv.title}`}
                      className="rounded-lg border border-[var(--line)] p-2 text-[var(--m)] hover:border-[var(--a)] hover:text-[var(--a)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <AppShell>
      <AuthGuard>
        <DashboardContent />
      </AuthGuard>
    </AppShell>
  );
}
