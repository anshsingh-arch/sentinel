"use client";

import { ArrowUpRight, Search, ShieldCheck, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { AuthGuard } from "@/components/layout/AuthGuard";
import { sentinelApi } from "@/lib/api-client";
import type { HistoryItem, Severity, ThreatDomain } from "@/lib/types";

function dominantCategory(item: HistoryItem): ThreatDomain | "benign" {
  const entries = Object.entries(item.domain_scores) as [ThreatDomain, number][];
  entries.sort((a, b) => b[1] - a[1]);
  return entries[0] && entries[0][1] >= 25 ? entries[0][0] : "benign";
}

function HistoryContent() {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [severityFilter, setSeverityFilter] = useState<"ALL" | Severity>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<"all" | ThreatDomain>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await sentinelApi.getHistory({
        limit: 100,
        min_severity: severityFilter === "ALL" ? undefined : severityFilter,
      });
      setItems(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load scan history.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [severityFilter]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const dom = dominantCategory(item);
      if (categoryFilter !== "all" && dom !== categoryFilter) return false;
      if (severityFilter !== "ALL" && item.severity !== severityFilter) return false;
      if (!q) return true;
      return (
        item.conversation_title.toLowerCase().includes(q) ||
        item.summary_explanation.toLowerCase().includes(q) ||
        dom.replace(/_/g, " ").includes(q)
      );
    });
  }, [items, categoryFilter, severityFilter, searchQuery]);

  const handleDelete = async (conversationId: string) => {
    try {
      await sentinelApi.deleteConversation(conversationId);
      setItems((prev) => prev.filter((i) => i.conversation_id !== conversationId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete conversation.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold tracking-[0.14em] text-[var(--g)] uppercase">
            Audit Trail
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight md:text-4xl">
            Scan <em className="serif-accent">History</em>
          </h1>
        </div>
        <Link href="/analyse" className="sentinel-btn px-4 py-2 text-xs">
          + New Scan
        </Link>
      </div>

      {/* Filters */}
      <div className="sentinel-glass grid grid-cols-1 gap-3 p-4 md:grid-cols-[1.4fr_0.8fr_0.8fr]">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--m)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title, summary, or threat category..."
            className="w-full rounded-xl border border-[var(--line)] bg-black/40 py-2 pr-3 pl-9 text-xs text-[var(--t)]"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as "all" | ThreatDomain)}
          aria-label="Filter by threat category"
          className="rounded-xl border border-[var(--line)] bg-black/40 px-3 py-2 text-xs text-[var(--t)]"
        >
          <option value="all">All Categories</option>
          <option value="financial_scam">Financial Scam</option>
          <option value="honey_trap">Honey-Trap / Romance</option>
          <option value="sextortion">Sextortion</option>
          <option value="psychological_manipulation">Psychological Manipulation</option>
        </select>
        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value as "ALL" | Severity)}
          aria-label="Filter by severity"
          className="rounded-xl border border-[var(--line)] bg-black/40 px-3 py-2 text-xs text-[var(--t)]"
        >
          <option value="ALL">All Risk Levels</option>
          <option value="CRITICAL">Critical</option>
          <option value="HIGH">High</option>
          <option value="MODERATE">Moderate</option>
          <option value="LOW">Low</option>
        </select>
      </div>

      {error && (
        <div className="sentinel-glass border-[var(--a)] p-4 text-sm text-[var(--a)]">{error}</div>
      )}

      {loading ? (
        <div className="sentinel-glass p-8 text-center text-sm text-[var(--m)]">
          Loading scan history...
        </div>
      ) : filtered.length === 0 ? (
        <div className="sentinel-glass p-10 text-center">
          <ShieldCheck className="mx-auto mb-3 h-9 w-9 text-[var(--g)]" />
          <p className="text-sm text-[var(--m)]">
            No matching scan reports found. Adjust your filters or run a new analysis.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const cat = dominantCategory(item);
            return (
              <div
                key={item.assessment_id}
                className="sentinel-glass flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate font-bold">{item.conversation_title}</h2>
                    <span className="sentinel-tag text-[10px] uppercase">
                      {cat.replace(/_/g, " ")}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-xs text-[var(--m)]">{item.summary_explanation}</p>
                  <p className="font-mono text-[11px] text-[var(--m)]">
                    {new Date(item.created_at).toLocaleString()} · Risk{" "}
                    <b className="text-[var(--a)]">
                      {item.severity} ({item.overall_score}/100)
                    </b>
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <Link
                    href={`/analysis/${item.assessment_id}`}
                    className="sentinel-btn-alt px-3.5 py-2 text-xs"
                  >
                    Open Report
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item.conversation_id)}
                    aria-label={`Delete conversation ${item.conversation_title}`}
                    title="Delete conversation and linked screenshots"
                    className="rounded-xl border border-[var(--line)] p-2 text-[var(--m)] hover:border-[var(--a)] hover:text-[var(--a)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function HistoryPage() {
  return (
    <AppShell>
      <AuthGuard>
        <HistoryContent />
      </AuthGuard>
    </AppShell>
  );
}
