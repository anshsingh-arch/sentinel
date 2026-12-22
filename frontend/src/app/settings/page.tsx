"use client";

import { CheckCircle2, LogOut, Shield, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { AuthGuard } from "@/components/layout/AuthGuard";
import { sentinelApi } from "@/lib/api-client";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import type { UserProfileResponse } from "@/lib/types";

function SettingsContent() {
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfileResponse | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [locale, setLocale] = useState("en-IN");
  const [ephemeralDefault, setEphemeralDefault] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void sentinelApi
      .getProfile()
      .then((res) => {
        if (!active) return;
        setProfile(res);
        setDisplayName(res.display_name ?? "");
        setLocale(res.locale || "en-IN");
        setEphemeralDefault(res.ephemeral_default);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Unable to load profile.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    const handleDeleteAccountData = async () => {
    setError(null);
    setMessage(null);
    try {
      await sentinelApi.deleteAccountData();
      await handleSignOut();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete account data.");
    }
  };

  return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const updated = await sentinelApi.updateProfile({
        display_name: displayName.trim() || undefined,
        locale,
        ephemeral_default: ephemeralDefault,
      });
      setProfile(updated);
      setMessage("Privacy and account preferences saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    if (typeof window !== "undefined") {
      window.localStorage.removeItem("sentinel_dev_token");
    }
    router.push("/login");
  };

  const handleDeleteAccountData = async () => {
    setError(null);
    setMessage(null);
    try {
      await sentinelApi.deleteAccountData();
      await handleSignOut();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete account data.");
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <p className="text-xs font-bold tracking-[0.14em] text-[var(--g)] uppercase">
          Account & Privacy
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">
          Protection <em className="serif-accent">Settings</em>
        </h1>
      </div>

      {loading ? (
        <div className="sentinel-glass p-6 text-sm text-[var(--m)]">Loading settings...</div>
      ) : (
        <form onSubmit={(e) => void handleSave(e)} className="sentinel-glass space-y-5 p-6">
          <div className="flex items-center justify-between border-b border-[var(--line)] pb-4 text-xs">
            <span className="text-[var(--m)]">Authenticated User ID</span>
            <span className="font-mono text-[var(--t)]">{profile?.user_id ?? "—"}</span>
          </div>

          <div>
            <label htmlFor="s-name" className="mb-1 block text-xs text-[var(--m)]">
              Display Name
            </label>
            <input
              id="s-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-xl border border-[var(--line)] bg-black/40 px-3.5 py-2.5 text-sm text-[var(--t)]"
            />
          </div>

          <div>
            <label htmlFor="s-locale" className="mb-1 block text-xs text-[var(--m)]">
              Region / Guidance Jurisdiction
            </label>
            <select
              id="s-locale"
              value={locale}
              onChange={(e) => setLocale(e.target.value)}
              className="w-full rounded-xl border border-[var(--line)] bg-black/40 px-3.5 py-2.5 text-sm text-[var(--t)]"
            >
              <option value="en-IN">India (en-IN — includes 1930 Cybercrime Helpline)</option>
              <option value="en-US">United States (en-US)</option>
              <option value="en-GB">United Kingdom (en-GB)</option>
              <option value="global">Global</option>
            </select>
          </div>

          <label className="flex items-start gap-3 rounded-xl border border-[var(--line)] bg-black/25 p-4 text-xs">
            <input
              type="checkbox"
              checked={ephemeralDefault}
              onChange={(e) => setEphemeralDefault(e.target.checked)}
              className="mt-0.5 accent-[var(--g)]"
            />
            <span>
              <b className="block text-[var(--t)]">Ephemeral Analysis by Default</b>
              <span className="text-[var(--m)]">
                Analyse conversations in memory without persisting transcripts or screenshots unless
                you explicitly choose to save them.
              </span>
            </span>
          </label>

          {message && (
            <p className="flex items-center gap-2 text-xs text-[var(--g)]">
              <CheckCircle2 className="h-4 w-4" />
              {message}
            </p>
          )}
          {error && <p className="text-xs text-[var(--a)]">{error}</p>}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button type="submit" disabled={saving} className="sentinel-btn text-xs">
              {saving ? "Saving..." : "Save Preferences"}
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="sentinel-btn-alt px-4 py-2 text-xs"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </form>
      )}

      <div className="sentinel-glass p-6 text-xs text-[var(--m)]">
        <div className="mb-2 flex items-center gap-2 font-bold text-[var(--t)]">
          <Shield className="h-4 w-4 text-[var(--g)]" />
          Data Isolation & Account Erasure
        </div>
        <p>
          All stored conversations, messages, and risk reports are isolated per user via PostgreSQL
          Row-Level Security. You may erase all your stored SENTINEL data permanently below.
        </p>
        <button
          type="button"
          onClick={() => void handleDeleteAccountData()}
          className="sentinel-btn-alt mt-4 border-[var(--a)]/60 px-4 py-2 text-xs text-[var(--a)]"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Delete All My Data & Sign Out
        </button>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <AppShell>
      <AuthGuard>
        <SettingsContent />
      </AuthGuard>
    </AppShell>
  );
}
