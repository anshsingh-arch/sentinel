"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { sentinelApi } from "@/lib/api-client";
import type { AlertItem, AlertStatus } from "@/lib/types";

export default function AlertsPage() {
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        setAlerts(await sentinelApi.listAlerts());
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load alerts.");
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const updateStatus = async (id: string, status: AlertStatus) => {
    const updated = await sentinelApi.updateAlertStatus(id, status);
    setAlerts((prev) => prev.map((a) => (a.id === id ? updated : a)));
  };

  return (
    <AppShell>
      <div className="mb-8">
        <p className="text-xs font-bold tracking-[0.14em] text-[var(--g)] uppercase">
          Active Warnings
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight md:text-4xl">
          Threat <em className="serif-accent">Alerts</em>
        </h1>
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
        <p className="text-sm text-[var(--m)]">Loading alerts...</p>
      ) : alerts.length === 0 ? (
        <div className="sentinel-glass p-10 text-center text-sm text-[var(--m)]">
          No high-severity alerts triggered yet.
        </div>
      ) : (
        <div className="space-y-4">
          {alerts.map((alert) => (
            <div
              key={alert.id}
              className="sentinel-glass flex flex-wrap items-center justify-between gap-4 p-5"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full border border-[var(--a)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--a)]">
                    {alert.severity}
                  </span>
                  <span className="text-xs text-[var(--m)] uppercase">{alert.status}</span>
                </div>
                <h2 className="mt-1.5 font-bold">{alert.title}</h2>
                <p className="mt-1 text-sm text-[var(--m)]">{alert.guidance_summary}</p>
              </div>

              {alert.status === "open" && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void updateStatus(alert.id, "acknowledged")}
                    className="sentinel-btn py-1.5 text-xs"
                  >
                    Acknowledge
                  </button>
                  <button
                    type="button"
                    onClick={() => void updateStatus(alert.id, "dismissed")}
                    className="sentinel-btn-alt py-1.5 text-xs"
                  >
                    Dismiss
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
