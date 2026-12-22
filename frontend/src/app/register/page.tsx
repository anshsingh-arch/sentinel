"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { WolfLogo } from "@/components/brand/WolfLogo";
import { AppShell } from "@/components/layout/AppShell";
import { sentinelApi } from "@/lib/api-client";
import { getSupabaseBrowserClient } from "@/lib/supabase";

export default function RegisterPage() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (password.length < 8) {
      setErrorMsg("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: displayName.trim() || undefined },
          },
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        if (data.session) {
          router.push("/dashboard");
        } else {
          setSuccessMsg(
            "Account created! Check your email inbox to confirm your address before signing in.",
          );
        }
        return;
      }
      // Local development fallback when Supabase env vars are not configured
      const res = await sentinelApi.devRegister(
        email,
        password,
        displayName.trim() || undefined,
      );
      window.localStorage.setItem("sentinel_dev_token", res.access_token);
      router.push("/dashboard");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-md py-4">
        <div className="sentinel-glass p-7">
          <div className="mb-4 flex items-center gap-2.5">
            <WolfLogo size={26} />
            <span className="text-xs font-bold tracking-[0.14em] text-[var(--g)] uppercase">
              Get Protected
            </span>
          </div>
          <h1 className="mb-1 text-2xl font-bold">
            Create your <em className="serif-accent">SENTINEL</em> account
          </h1>
          <p className="mb-6 text-xs text-[var(--m)]">
            Your scans are isolated with row-level security and user-controlled data deletion.
          </p>

          <form onSubmit={(e) => void handleRegister(e)} className="space-y-4">
            <div>
              <label htmlFor="displayName" className="mb-1 block text-xs text-[var(--m)]">
                Display Name (optional)
              </label>
              <input
                id="displayName"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="How should SENTINEL greet you?"
                className="w-full rounded-xl border border-[var(--line)] bg-black/40 px-3.5 py-2.5 text-sm text-[var(--t)]"
              />
            </div>

            <div>
              <label htmlFor="reg-email" className="mb-1 block text-xs text-[var(--m)]">
                Email
              </label>
              <input
                id="reg-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-[var(--line)] bg-black/40 px-3.5 py-2.5 text-sm text-[var(--t)]"
              />
            </div>

            <div>
              <label htmlFor="reg-password" className="mb-1 block text-xs text-[var(--m)]">
                Password (min 8 characters)
              </label>
              <input
                id="reg-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-[var(--line)] bg-black/40 px-3.5 py-2.5 text-sm text-[var(--t)]"
              />
            </div>

            <div>
              <label htmlFor="reg-confirm" className="mb-1 block text-xs text-[var(--m)]">
                Confirm Password
              </label>
              <input
                id="reg-confirm"
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-xl border border-[var(--line)] bg-black/40 px-3.5 py-2.5 text-sm text-[var(--t)]"
              />
            </div>

            <button type="submit" disabled={loading} className="sentinel-btn w-full text-sm">
              {loading ? "Creating Account..." : "Create Account"}
            </button>
          </form>

          {errorMsg && <p className="mt-4 text-xs text-[var(--a)]">{errorMsg}</p>}
          {successMsg && <p className="mt-4 text-xs text-[var(--g)]">{successMsg}</p>}

          <p className="mt-5 text-center text-xs text-[var(--m)]">
            Already have an account?{" "}
            <Link href="/login" className="font-semibold text-[var(--g)] hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </AppShell>
  );
}
