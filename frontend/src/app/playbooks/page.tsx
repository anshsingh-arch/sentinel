"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { sentinelApi } from "@/lib/api-client";
import type { PlaybookItem, ThreatDomain } from "@/lib/types";

const DOMAINS: { value: ThreatDomain | "all"; label: string }[] = [
  { value: "all", label: "All Domains" },
  { value: "financial_scam", label: "Financial Scam" },
  { value: "honey_trap", label: "Honey-Trap" },
  { value: "sextortion", label: "Sextortion" },
  { value: "psychological_manipulation", label: "Psychological Manipulation" },
];

export default function PlaybooksPage() {
  const [domain, setDomain] = useState<ThreatDomain | "all">("all");
  const [playbooks, setPlaybooks] = useState<PlaybookItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      setError(null);
      try {
        setPlaybooks(await sentinelApi.listPlaybooks(domain === "all" ? undefined : domain));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load playbooks.");
      }
    };
    void load();
  }, [domain]);

  return (
    <AppShell>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold tracking-[0.14em] text-[var(--g)] uppercase">
            RAG Knowledge Base
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight md:text-4xl">
            Threat <em className="serif-accent">Playbooks</em>
          </h1>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {DOMAINS.map((d) => (
            <button
              key={d.value}
              type="button"
              onClick={() => setDomain(d.value)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                domain === d.value
                  ? "border-[var(--g)] bg-white/10 text-[var(--t)]"
                  : "border-[var(--line)] text-[var(--m)]"
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="sentinel-glass mb-6 border-[var(--a)] p-4 text-sm">
          {error}{" "}
          <Link href="/login" className="font-bold text-[var(--a)] underline">
            Sign in
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {playbooks.map((pb) => (
          <div key={pb.id} className="sentinel-glass p-6">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="sentinel-tag">{pb.domain}</span>
              <span className="font-mono text-[11px] text-[var(--m)]">{pb.tactic_code}</span>
            </div>
            <h2 className="mb-2 text-lg font-bold">{pb.title}</h2>
            <p className="mb-3 text-sm text-[var(--m)]">{pb.content}</p>
            <div className="rounded-xl border border-[var(--forest)] bg-black/30 p-3 text-xs text-[var(--mint)]">
              <b>Protection Guidance:</b> {pb.guidance}
            </div>
          </div>
        ))}
      </div>
    </AppShell>
  );
}
