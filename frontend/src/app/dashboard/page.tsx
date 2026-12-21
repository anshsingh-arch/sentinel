"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { sentinelApi } from "@/lib/api-client";
import type { ConversationSummary } from "@/lib/types";

export default function DashboardPage() {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await sentinelApi.listConversations();
      setConversations(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load conversations.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleDelete = async (id: string) => {
    await sentinelApi.deleteConversation(id);
    setConversations((prev) => prev.filter((c) => c.id !== id));
  };

  return (
    <AppShell>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold tracking-[0.14em] text-[var(--g)] uppercase">
            Protection Overview
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight md:text-4xl">
            Analyzed <em className="serif-accent">Conversations</em>
          </h1>
        </div>
        <Link href="/analyze" className="sentinel-btn text-xs">
          + New Analysis
        </Link>
      </div>

      {error && (
        <div className="sentinel-glass mb-6 border-[var(--a)] p-4 text-sm">
          {error}{" "}
          <Link href="/login" className="font-bold text-[var(--a)] underline">
            Sign in
          </Link>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-[var(--m)]">Loading conversations...</p>
      ) : conversations.length === 0 ? (
        <div className="sentinel-glass p-10 text-center">
          <p className="mb-4 text-sm text-[var(--m)]">
            No saved conversations yet. Start a live WebSocket stream or use Ephemeral Mode in the
            Analyzer.
          </p>
          <Link href="/analyze" className="sentinel-btn text-xs">
            Open Analyzer
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {conversations.map((conv) => (
            <div key={conv.id} className="sentinel-glass flex items-center justify-between p-5">
              <div>
                <h2 className="font-bold">{conv.title}</h2>
                <p className="mt-1 text-xs text-[var(--m)]">
                  {conv.message_count} message(s) · {conv.source_channel} · Risk{" "}
                  <b className="text-[var(--a)]">
                    {conv.latest_severity} ({conv.latest_risk_score}/100)
                  </b>
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleDelete(conv.id)}
                className="sentinel-btn-alt px-3 py-2 text-xs"
                aria-label={`Delete ${conv.title}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
