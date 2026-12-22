"use client";

import { BookOpen, ExternalLink, GitBranch, Search } from "lucide-react";
import { useEffect, useState } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { AuthGuard } from "@/components/layout/AuthGuard";
import { sentinelApi } from "@/lib/api-client";
import type {
  KnowledgeChunkRecord,
  KnowledgeGraphChain,
  KnowledgeSourceMetadata,
  ThreatDomain,
} from "@/lib/types";

function IntelligenceContent() {
  const [sources, setSources] = useState<KnowledgeSourceMetadata[]>([]);
  const [chains, setChains] = useState<KnowledgeGraphChain[]>([]);
  const [searchResults, setSearchResults] = useState<KnowledgeChunkRecord[]>([]);

  const [query, setQuery] = useState("");
  const [domain, setDomain] = useState<"all" | ThreatDomain>("all");
  const [jurisdiction, setJurisdiction] = useState("ALL");
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([sentinelApi.listKnowledgeSources(), sentinelApi.queryKnowledgeGraph()])
      .then(([srcRes, kgRes]) => {
        if (!active) return;
        setSources(srcRes);
        setChains(kgRes);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load fraud intelligence.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setError(null);
    try {
      const res = await sentinelApi.searchKnowledge({
        query: query.trim(),
        domain: domain === "all" ? null : domain,
        jurisdiction: jurisdiction === "ALL" ? null : jurisdiction,
        top_k: 6,
      });
      setSearchResults(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Knowledge search failed.");
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold tracking-[0.14em] text-[var(--g)] uppercase">
          Verified RAG & Knowledge Graph
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight md:text-4xl">
          Fraud <em className="serif-accent">Intelligence</em>
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[var(--m)]">
          Search verified official advisories, banking guidelines, and psychological manipulation
          chains powering SENTINEL&apos;s evidence-backed explanations.
        </p>
      </div>

      {/* Vector Search Bar */}
      <form
        onSubmit={(e) => void handleSearch(e)}
        className="sentinel-glass grid grid-cols-1 gap-3 p-4 md:grid-cols-[1.6fr_0.7fr_0.5fr_auto]"
      >
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--m)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search scam patterns (e.g. UPI QR refund, digital arrest, sextortion)..."
            className="w-full rounded-xl border border-[var(--line)] bg-black/40 py-2.5 pr-3 pl-9 text-xs text-[var(--t)]"
          />
        </div>
        <select
          value={domain}
          onChange={(e) => setDomain(e.target.value as "all" | ThreatDomain)}
          aria-label="Filter domain"
          className="rounded-xl border border-[var(--line)] bg-black/40 px-3 py-2 text-xs text-[var(--t)]"
        >
          <option value="all">All Domains</option>
          <option value="financial_scam">Financial Scam</option>
          <option value="honey_trap">Honey-Trap</option>
          <option value="sextortion">Sextortion</option>
          <option value="psychological_manipulation">Psychological</option>
        </select>
        <select
          value={jurisdiction}
          onChange={(e) => setJurisdiction(e.target.value)}
          aria-label="Filter jurisdiction"
          className="rounded-xl border border-[var(--line)] bg-black/40 px-3 py-2 text-xs text-[var(--t)]"
        >
          <option value="ALL">All Regions</option>
          <option value="IN">India (IN)</option>
          <option value="GLOBAL">Global</option>
        </select>
        <button type="submit" disabled={searching} className="sentinel-btn px-5 py-2 text-xs">
          {searching ? "Searching..." : "Search"}
        </button>
      </form>

      {error && (
        <div className="sentinel-glass border-[var(--a)] p-4 text-sm text-[var(--a)]">{error}</div>
      )}

      {/* Search Results */}
      {searchResults.length > 0 && (
        <div className="sentinel-glass space-y-3 p-6">
          <h2 className="text-sm font-bold text-[var(--g)]">
            Vector Search Matches ({searchResults.length})
          </h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {searchResults.map((chunk) => (
              <div
                key={chunk.chunk_id}
                className="rounded-xl border border-[var(--line)] bg-black/25 p-4 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-bold text-[var(--t)]">{chunk.title}</span>
                  <span className="font-mono text-[10px] text-[var(--g)]">
                    sim {(chunk.similarity * 100).toFixed(0)}%
                  </span>
                </div>
                <p className="mt-2 text-[var(--m)]">{chunk.content}</p>
                <p className="mt-2 text-[var(--mint)]">Guidance: {chunk.guidance}</p>
                <p className="mt-2 text-[11px] text-[var(--m)]">
                  Source:{" "}
                  <a
                    href={chunk.source.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[var(--g)] hover:underline"
                  >
                    {chunk.source.source_title}
                  </a>{" "}
                  ({chunk.source.jurisdiction})
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div className="sentinel-glass p-8 text-center text-sm text-[var(--m)]">
          Loading verified intelligence sources...
        </div>
      ) : (
        <>
          {/* Verified Sources */}
          <div className="sentinel-glass p-6">
            <div className="mb-4 flex items-center gap-2 text-sm font-bold">
              <BookOpen className="h-4 w-4 text-[var(--g)]" />
              Verified Knowledge Sources ({sources.length})
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {sources.map((src) => (
                <a
                  key={`${src.source_title}-${src.source_version}`}
                  href={src.url}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-xl border border-[var(--line)] bg-black/25 p-4 text-xs transition-colors hover:border-[var(--g)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-[var(--t)]">{src.source_title}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--g)]" />
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <span className="sentinel-tag text-[10px]">{src.jurisdiction}</span>
                    <span className="sentinel-tag text-[10px]">
                      {src.reliability_assessment.replace(/_/g, " ")}
                    </span>
                  </div>
                  <p className="mt-2 font-mono text-[10px] text-[var(--m)]">
                    v{src.source_version} · {src.source_type.replace(/_/g, " ")}
                  </p>
                </a>
              ))}
            </div>
          </div>

          {/* Knowledge Graph Chains */}
          <div className="sentinel-glass p-6">
            <div className="mb-4 flex items-center gap-2 text-sm font-bold">
              <GitBranch className="h-4 w-4 text-[var(--a)]" />
              Fraud Knowledge Graph Chains ({chains.length})
            </div>
            <div className="space-y-2.5 text-xs">
              {chains.map((ch, idx) => (
                <div
                  key={`${ch.tactic_code}-${idx}`}
                  className="rounded-xl border border-[var(--line)] bg-black/25 p-3.5"
                >
                  <p className="font-mono text-[11px] text-[var(--m)]">
                    <b className="text-[var(--t)]">&ldquo;{ch.suspicious_phrase}&rdquo;</b> →{" "}
                    {ch.behavioural_signal} →{" "}
                    <span className="text-[var(--g)]">{ch.psychological_tactic}</span> →{" "}
                    <span className="text-[var(--a)]">{ch.scam_category}</span>
                  </p>
                  <p className="mt-1.5 text-[var(--mint)]">
                    Safety action: {ch.recommended_safety_action}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function IntelligencePage() {
  return (
    <AppShell>
      <AuthGuard>
        <IntelligenceContent />
      </AuthGuard>
    </AppShell>
  );
}
