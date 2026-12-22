"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { WolfLogo } from "@/components/brand/WolfLogo";
import { AppShell } from "@/components/layout/AppShell";
import { sentinelApi } from "@/lib/api-client";
import { getSupabaseBrowserClient } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [devToken, setDevToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleSupabaseSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setLoading(true);
    try {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          setStatusMsg(error.message);
          return;
        }
        router.push("/dashboard");
        return;
      }
      // Local development fallback when Supabase env vars are not configured
      const res = await sentinelApi.devLogin(email, password);
      window.localStorage.setItem("sentinel_dev_token", res.access_token);
      router.push("/dashboard");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Sign in failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveDevToken = () => {
    if (!devToken.trim()) return;
    window.localStorage.setItem("sentinel_dev_token", devToken.trim());
    router.push("/dashboard");
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-md py-4">
        <div className="sentinel-glass p-7">
          <div className="mb-4 flex items-center gap-2.5">
            <WolfLogo size={26} />
            <span className="text-xs font-bold tracking-[0.14em] text-[var(--g)] uppercase">
              Supabase Auth
            </span>
          </div>
          <h1 className="mb-1 text-2xl font-bold">
            Sign in to <em className="serif-accent">SENTINEL</em>
          </h1>
          <p className="mb-6 text-xs text-[var(--m)]">
            Access your protected conversation scanner, timelines, and scan history.
          </p>

          <form onSubmit={(e) => void handleSupabaseSignIn(e)} className="space-y-4">
            <div>
              <label htmlFor="email" className="mb-1 block text-xs text-[var(--m)]">
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-[var(--line)] bg-black/40 px-3.5 py-2.5 text-sm text-[var(--t)]"
              />
            </div>

            <div>
              <label htmlFor="password" className="mb-1 block text-xs text-[var(--m)]">
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-[var(--line)] bg-black/40 px-3.5 py-2.5 text-sm text-[var(--t)]"
              />
            </div>

            <button type="submit" disabled={loading} className="sentinel-btn w-full text-sm">
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <p className="mt-4 text-center text-xs text-[var(--m)]">
            New to SENTINEL?{" "}
            <Link href="/register" className="font-semibold text-[var(--g)] hover:underline">
              Create an account
            </Link>
          </p>

          {process.env.NODE_ENV !== "production" && (
            <div className="mt-6 border-t border-[var(--line)] pt-5">
              <p className="mb-2 text-xs font-bold text-[var(--m)]">
                Local Development JWT (dev-only)
              </p>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={devToken}
                  onChange={(e) => setDevToken(e.target.value)}
                  placeholder="Paste Bearer JWT..."
                  className="flex-1 rounded-xl border border-[var(--line)] bg-black/40 px-3 py-2 text-xs text-[var(--t)]"
                />
                <button
                  type="button"
                  onClick={handleSaveDevToken}
                  className="sentinel-btn-alt px-3.5 py-2 text-xs"
                >
                  Save
                </button>
              </div>
            </div>
          )}

          {statusMsg && <p className="mt-4 text-xs text-[var(--a)]">{statusMsg}</p>}
        </div>
      </div>
    </AppShell>
  );
}
