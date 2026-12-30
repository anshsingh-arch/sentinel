"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useSentinelLoader } from "@/components/brand/SentinelLoader";
import { WolfLogo } from "@/components/brand/WolfLogo";
import "@/components/landing/landing.css";
import { sentinelApi } from "@/lib/api-client";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { trackWebUsage } from "@/lib/usage-metrics";

/**
 * Dedicated full-screen standalone Sign In page (no dashboard tab bar).
 * Triggers the 3D wolf-head refresh animation before opening and after sign-in completes,
 * then routes straight to /dashboard with the liquid-glass bubble active by default.
 */
export default function LoginPage() {
  const router = useRouter();
  const { show: showLoader, hide: hideLoader } = useSentinelLoader();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [devToken, setDevToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleSupabaseSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setLoading(true);
    showLoader();
    let succeeded = false;
    try {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          setStatusMsg(error.message);
          return;
        }
        succeeded = true;
        trackWebUsage("visit");
        router.push("/dashboard");
        return;
      }
      // Local development fallback when Supabase env vars are not configured
      const res = await sentinelApi.devLogin(email, password);
      window.localStorage.setItem("sentinel_dev_token", res.access_token);
      succeeded = true;
      trackWebUsage("visit");
      router.push("/dashboard");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Sign in failed.");
    } finally {
      setLoading(false);
      // On success, SentinelLoaderProvider automatically fades out after /dashboard mounts
      if (!succeeded) {
        hideLoader();
      }
    }
  };

  const handleSaveDevToken = () => {
    if (!devToken.trim()) return;
    showLoader();
    window.localStorage.setItem("sentinel_dev_token", devToken.trim());
    router.push("/dashboard");
  };

  const handleGlassMove = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--px", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--py", `${e.clientY - r.top}px`);
  };

  return (
    <div className="relative flex min-h-[100dvh] flex-col items-center justify-center px-4 py-10">
      {/* Minimal standalone top bar with 3D Back Arrow to landing page */}
      <div className="sl-header-wrap">
        <div className="sl-w">
          <div className="pointer-events-auto flex items-center justify-between">
            <div className="sl-brand-group">
              <Link
                href="/"
                className="sl-back3d"
                aria-label="Back to landing page"
                title="Back to Home"
              >
                <ArrowLeft size={16} strokeWidth={2.2} />
              </Link>
              <Link href="/" className="sl-logo">
                <WolfLogo size={30} />
                SENTINEL
              </Link>
            </div>
            <Link href="/register" className="sl-btn alt px-4 py-2 text-xs">
              Create Account
            </Link>
          </div>
        </div>
      </div>

      {/* Standalone Liquid-Glass Sign In Card */}
      <div className="relative z-10 w-full max-w-md pt-14">
        <div className="sl-glass p-7 sm:p-8" onPointerMove={handleGlassMove}>
          <div className="mb-4 flex items-center gap-2.5">
            <WolfLogo size={26} />
            <span className="text-xs font-bold tracking-[0.14em] text-[var(--g)] uppercase">
              Secure Sign In
            </span>
          </div>
          <h1 className="mb-1 text-2xl font-bold sm:text-3xl">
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

            <button type="submit" disabled={loading} className="sl-btn w-full text-sm">
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-[var(--m)]">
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
                  className="sl-btn alt px-3.5 py-2 text-xs"
                >
                  Save
                </button>
              </div>
            </div>
          )}

          {statusMsg && <p className="mt-4 text-xs text-[var(--a)]">{statusMsg}</p>}
        </div>
      </div>
    </div>
  );
}
