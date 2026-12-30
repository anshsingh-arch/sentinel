"use client";

import { useEffect } from "react";
import { trackWebUsage } from "@/lib/usage-metrics";

const SESSION_FLAG = "sentinel_visit_tracked";

/**
 * Fires once per browser session when a visitor lands on SENTINEL web.
 */
export function VisitTracker() {
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(SESSION_FLAG)) return;
      window.sessionStorage.setItem(SESSION_FLAG, "1");
    } catch {
      // Proceed even if sessionStorage is restricted.
    }
    trackWebUsage("visit");
  }, []);

  return null;
}
