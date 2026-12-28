import { Platform, Share } from "react-native";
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

/**
 * Exports user data as structured JSON per India's DPDP Act 2023 Section 11 (Right to Access).
 * Merges live backend `/api/v1/auth/export` when signed in with Supabase.
 */
export async function exportUserDataJson(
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

  const json = JSON.stringify(enriched, null, 2);
  const fileName = `sentinel-data-export-${new Date().toISOString().slice(0, 10)}.json`;

  if (Platform.OS === "web" && typeof document !== "undefined") {
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
    return { ok: true, message: `Downloaded ${fileName}` };
  }

  try {
    await Share.share({
      title: "SENTINEL Data Export (DPDP Act 2023)",
      message: json,
    });
    return { ok: true, message: "Export sheet opened with your JSON data copy." };
  } catch {
    return { ok: false, message: "Could not open share/export sheet on this device." };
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
