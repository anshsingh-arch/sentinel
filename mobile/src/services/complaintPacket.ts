import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";
import type { MockCase } from "@/data/mockData";

export interface SuspectIdentifiers {
  phones: string[];
  handles: string[];
  upiIds: string[];
  links: string[];
  emails: string[];
}

export interface PlatformReportGuide {
  platform: string;
  steps: string[];
}

export interface SupportResource {
  title: string;
  value: string;
  description: string;
  href: string;
}

export interface ComplaintPacket {
  packetId: string;
  caseId: string;
  generatedAt: string;
  confirmedByUser: true;
  category: string;
  title: string;
  riskScore: number;
  stage: string;
  isSextortion: boolean;
  moneyLost: boolean;
  suspectIdentifiers: SuspectIdentifiers;
  amounts: string[];
  incidentDates: string[];
  timeline: { time: string; sender: string; text: string; tactic?: string }[];
  evidenceQuotes: { quote: string; tactic: string; explanation: string }[];
  screenshotRefs: string[];
  excludeMediaNotice: string | null;
  sextortionSupportResources: SupportResource[];
  cybercrimeGuidance: {
    portalUrl: string;
    category: string;
    subCategory: string;
    narrativeText: string;
  };
  helpline1930Note: string;
  bankDisputeText: string;
  platformSteps: PlatformReportGuide[];
}

const PHONE_RE = /(?<!\d)(?:\+?91[\s-]?)?[6-9]\d{9}(?!\d)|\+\d{1,3}[\s-]?\d{3,4}[\s-]?\d{3,4}[\s-]?\d{3,4}/g;
const UPI_RE =
  /\b[a-zA-Z0-9.\-_]{2,64}@(?:ok(?:axis|hdfcbank|icici|sbi)|ybl|ibl|axl|paytm|upi|apl|sbi|hdfcbank|icici|kotak|barodampay)\b/gi;
