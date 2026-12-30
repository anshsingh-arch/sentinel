"use client";

const VISITOR_KEY = "sentinel_visitor_id_v1";
const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") || "http://127.0.0.1:8000";

function getOrCreateVisitorId(): string {
  try {
    const existing = window.localStorage.getItem(VISITOR_KEY);
    if (existing && existing.length >= 6) return existing;
    const created =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? `web-${crypto.randomUUID()}`
        : `web-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(VISITOR_KEY, created);
    return created;
  } catch {
    return `web-ephemeral-${Date.now()}`;
  }
}

/**
 * Fire-and-forget privacy-safe usage metric ping (`visit` or `signup`) to SENTINEL API.
 * Never blocks UI or throws.
 */
export function trackWebUsage(event: "visit" | "signup", userId?: string): void {
  if (typeof window === "undefined") return;
  const visitorId = getOrCreateVisitorId();
  void fetch(`${API_BASE}/api/v1/metrics/track`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      visitor_id: visitorId,
      platform: "web",
      event,
      user_id: userId ?? null,
    }),
    keepalive: true,
  }).catch(() => {
    // Silent fire-and-forget so offline/sleeping API never impacts UX.
  });
}
