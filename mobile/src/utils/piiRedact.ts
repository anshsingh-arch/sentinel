export interface ClientRedactionResult {
  redactedText: string;
  counts: Record<string, number>;
  totalRedacted: number;
}

const NAME_STOPWORDS = new Set([
  "sir", "madam", "maam", "calling", "from", "urgent", "speaking", "bank", "sbi",
  "hdfc", "icici", "axis", "rbi", "police", "cbi", "customs", "kyc", "officer",
  "manager", "team", "support", "admin", "hr", "there", "everyone", "friend",
  "family", "mom", "dad", "brother", "sister", "please", "not", "very", "so",
  "really", "here", "sorry", "fine", "good", "ready", "outside", "free", "just",
  "you", "me", "self", "user", "sender", "caller", "counterparty", "unknown",
  "dear", "hello", "hey", "hi", "your", "account", "desk", "cyber", "cell", "army",
]);

const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const UPI_RE = /\b[a-zA-Z0-9.\-_]{2,}@(?:ok(?:axis|hdfcbank|icici|sbi)|ybl|ibl|axl|paytm|upi|apl|sbi|hdfcbank|icici|kotak)\b/gi;
const AADHAAR_RE = /\b\d{4}[\s-]\d{4}[\s-]\d{4}\b/g;
const PAN_RE = /\b[A-Z]{5}\d{4}[A-Z]\b/g;
const INTL_PHONE_RE = /(?<!\d)\+\d{1,3}[\s-]?\d{3,4}[\s-]?\d{3,4}[\s-]?\d{3,4}(?!\d)/g;
const PHONE_RE = /(?<!\d)(?:\+?\d{1,3}[\s-]?)?[6-9]\d{9}(?!\d)/g;
const CONTEXT_NAME_RE =
  /\b((?:[Mm]y name is|[Ii] am|[Ii]'m|[Tt]his is|[Cc]all me|[Dd]ear|[Hh]i|[Hh]ello|[Hh]ey|[Mm]r\.?|[Mm]rs\.?|[Mm]s\.?|[Dd]r\.?)\s+)([A-Z][a-z]{1,20}(?:\s+[A-Z][a-z]{1,20})?)\b/g;
const SPEAKER_NAME_RE = /^([A-Z][a-z]{1,20}(?:\s+[A-Z][a-z]{1,20})?)(:\s+)/gm;

function isLikelyName(candidate: string): boolean {
  const parts = candidate.split(/\s+/).map((p) => p.toLowerCase().replace(/[.,]/g, ""));
  return parts.length > 0 && parts.every((p) => p.length >= 2 && !NAME_STOPWORDS.has(p));
}

/**
 * Defense-in-depth client-side PII redaction run before text leaves the phone.
 * Mirrors the authoritative server-side PIIRedactor so phones & names stay masked.
 */
export function redactClientPii(text: string): ClientRedactionResult {
  const counts: Record<string, number> = {};
  const seen = new Map<string, string>();

  const token = (label: string, raw: string): string => {
    const key = `${label}:${raw.toLowerCase()}`;
    const existing = seen.get(key);
    if (existing) return existing;
    const nextCount = (counts[label] ?? 0) + 1;
    counts[label] = nextCount;
    const replacement = `[${label}_${nextCount}]`;
    seen.set(key, replacement);
    return replacement;
  };

  let out = text;
  out = out.replace(EMAIL_RE, (m) => token("EMAIL", m));
  out = out.replace(UPI_RE, (m) => token("UPI_ID", m));
  out = out.replace(AADHAAR_RE, (m) => token("ID_NUM", m));
  out = out.replace(PAN_RE, (m) => token("ID_NUM", m));
  out = out.replace(INTL_PHONE_RE, (m) => token("PHONE", m));
  out = out.replace(PHONE_RE, (m) => token("PHONE", m));
  out = out.replace(SPEAKER_NAME_RE, (full, name: string, colon: string) =>
    isLikelyName(name) ? `${token("NAME", name)}${colon}` : full,
  );
  out = out.replace(CONTEXT_NAME_RE, (full, prefix: string, name: string) =>
    isLikelyName(name) ? `${prefix}${token("NAME", name)}` : full,
  );

  const totalRedacted = Object.values(counts).reduce((sum, n) => sum + n, 0);
  return { redactedText: out, counts, totalRedacted };
}

export function formatRedactionSummary(counts: Record<string, number>): string | null {
  const entries = Object.entries(counts).filter(([, v]) => v > 0);
  if (entries.length === 0) return null;
  const labelMap: Record<string, string> = {
    PHONE: "phone",
    NAME: "name",
    EMAIL: "email",
    UPI_ID: "UPI ID",
    ID_NUM: "ID number",
  };
  const parts = entries.map(([key, count]) => {
    const label = labelMap[key] ?? key.toLowerCase();
    return `${count} ${label}${count > 1 ? "s" : ""}`;
  });
  return `Masked ${parts.join(", ")} on-device before sending`;
}
