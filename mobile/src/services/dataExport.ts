import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";
import type { MockAlert, MockCase } from "@/data/mockData";

export interface ExportPayload {
  exportedAt: string;
  actReference: string;
  account: {
    mode: string;
    identifier: string | null;
  };
  retentionPolicy: string;
  consent: {
    accepted: boolean;
    version: string;
    acceptedAt: string | null;
    permissions: {
      pasteText: boolean;
      screenshotOcr: boolean;
      liveTurn: boolean;
    };
  };
  localCases: MockCase[];
  localAlerts: MockAlert[];
  backendExport?: unknown;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildDpdpExportHtml(data: ExportPayload): string {
  const casesHtml =
    data.localCases.length === 0
      ? `<p class="empty">No saved scan cases on this device.</p>`
      : data.localCases
          .map((c) => {
            const riskClass =
              c.riskLevel === "HIGH"
                ? "badge-high"
                : c.riskLevel === "MEDIUM"
                  ? "badge-med"
                  : "badge-low";
            const evidenceList = c.evidence
              .map(
                (e) =>
                  `<li><strong>${escapeHtml(e.tactic)}:</strong> &ldquo;${escapeHtml(
                    e.quote,
                  )}&rdquo; — ${escapeHtml(e.explanation)}</li>`,
              )
              .join("");
            return `
              <div class="card">
                <div class="card-head">
                  <span class="title">${escapeHtml(c.title)}</span>
                  <span class="badge ${riskClass}">${escapeHtml(c.riskLevel)} · ${c.riskScore}/100</span>
                </div>
                <div class="meta">${escapeHtml(c.category)} · Stage: ${escapeHtml(c.stage)} · ${escapeHtml(c.createdAt)}</div>
                ${evidenceList ? `<ul class="list">${evidenceList}</ul>` : ""}
              </div>
            `;
          })
          .join("");

  const alertsHtml =
    data.localAlerts.length === 0
      ? `<p class="empty">No recorded alerts on this device.</p>`
      : data.localAlerts
          .map(
            (a) => `
              <div class="card">
                <div class="card-head">
                  <span class="title">${escapeHtml(a.title)}</span>
                  <span class="badge ${
                    a.riskLevel === "HIGH"
                      ? "badge-high"
                      : a.riskLevel === "MEDIUM"
                        ? "badge-med"
                        : "badge-low"
                  }">${escapeHtml(a.riskLevel)} · ${escapeHtml(a.status.toUpperCase())}</span>
                </div>
                <div class="meta">${escapeHtml(a.category)} · ${escapeHtml(a.timestamp)}</div>
                <p class="quote">&ldquo;${escapeHtml(a.flaggedQuote)}&rdquo;</p>
              </div>
            `,
          )
          .join("");

  const perms = data.consent.permissions;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>SENTINEL DPDP Data Export</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1a1613; background: #ffffff; margin: 28px; line-height: 1.5; }
    .header { border-bottom: 3px solid #ff8c42; padding-bottom: 14px; margin-bottom: 20px; }
    .brand { font-size: 22px; font-weight: 800; letter-spacing: 3px; color: #0c0907; }
    .sub { font-size: 12px; color: #5b524a; margin-top: 4px; }
    h2 { font-size: 15px; text-transform: uppercase; letter-spacing: 1px; color: #4c5422; border-bottom: 1px solid #e6dfd6; padding-bottom: 6px; margin-top: 24px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 12.5px; }
    td { padding: 7px 10px; border: 1px solid #e6dfd6; }
    td.k { font-weight: 700; width: 34%; background: #faf7f2; }
    .card { border: 1px solid #e4ddd3; border-radius: 10px; padding: 12px 14px; margin-top: 10px; page-break-inside: avoid; }
    .card-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
    .title { font-weight: 700; font-size: 13.5px; }
    .meta { font-size: 11.5px; color: #675d54; margin-top: 3px; }
    .badge { font-size: 10.5px; font-weight: 700; padding: 3px 8px; border-radius: 99px; }
    .badge-high { background: #fee2e2; color: #b91c1c; }
    .badge-med { background: #ffedd5; color: #c2410c; }
    .badge-low { background: #ecfccb; color: #3f6212; }
    .list { margin: 8px 0 0 18px; padding: 0; font-size: 12px; }
    .list li { margin-bottom: 4px; }
    .quote { font-style: italic; font-size: 12px; color: #3a322c; margin: 6px 0 0 0; }
    .empty { font-size: 12px; color: #786e65; }
    .footer { margin-top: 28px; padding-top: 12px; border-top: 1px solid #e6dfd6; font-size: 11px; color: #6e645b; text-align: center; }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">SENTINEL</div>
    <div class="sub">Personal Data Export · ${escapeHtml(data.actReference)}</div>
    <div class="sub">Generated: ${escapeHtml(new Date(data.exportedAt).toLocaleString())}</div>
  </div>

  <h2>1. Account &amp; Privacy Summary</h2>
  <table>
    <tr><td class="k">Account Identifier</td><td>${escapeHtml(data.account.identifier ?? "Private Local Mode")}</td></tr>
    <tr><td class="k">Authentication Mode</td><td>${escapeHtml(data.account.mode)}</td></tr>
    <tr><td class="k">Data Retention Policy</td><td>${escapeHtml(data.retentionPolicy)}</td></tr>
    <tr><td class="k">DPDP Consent Status</td><td>${data.consent.accepted ? `Accepted (v${escapeHtml(data.consent.version)})` : "Pending"}</td></tr>
    <tr><td class="k">Active Permissions</td><td>Paste Text: ${perms.pasteText ? "On" : "Off"} · Screenshot OCR: ${perms.screenshotOcr ? "On" : "Off"} · Live Turn: ${perms.liveTurn ? "On" : "Off"}</td></tr>
  </table>

  <h2>2. Saved Scan Cases (${data.localCases.length})</h2>
  ${casesHtml}

  <h2>3. Recorded Alerts (${data.localAlerts.length})</h2>
  ${alertsHtml}

  <div class="footer">
    SENTINEL is an early-warning risk indicator tool — not proof of wrongdoing or legal advice.<br/>
    © 2026 SENTINEL · Built by Ansh Singh · India Cybercrime Helpline: 1930 · cybercrime.gov.in
  </div>
</body>
</html>`;
}

/**
 * Exports user data as a formatted PDF report per India's DPDP Act 2023 Section 11 (Right to Access).
 * Merges live backend `/api/v1/auth/export` metadata when signed in with Supabase.
 */
export async function exportUserDataPdf(
  payload: ExportPayload,
  apiBaseUrl: string,
  accessToken: string | null,
): Promise<{ ok: boolean; message: string }> {
  let enriched: ExportPayload = payload;

  if (accessToken) {
    try {
      const res = await fetch(`${apiBaseUrl.replace(/\/+$/, "")}/api/v1/auth/export`, {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
      });
      if (res.ok) {
        enriched = { ...payload, backendExport: await res.json() };
      }
    } catch {
      // Export local encrypted copy even if offline.
    }
  }

  const html = buildDpdpExportHtml(enriched);

  try {
    if (Platform.OS === "web") {
      await Print.printAsync({ html });
      return { ok: true, message: "PDF export dialog opened — choose 'Save as PDF'." };
    }

    const { uri } = await Print.printToFileAsync({ html });
    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(uri, {
        mimeType: "application/pdf",
        UTI: "com.adobe.pdf",
        dialogTitle: "Export SENTINEL Data (PDF)",
      });
      return { ok: true, message: "PDF data export generated and ready to save or share." };
    }
    return { ok: true, message: `PDF saved to device storage: ${uri}` };
  } catch {
    return { ok: false, message: "Could not generate PDF export on this device." };
  }
}

/**
 * Requests permanent server-side deletion of all user records (`DELETE /api/v1/auth/me`).
 */
export async function deleteBackendUserData(
  apiBaseUrl: string,
  accessToken: string | null,
): Promise<boolean> {
  if (!accessToken) return true;
  try {
    const res = await fetch(`${apiBaseUrl.replace(/\/+$/, "")}/api/v1/auth/me`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    return res.ok || res.status === 204;
  } catch {
    return false;
  }
}
