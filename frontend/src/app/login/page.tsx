"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { getSupabaseBrowserClient } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [devToken, setDevToken] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleSupabaseSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setStatusMsg(
        "Supabase env vars are not configured yet. Use the Local Dev JWT Token option below for local testing.",
      );
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setStatusMsg(error.message);
      return;
    }
    router.push("/analyze");
  };

  const handleSaveDevToken = () => {
    if (!devToken.trim()) return;
    window.localStorage.setItem("sentinel_dev_token", devToken.trim());
    setStatusMsg("Saved local dev Bearer token. Redirecting to Analyzer...");
    router.push("/analyze");
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-md">
        <div className="sentinel-glass p-7">
          <p className="text-xs font-bold tracking-[0.14em] text-[var(--g)] uppercase">
            Supabase Auth
          </p>
          <h1 className="mt-1 mb-5 text-2xl font-bold">
            Sign in to <em className="serif-accent">SENTINEL</em>
          </h1>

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

            <button type="submit" className="sentinel-btn w-full text-sm">
              Sign In
            </button>
          </form>

          <div className="mt-6 border-t border-[var(--line)] pt-5">
            <p className="mb-2 text-xs font-bold text-[var(--m)]">
              Local Development JWT (optional when testing FastAPI without Supabase)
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

          {statusMsg && <p className="mt-4 text-xs text-[var(--a)]">{statusMsg}</p>}
        </div>
      </div>
    </AppShell>
  );
}