const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const HANDLE_RE = /(?<![A-Za-z0-9._%+-])@[a-zA-Z0-9._]{3,30}\b/g;
const URL_RE = /\b(?:https?:\/\/|upi:\/\/pay\?)[^\s<>"']+/gi;
const AMOUNT_RE = /(?:₹|rs\.?|inr)\s?[\d,]+(?:\.\d{1,2})?/gi;

export const SEXTORTION_SUPPORT_RESOURCES: SupportResource[] = [
  {
    title: "StopNCII.org",
    value: "Intimate image hash protection",
    description:
      "Free, private tool that generates a hash on your device so participating platforms can block uploads without seeing your photo.",
    href: "https://stopncii.org",
  },
  {
    title: "Tele-MANAS (India 24×7 Support)",
    value: "14416",
    description: "Free, confidential mental health & crisis counselling helpline by MoHFW, India.",
    href: "tel:14416",
  },
  {
    title: "iCall Psychosocial Helpline",
    value: "9152987821",
    description: "Confidential emotional support from trained counsellors (TISS).",
    href: "tel:9152987821",
  },
  {
    title: "cybercrime.gov.in",
    value: "Anonymous & Women/Children Reporting",
    description:
      "File a formal online complaint without paying extortionists. Do not attach intimate images unnecessarily.",
    href: "https://cybercrime.gov.in",
  },
];

export const PLATFORM_REPORT_GUIDES: PlatformReportGuide[] = [
  {
    platform: "WhatsApp",
    steps: [
      "Open the chat → tap the contact name at the top.",
      "Scroll down → tap 'Report contact' and keep 'Block contact' enabled.",
      "Export threat text only (avoid forwarding intimate media).",
    ],
  },
  {
    platform: "Instagram",
    steps: [
      "Open the profile or DM thread → tap ⋮ / ⓘ.",
      "Select 'Report' → choose 'Scam or fraud' or 'Threatening to share private images'.",
      "Set your account to Private and hide your followers list immediately.",
    ],
  },
  {
    platform: "Snapchat",
    steps: [
      "Press and hold the offending message or open the profile menu.",
      "Tap 'Report' → choose 'Harassment, Blackmail or Scam'.",
      "Block the account after noting the username.",
    ],
  },
  {
    platform: "Telegram",
    steps: [
      "Open the profile → tap ⋮ → 'Report' → 'Fraud / Scam' or 'Blackmail'.",
      "Note the @username and user ID before blocking and leaving the chat.",
    ],
  },
];

function unique(values: string[]): string[] {
  return Array.from(new Set(values.map((v) => v.trim()).filter(Boolean)));
}

export function extractSuspectIdentifiers(caseItem: MockCase): SuspectIdentifiers {
  const corpus = [
    caseItem.title,
    ...caseItem.messages.filter((m) => m.sender !== "user").map((m) => m.text),
    ...caseItem.evidence.map((e) => e.quote),
  ].join("\n");

  const upiIds = unique(corpus.match(UPI_RE) ?? []);
  const emails = unique(corpus.match(EMAIL_RE) ?? []);
  const upiLower = new Set(upiIds.map((u) => u.toLowerCase()));
  const emailLower = new Set(emails.map((e) => e.toLowerCase()));

  const handles = unique(corpus.match(HANDLE_RE) ?? []).filter(
    (h) => !upiLower.has(h.toLowerCase()) && !emailLower.has(h.toLowerCase()),
  );
  const phones = unique(corpus.match(PHONE_RE) ?? []);
  const links = unique(corpus.match(URL_RE) ?? []);

  return { phones, handles, upiIds, links, emails };
}

export function extractAmountsAndDates(caseItem: MockCase): {
  amounts: string[];
  incidentDates: string[];
} {
  const corpus = [
    caseItem.title,
    ...caseItem.messages.map((m) => m.text),
    ...caseItem.evidence.map((e) => e.quote),
  ].join("\n");

  const amounts = unique(corpus.match(AMOUNT_RE) ?? []);
  const incidentDates = unique([
    caseItem.createdAt,
    ...caseItem.messages.map((m) => m.time),
  ]);
  return { amounts, incidentDates };
}

export interface BuildComplaintOptions {
  confirmed: boolean;
  moneyLost?: boolean;
  suspectOverrides?: Partial<SuspectIdentifiers>;
  customAmounts?: string[];
}

/**
 * Generates a structured complaint packet ONLY after explicit user confirmation.
 * Throws if `confirmed !== true` so complaints can never be built silently.
 */
export function buildComplaintPacket(
  caseItem: MockCase,
  options: BuildComplaintOptions,
): ComplaintPacket {
  if (options.confirmed !== true) {
    throw new Error("Explicit user confirmation is required before generating a complaint packet.");
  }

  const extractedIds = extractSuspectIdentifiers(caseItem);
  const suspectIdentifiers: SuspectIdentifiers = {
    phones: unique([...(options.suspectOverrides?.phones ?? extractedIds.phones)]),
    handles: unique([...(options.suspectOverrides?.handles ?? extractedIds.handles)]),
    upiIds: unique([...(options.suspectOverrides?.upiIds ?? extractedIds.upiIds)]),
    links: unique([...(options.suspectOverrides?.links ?? extractedIds.links)]),
    emails: unique([...(options.suspectOverrides?.emails ?? extractedIds.emails)]),
  };

  const { amounts: autoAmounts, incidentDates } = extractAmountsAndDates(caseItem);
  const amounts = unique([...(options.customAmounts ?? autoAmounts)]);
  const isSextortion = caseItem.category === "Sextortion";
  const moneyLost = Boolean(options.moneyLost);

  const portalCategory =
    caseItem.category === "Financial Fraud" || caseItem.category === "Impersonation"
      ? "Online Financial Fraud"
      : isSextortion
        ? "Cyber Crime Against Women / Extortion & Blackmail"
        : "Online and Social Media Related Crime";

  const portalSubCategory =
    caseItem.category === "Financial Fraud"
      ? "UPI Related Frauds / Fraud Call / Phishing"
      : isSextortion
        ? "Blackmailing / Threatening to Share Intimate Material"
        : caseItem.category === "Romance Scam"
          ? "Romance / Honey-Trap Financial Solicitation"
          : "Impersonation / Suspicious Account";

  const idSummary = [
    suspectIdentifiers.phones.length ? `Phone(s): ${suspectIdentifiers.phones.join(", ")}` : null,
    suspectIdentifiers.handles.length ? `Handle(s): ${suspectIdentifiers.handles.join(", ")}` : null,
    suspectIdentifiers.upiIds.length ? `UPI ID(s): ${suspectIdentifiers.upiIds.join(", ")}` : null,
    suspectIdentifiers.links.length ? `Link(s): ${suspectIdentifiers.links.join(", ")}` : null,
  ]
    .filter(Boolean)
    .join(" | ");

  const amountStr = amounts.length ? amounts.join(", ") : "None specified";
  const dateStr = incidentDates[0] ?? "See attached timeline";

  const narrativeText = [
    `I am reporting a suspected ${caseItem.category} incident occurring around ${dateStr} via ${caseItem.sourceChannel}.`,
    idSummary ? `Observed suspect identifiers: ${idSummary}.` : "Suspect identifiers: see chat logs.",
    `Amount requested or involved: ${amountStr}.`,
    `Key observed pattern (${caseItem.stage}): ${caseItem.summary}`,
    `Evidence quotes: ${caseItem.evidence.map((e) => `"${e.quote}"`).join("; ")}.`,
    isSextortion
      ? "Note: Threat messages and payment identifiers are documented below. No intimate images are attached or redistributed."
      : "I have preserved the message timeline and request appropriate action and account review.",
  ].join("\n\n");

  const bankDisputeText = [
    "Subject: Urgent Unauthorized / Fraudulent UPI Transaction Dispute",
    "",
    "Dear Nodal / Dispute Resolution Team,",
    "",
    `I wish to report a suspected ${caseItem.category} transaction.`,
    `• Transaction Date: ${dateStr}`,
    `• Amount: ${amountStr}`,
    `• Beneficiary UPI ID: ${suspectIdentifiers.upiIds[0] ?? "[ENTER BENEFICIARY UPI ID]"}`,
    "• 12-Digit UTR / Reference No.: [ENTER 12-DIGIT UTR]",
    "• NCRP / 1930 Acknowledgement No.: [ENTER IF REPORTED]",
    "",
    "I request an immediate freeze/lien mark on the beneficiary account and a written ticket reference.",
    "",
    "Sincerely,",
    "[YOUR FULL NAME] · [YOUR REGISTERED MOBILE]",
  ].join("\n");

  return {
    packetId: `SNT-${caseItem.id.slice(-6).toUpperCase()}-${Date.now().toString().slice(-4)}`,
    caseId: caseItem.id,
    generatedAt: new Date().toISOString(),
    confirmedByUser: true,
    category: caseItem.category,
    title: caseItem.title,
    riskScore: caseItem.riskScore,
    stage: caseItem.stage,
    isSextortion,
    moneyLost,
    suspectIdentifiers,
    amounts,
    incidentDates,
    timeline: caseItem.messages.map((m) => ({
      time: m.time,
      sender: m.sender === "user" ? "You" : "Suspect / Sender",
      text: m.text,
      tactic: m.tactic,
    })),
    evidenceQuotes: caseItem.evidence.map((e) => ({
      quote: e.quote,
      tactic: e.tactic,
      explanation: e.explanation,
    })),
    // Never include or ask users to keep sharing intimate images on sextortion incidents
    screenshotRefs: isSextortion ? [] : [],
    excludeMediaNotice: isSextortion
      ? "Intimate images or videos are intentionally excluded from this packet. Never forward, upload, or keep sharing private images — keep only threat messages and payment handles."
      : null,
    sextortionSupportResources: isSextortion ? SEXTORTION_SUPPORT_RESOURCES : [],
    cybercrimeGuidance: {
      portalUrl: "https://cybercrime.gov.in",
      category: portalCategory,
      subCategory: portalSubCategory,
      narrativeText,
    },
    helpline1930Note: moneyLost
      ? "Money was lost — call 1930 immediately (India's golden-hour cybercrime helpline) with your UTR number, bank name, and suspect UPI ID to request a freeze."
      : "If money is transferred at any point, call 1930 immediately (24×7 toll-free in India).",
    bankDisputeText,
    platformSteps: PLATFORM_REPORT_GUIDES,
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Generates an escaped, print-ready HTML complaint packet suitable for PDF export.
 */
export function buildComplaintPdfHtml(packet: ComplaintPacket): string {
  const listOrNone = (items: string[]) =>
    items.length ? items.map(escapeHtml).join(", ") : "None captured";

  const timelineRows = packet.timeline
    .map(
      (t) => `
      <tr>
        <td>${escapeHtml(t.time)}</td>
        <td><strong>${escapeHtml(t.sender)}</strong></td>
        <td>${escapeHtml(t.text)}${t.tactic ? `<br/><span class="tag">${escapeHtml(t.tactic)}</span>` : ""}</td>
      </tr>`,
    )
    .join("");

  const evidenceRows = packet.evidenceQuotes
    .map(
      (e) => `
      <li>
        <strong>${escapeHtml(e.tactic)}:</strong> "${escapeHtml(e.quote)}"
        <div class="muted">${escapeHtml(e.explanation)}</div>
      </li>`,
    )
    .join("");

  const mediaNoticeHtml = packet.excludeMediaNotice
    ? `<div class="warn-box"><strong>Sextortion Privacy Safeguard:</strong> ${escapeHtml(packet.excludeMediaNotice)}</div>`
    : "";

  const supportHtml = packet.isSextortion
    ? `<h2>Confidential Support Resources</h2>
       <ul>${packet.sextortionSupportResources
         .map((r) => `<li><strong>${escapeHtml(r.title)} (${escapeHtml(r.value)}):</strong> ${escapeHtml(r.description)}</li>`)
         .join("")}</ul>`
    : "";

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>SENTINEL Complaint Packet ${escapeHtml(packet.packetId)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1b1714; padding: 28px; line-height: 1.45; }
    h1 { margin: 0 0 4px; font-size: 22px; color: #0c0907; }
    h2 { margin: 22px 0 8px; font-size: 15px; border-bottom: 1px solid #d6cec5; padding-bottom: 4px; }
    .meta { color: #5c5148; font-size: 12px; margin-bottom: 16px; }
    .box { background: #f7f3ee; border: 1px solid #e0d6cb; border-radius: 8px; padding: 12px 14px; font-size: 12px; white-space: pre-wrap; }
    .warn-box { background: #fff3eb; border: 1px solid #ff8c42; border-radius: 8px; padding: 12px 14px; font-size: 12px; margin: 14px 0; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { text-align: left; border-bottom: 1px solid #e5ddd4; padding: 7px 6px; vertical-align: top; }
    th { background: #f2ece5; }
    .tag { display: inline-block; margin-top: 3px; font-size: 10px; padding: 1px 6px; border-radius: 99px; background: #fff0e6; color: #b54d0c; }
    .muted { color: #665b52; font-size: 11px; margin-top: 2px; }
    .footer { margin-top: 28px; font-size: 10px; color: #786c61; border-top: 1px solid #e0d6cb; padding-top: 8px; }
  </style>
</head>
<body>
  <h1>SENTINEL — User-Confirmed Complaint Packet</h1>
  <div class="meta">
    Packet ID: ${escapeHtml(packet.packetId)} · Generated: ${escapeHtml(packet.generatedAt)} · Category: ${escapeHtml(packet.category)} · Risk Score: ${packet.riskScore}/100<br/>
    <strong>Risk indicator, not proof — Confidential, Official Reporting Only (No Public Shaming or Harassment).</strong>
  </div>
  ${mediaNoticeHtml}
  <h2>1. Suspect Identifiers & Financial Summary</h2>
  <table>
    <tr><th>Phone Number(s)</th><td>${listOrNone(packet.suspectIdentifiers.phones)}</td></tr>
    <tr><th>Social Handle(s)</th><td>${listOrNone(packet.suspectIdentifiers.handles)}</td></tr>
    <tr><th>UPI ID(s)</th><td>${listOrNone(packet.suspectIdentifiers.upiIds)}</td></tr>
    <tr><th>Link(s)</th><td>${listOrNone(packet.suspectIdentifiers.links)}</td></tr>
    <tr><th>Amount(s)</th><td>${listOrNone(packet.amounts)}</td></tr>
    <tr><th>Date(s) / Times</th><td>${listOrNone(packet.incidentDates)}</td></tr>
  </table>
  <h2>2. Conversation Timeline</h2>
  <table>
    <thead><tr><th>Time</th><th>Sender</th><th>Message</th></tr></thead>
    <tbody>${timelineRows}</tbody>
  </table>
  <h2>3. Supporting Evidence Quotes</h2>
  <ul>${evidenceRows}</ul>
  <h2>4. Pre-Filled Guidance for cybercrime.gov.in</h2>
  <div class="box">Category: ${escapeHtml(packet.cybercrimeGuidance.category)}
Sub-Category: ${escapeHtml(packet.cybercrimeGuidance.subCategory)}

${escapeHtml(packet.cybercrimeGuidance.narrativeText)}</div>
  <h2>5. Bank / UPI-App Dispute Text</h2>
  <div class="box">${escapeHtml(packet.bankDisputeText)}</div>
  ${supportHtml}
  <div class="footer">
    <strong>Risk indicator, not proof — Confidential, Official Reporting Only (No Public Shaming or Harassment).</strong><br/>
    Prepared strictly upon explicit user confirmation. Do not post accused identifiers or screenshots publicly to shame, dox, or harass anyone. SENTINEL does not submit complaints automatically; the user must review and file manually via 1930, cybercrime.gov.in, their bank, or the relevant platform.
  </div>
</body>
</html>`;
}

export const MAX_DAILY_COMPLAINT_EXPORTS = 5;

const dailyExportTimestamps: number[] = [];

/**
 * Enforces a client-side daily cap on complaint packet PDF exports so the app
 * cannot be used to mass-generate accusation packets against innocent people.
 */
export function checkComplaintExportQuota(): {
  allowed: boolean;
  remaining: number;
  maxPerDay: number;
} {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  while (dailyExportTimestamps.length > 0 && (dailyExportTimestamps[0] ?? 0) <= cutoff) {
    dailyExportTimestamps.shift();
  }
  const remaining = Math.max(0, MAX_DAILY_COMPLAINT_EXPORTS - dailyExportTimestamps.length);
  return {
    allowed: dailyExportTimestamps.length < MAX_DAILY_COMPLAINT_EXPORTS,
    remaining,
    maxPerDay: MAX_DAILY_COMPLAINT_EXPORTS,
  };
}

function recordComplaintExport(): void {
  dailyExportTimestamps.push(Date.now());
}

export async function exportComplaintPacketPdf(
  packet: ComplaintPacket,
): Promise<{ ok: boolean; uri?: string; message: string }> {
  const quota = checkComplaintExportQuota();
  if (!quota.allowed) {
    return {
      ok: false,
      message: `Daily export limit reached (${quota.maxPerDay} packets / 24h) to prevent misuse. Please wait before exporting another packet.`,
    };
  }
  const html = buildComplaintPdfHtml(packet);
  try {
    if (Platform.OS === "web") {
      await Print.printAsync({ html });
      recordComplaintExport();
      return { ok: true, message: "Opened print / Save as PDF dialog." };
    }

    const { uri } = await Print.printToFileAsync({ html });
    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(uri, {
        mimeType: "application/pdf",
        dialogTitle: `Complaint Packet ${packet.packetId}`,
        UTI: "com.adobe.pdf",
      });
    }
    recordComplaintExport();
    return {
      ok: true,
      uri,
      message: canShare
        ? `PDF exported and ready to share (${packet.packetId}).`
        : `PDF saved on device at ${uri}.`,
    };
  } catch {
    return {
      ok: false,
      message: "Could not export PDF on this device. You can copy the text drafts below instead.",
    };
  }
}
