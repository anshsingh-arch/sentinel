"use client";

import { Lock } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

import { getAccessToken } from "@/lib/supabase";

export function AuthGuard({ children }: { children: ReactNode }) {
  const [checked, setChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    let active = true;
    void getAccessToken().then((token) => {
      if (!active) return;
      setAuthenticated(Boolean(token));
      setChecked(true);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!checked) {
    return (
      <div className="sentinel-glass mx-auto max-w-lg p-8 text-center text-sm text-[var(--m)]">
        Verifying session...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="sentinel-glass mx-auto max-w-lg p-8 text-center">
        <Lock className="mx-auto mb-3 h-8 w-8 text-[var(--a)]" />
        <h2 className="text-xl font-bold">Sign in to access SENTINEL</h2>
        <p className="mt-2 text-sm text-[var(--m)]">
          Your conversations, risk timelines, and history are protected by Supabase authentication
          and row-level security.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/login" className="sentinel-btn text-xs">
            Sign In
          </Link>
          <Link href="/register" className="sentinel-btn-alt text-xs">
            Create Account
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
