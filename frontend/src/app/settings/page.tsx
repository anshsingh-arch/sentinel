"use client";

import { CheckCircle2, FileDown, Lock, LogOut, Shield, ShieldCheck, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { AuthGuard } from "@/components/layout/AuthGuard";
import { sentinelApi } from "@/lib/api-client";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import type { UserProfileResponse } from "@/lib/types";

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function SettingsContent() {
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfileResponse | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [locale, setLocale] = useState("en-IN");
  const [ephemeralDefault, setEphemeralDefault] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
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

  const clearLocalSessionAndRedirect = async (globalScope = false) => {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut({ scope: globalScope ? "global" : "local" });
    }
    if (typeof window !== "undefined") {
      window.localStorage.removeItem("sentinel_dev_token");
    }
    router.push("/login");
  };

  const handleSignOut = async () => {
    try {
      await sentinelApi.logout();
    } catch {
      // Proceed with local & Supabase sign-out even if token already expired.
    }
    await clearLocalSessionAndRedirect(false);
  };

  const handleSignOutAllDevices = async () => {
    setError(null);
    setMessage(null);
    try {
      await sentinelApi.logoutAll();
    } catch {
      // Proceed with global Supabase revocation regardless.
    }
    await clearLocalSessionAndRedirect(true);
  };

  const handleExportPdf = async () => {
    setExporting(true);
    setError(null);
    setMessage(null);
    try {
      const data = await sentinelApi.exportMyData();
      const win = window.open("", "_blank", "width=820,height=900");
      if (!win) {
        setError("Popup blocked — please allow popups to save your PDF export.");
        return;
      }
      const convRows =
        data.conversations.length === 0
          ? "<p style='color:#666'>No stored conversations.</p>"
          : data.conversations
              .map(
                (c) =>
                  `<div style="border:1px solid #ddd;border-radius:8px;padding:12px;margin:10px 0;">
                    <strong>${escapeHtml(c.title)}</strong>
                    <div style="font-size:12px;color:#555;">Created: ${escapeHtml(c.created_at)} · Messages: ${c.messages.length}</div>
                  </div>`,
              )
              .join("");

      win.document.write(`<!doctype html><html><head><title>SENTINEL DPDP Data Export</title>
        <style>body{font-family:system-ui,sans-serif;padding:32px;color:#111;line-height:1.5}h1{letter-spacing:2px;margin:0}h2{margin-top:24px;border-bottom:1px solid #ddd;padding-bottom:6px;color:#4c5422}</style>
        </head><body>
        <h1>SENTINEL — Personal Data Export</h1>
        <p style="font-size:12px;color:#555">${escapeHtml(data.act_reference)} · Exported ${escapeHtml(data.exported_at)}</p>
        <h2>Account Profile</h2>
        <p><strong>User ID:</strong> ${escapeHtml(data.profile.user_id)}<br/>
        <strong>Display Name:</strong> ${escapeHtml(data.profile.display_name ?? "—")}<br/>
        <strong>Region:</strong> ${escapeHtml(data.profile.locale)}<br/>
        <strong>Ephemeral Default:</strong> ${data.profile.ephemeral_default ? "Enabled" : "Disabled"}</p>
        <h2>Stored Conversations (${data.conversations.length})</h2>${convRows}
        <h2>Alerts (${data.alerts.length})</h2>
        <p>${data.alerts.length} recorded alert(s).</p>
        </body></html>`);
      win.document.close();
      win.focus();
      win.print();
      setMessage("PDF export ready — choose 'Save as PDF' in the print dialog.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to export data.");
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteAccountData = async () => {
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        "Permanently delete all your stored SENTINEL conversations, reports, and sign out of all devices? This cannot be undone.",
      )
    ) {
      return;
    }
    setError(null);
    setMessage(null);
    try {
      await sentinelApi.deleteAccountData();
      await clearLocalSessionAndRedirect(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete account data.");
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <p className="text-xs font-bold tracking-[0.14em] text-[var(--g)] uppercase">
          Account &amp; Privacy
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">
          Protection <em className="serif-accent">Settings</em>
        </h1>
      </div>

      {/* Active Protection Layer Status */}
      <div className="sentinel-glass p-5 text-xs">
        <div className="mb-3 flex items-center gap-2 font-bold text-[var(--t)]">
          <ShieldCheck className="h-4 w-4 text-[var(--g)]" />
          Active User Protection Layer
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="sentinel-tag">JWT Signature &amp; Revocation Verified</span>
          <span className="sentinel-tag">PostgreSQL Row-Level Security (14/14)</span>
          <span className="sentinel-tag">AES-256-GCM Encryption at Rest</span>
          <span className="sentinel-tag">PII Redacted Before AI</span>
        </div>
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

      {/* User Control: Export PDF, Revoke All Sessions & Erase Data */}
      <div className="sentinel-glass space-y-4 p-6 text-xs text-[var(--m)]">
        <div className="flex items-center gap-2 font-bold text-[var(--t)]">
          <Shield className="h-4 w-4 text-[var(--g)]" />
          Full Data Control &amp; Session Security (DPDP Act 2023)
        </div>
        <p>
          Every conversation, message, and report is isolated to your verified JWT identity via
          PostgreSQL Row-Level Security. You control export, remote session revocation, and
          permanent erasure at any time.
        </p>
        <div className="flex flex-wrap gap-3 pt-1">
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportPdf()}
            className="sentinel-btn-alt px-4 py-2 text-xs"
          >
            <FileDown className="h-3.5 w-3.5" />
            {exporting ? "Preparing PDF..." : "Export My Data (PDF)"}
          </button>
          <button
            type="button"
            onClick={() => void handleSignOutAllDevices()}
            className="sentinel-btn-alt px-4 py-2 text-xs"
          >
            <Lock className="h-3.5 w-3.5" />
            Sign Out All Devices
          </button>
          <button
            type="button"
            onClick={() => void handleDeleteAccountData()}
            className="sentinel-btn-alt border-[var(--a)]/60 px-4 py-2 text-xs text-[var(--a)]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete All My Data &amp; Sign Out
          </button>
        </div>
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
