import type { RiskLevel } from "@/theme/tokens";

export type FinancialSignalType =
  | "money_request"
  | "urgency"
  | "upi_id"
  | "payment_link"
  | "qr_code"
  | "collect_request"
  | "impersonation_lure";

export interface FinancialRiskReason {
  id: string;
  signal: FinancialSignalType;
  label: string;
  detail: string;
  severity: "medium" | "high";
}

export type FinancialConfidenceLabel = "Low Confidence" | "Medium Confidence" | "High Confidence";

export interface FinancialRiskAssessment {
  riskLevel: RiskLevel;
  score: number;
  confidenceLabel: FinancialConfidenceLabel;
  disclaimer: string;
  reasons: FinancialRiskReason[];
  signals: FinancialSignalType[];
  extractedAmount: string | null;
  extractedUpiId: string | null;
  extractedLink: string | null;
  shouldPauseInterstitial: boolean;
  verificationSteps: string[];
  uncertaintyNote: string;
}

const UPI_ID_RE =
  /\b([a-zA-Z0-9.\-_]{2,64}@(?:ok(?:axis|hdfcbank|icici|sbi)|ybl|ibl|axl|paytm|upi|apl|sbi|hdfcbank|icici|kotak|barodampay|fbl|indus|sib|rbl|cnrb))\b/i;
const GENERIC_UPI_RE = /\b([a-zA-Z0-9.\-_]{3,64}@[a-zA-Z]{2,15})\b(?!\.[a-zA-Z]{2,})/;
const URL_RE = /\b((?:https?:\/\/|upi:\/\/pay\?)[^\s<>"']+)/i;
const AMOUNT_RE = /(?:₹|rs\.?|inr)\s?([\d,]+(?:\.\d{1,2})?)/i;

const MONEY_REQUEST_RE =
  /\b(?:send|transfer|pay|gpay|phonepe|paytm|deposit|advance|registration fee|security deposit|unlock fee|tax fee|processing fee|loan fee)\b|₹|rs\.?\s?\d|inr\s?\d/i;
const URGENCY_RE =
  /\b(?:urgent|urgently|immediately|right now|within \d+\s*(?:min|minute|hour|hr)|tonight|today only|last chance|before midnight|expires? soon|blocked? in|suspended? in|freeze|frozen|arrest|warrant|hurry|quick(?:ly)?)\b/i;
const QR_CODE_RE = /\b(?:qr\s*code|scan\s*(?:this|the)?\s*qr|barcode|scan\s*to\s*receive|scan\s*and\s*enter)\b/i;
const COLLECT_TRAP_RE =
  /\b(?:collect\s*request|approve\s*(?:the\s*)?(?:request|payment)|enter\s*(?:your\s*)?(?:upi\s*)?pin\s*(?:to\s*)?(?:receive|get|accept|claim|verify)|upi\s*pin.*(?:refund|cashback|prize|receive)|refund\s*request|decline\s*no)\b/i;
const IMPERSONATION_LURE_RE =
  /\b(?:sbi|hdfc|icici|axis|rbi|kyc|bank\s*(?:desk|manager|officer)|customer\s*care|helpline|cashback|lottery|prize|winner|customs|parcel|police|cbi|cyber\s*cell|digital\s*arrest|army\s*officer|vip\s*task|guaranteed\s*return|double\s*your|keep\s*(?:it|this)\s*(?:secret|between\s*us)|don'?t\s*tell)\b/i;
const BENIGN_CONTEXT_RE =
  /\b(?:split\s*(?:the\s*)?(?:dinner|lunch|bill|cab|uber|ola|rent)|whenever\s*(?:you'?re|you\s*are)\s*free|no\s*rush|monthly\s*rent|groceries|medicines?|pharmacy|dinner\s*later|coffee|movie\s*ticket)\b/i;

const SHORTENER_HOSTS = new Set([
  "bit.ly",
  "tinyurl.com",
  "t.co",
  "cutt.ly",
  "rb.gy",
  "is.gd",
  "shorturl.at",
  "tiny.cc",
]);
const SUSPICIOUS_HANDLE_TOKENS = [
  "refund",
  "kyc",
  "support",
  "helpline",
  "cashback",
  "prize",
  "reward",
  "customs",
  "police",
  "cbi",
  "army",
  "official",
  "verify",
  "customer",
  "care",
  "desk",
  "lottery",
  "claim",
];
const SUSPICIOUS_URL_TOKENS = [
  "kyc",
  "refund",
  "verify",
  "claim",
  "cashback",
  "block",
  "suspend",
  "unlock",
  "reward",
  "prize",
  "update-pan",
  "netbanking",
];

const DEFAULT_VERIFICATION_STEPS = [
  "Call the person or organization using a number you already saved or from the back of your bank card.",
  "Remember: you NEVER need to enter your UPI PIN or scan a QR code to receive money.",
  "If a link mentions KYC, refunds, or blocked accounts, open your official bank app directly instead.",
  "Check with a trusted friend or family member before transferring money under pressure.",
];

const DEFAULT_DISCLAIMER =
  "Risk indicator, not proof. Financial checks highlight observable risk patterns and cannot prove criminal intent or fraud.";

const DEFAULT_UNCERTAINTY =
  "SENTINEL highlights financial risk patterns to help you pause and verify. It cannot confirm intent or prove someone is a scammer.";

function parseNumericAmount(rawAmount: string | null): number {
  if (!rawAmount) return 0;
  const cleaned = rawAmount.replace(/[^\d.]/g, "");
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function parseLinkHost(rawUrl: string): string {
  const withoutScheme = rawUrl.replace(/^[a-z]+:\/\//i, "");
  const host = withoutScheme.split(/[/?#]/)[0] ?? "";
  return host.toLowerCase().replace(/^www\./, "");
}

function parseUpiDeepLink(rawUrl: string): { pa?: string; pn?: string; am?: string; tn?: string } | null {
  if (!rawUrl.toLowerCase().startsWith("upi://pay")) return null;
  const query = rawUrl.split("?")[1];
  if (!query) return null;
  const out: { pa?: string; pn?: string; am?: string; tn?: string } = {};
  for (const pair of query.split("&")) {
    const [k, v] = pair.split("=");
    if (!k || v === undefined) continue;
    const key = k.toLowerCase();
    const val = decodeURIComponent(v.replace(/\+/g, " "));
    if (key === "pa") out.pa = val;
    if (key === "pn") out.pn = val;
    if (key === "am") out.am = val;
    if (key === "tn") out.tn = val;
  }
  return out;
}

function scoreToRiskLevel(score: number): RiskLevel {
  if (score >= 65) return "HIGH";
  if (score >= 35) return "MEDIUM";
  return "LOW";
}

function buildResult(
  reasons: FinancialRiskReason[],
  extractedAmount: string | null,
  extractedUpiId: string | null,
  extractedLink: string | null,
  score: number,
  shouldPauseInterstitial: boolean,
): FinancialRiskAssessment {
  const clampedScore = Math.max(0, Math.min(100, Math.round(score)));
  const signals = Array.from(new Set(reasons.map((r) => r.signal)));
  const highCount = reasons.filter((r) => r.severity === "high").length;
  const confidenceLabel: FinancialConfidenceLabel =
    highCount >= 2 || (shouldPauseInterstitial && reasons.length >= 2)
      ? "High Confidence"
      : reasons.length >= 1
        ? "Medium Confidence"
        : "Low Confidence";
  return {
    riskLevel: scoreToRiskLevel(clampedScore),
    score: clampedScore,
    confidenceLabel,
    disclaimer: DEFAULT_DISCLAIMER,
    reasons,
    signals,
    extractedAmount,
    extractedUpiId,
    extractedLink,
    shouldPauseInterstitial,
    verificationSteps: DEFAULT_VERIFICATION_STEPS,
    uncertaintyNote: DEFAULT_UNCERTAINTY,
  };
}

/**
 * Analyses conversation text for money requests, urgency, UPI IDs, payment links,
 * QR codes, and collect-request traps — tuned to avoid false alarms on benign chats.
 */
export function analyzeFinancialText(rawText: string): FinancialRiskAssessment {
  const text = rawText.trim();
  if (!text) {
    return buildResult([], null, null, null, 0, false);
  }

  const reasons: FinancialRiskReason[] = [];
  const upiMatch = UPI_ID_RE.exec(text) ?? GENERIC_UPI_RE.exec(text);
  const urlMatch = URL_RE.exec(text);
  const amtMatch = AMOUNT_RE.exec(text);

  const extractedUpiId = upiMatch?.[1] ?? null;
  const extractedLink = urlMatch?.[1] ?? null;
  const extractedAmount = amtMatch ? `₹${amtMatch[1]}` : null;
  const numericAmount = parseNumericAmount(extractedAmount);

  const hasMoneyReq = MONEY_REQUEST_RE.test(text);
  const hasUrgency = URGENCY_RE.test(text);
  const hasQr = QR_CODE_RE.test(text);
  const hasCollectTrap = COLLECT_TRAP_RE.test(text);
  const hasLure = IMPERSONATION_LURE_RE.test(text);
  const isBenignContext = BENIGN_CONTEXT_RE.test(text);

  let score = 0;
  let hardTrap = false;

  if (hasCollectTrap) {
    hardTrap = true;
    score += 62;
    reasons.push({
      id: "fin-collect",
      signal: "collect_request",
      label: "Collect request / UPI PIN trap",
      detail:
        "Mentions entering a UPI PIN or approving a collect request to receive funds. A UPI PIN only sends money out.",
      severity: "high",
    });
  }

  if (hasQr) {
    const qrWithReceive = /receive|refund|cashback|prize|claim|pin/i.test(text);
    if (qrWithReceive) {
      hardTrap = true;
      score += 52;
    } else {
      score += 22;
    }
    reasons.push({
      id: "fin-qr",
      signal: "qr_code",
      label: qrWithReceive ? "QR code refund/receive lure" : "QR code payment prompt",
      detail: qrWithReceive
        ? "Scanning a QR code to 'receive' a refund or advance is a common Indian UPI scam."
        : "Verify the payee name shown in your UPI app before scanning any QR code.",
      severity: qrWithReceive ? "high" : "medium",
    });
  }

  if (extractedLink) {
    const host = parseLinkHost(extractedLink);
    const isShortener = SHORTENER_HOSTS.has(host);
    const isHttp = extractedLink.toLowerCase().startsWith("http://");
    const isUpiDeep = extractedLink.toLowerCase().startsWith("upi://pay");
    const hasSuspiciousPath = SUSPICIOUS_URL_TOKENS.some((tok) =>
      extractedLink.toLowerCase().includes(tok),
    );
    if (isShortener || (hasSuspiciousPath && !isUpiDeep)) {
      hardTrap = true;
      score += 48;
      reasons.push({
        id: "fin-link-high",
        signal: "payment_link",
        label: isShortener ? "Shortened payment link" : "Suspicious KYC/refund link",
        detail: `Link (${host || "hidden host"}) hides the real destination or uses urgent bank/refund wording.`,
        severity: "high",
      });
    } else if (isUpiDeep || isHttp) {
      score += 26;
      reasons.push({
        id: "fin-link-med",
        signal: "payment_link",
        label: isUpiDeep ? "Direct UPI payment link" : "Unencrypted HTTP payment link",
        detail: isUpiDeep
          ? "Opens your UPI app pre-filled with a payment request. Verify recipient and amount carefully."
          : "Uses unencrypted http:// rather than https://.",
        severity: "medium",
      });
    }
  }

  if (extractedUpiId) {
    const localPart = extractedUpiId.split("@")[0]?.toLowerCase() ?? "";
    const suspiciousHandle = SUSPICIOUS_HANDLE_TOKENS.some((tok) => localPart.includes(tok));
    if (suspiciousHandle) {
      score += 34;
      reasons.push({
        id: "fin-upi-lure",
        signal: "upi_id",
        label: "Impersonation keywords in UPI ID",
        detail: `The handle "${extractedUpiId}" uses support/refund/authority words commonly used in spoofed handles.`,
        severity: "high",
      });
    } else {
      score += hasUrgency || hasLure ? 16 : 8;
      reasons.push({
        id: "fin-upi",
        signal: "upi_id",
        label: "UPI ID shared",
        detail: `Detected "${extractedUpiId}". A UPI ID alone is normal — verify the registered account name before paying.`,
        severity: "medium",
      });
    }
  }

  if (hasMoneyReq) {
    score += hasUrgency || hasLure ? 22 : isBenignContext ? 6 : 12;
    reasons.push({
      id: "fin-money",
      signal: "money_request",
      label: extractedAmount ? `Money request (${extractedAmount})` : "Money request",
      detail: extractedAmount
        ? `Mentions transferring ${extractedAmount}. Verify the request independently if unexpected.`
        : "Contains phrasing requesting a payment or transfer.",
      severity: numericAmount >= 10000 || hasUrgency ? "high" : "medium",
    });
  }

  if (hasUrgency && !isBenignContext) {
    score += 24;
    reasons.push({
      id: "fin-urgency",
      signal: "urgency",
      label: "Time pressure / urgency",
      detail: "Creates urgency to rush payment before you can check or ask someone you trust.",
      severity: "high",
    });
  }

  if (hasLure && !isBenignContext) {
    score += 22;
    reasons.push({
      id: "fin-lure",
      signal: "impersonation_lure",
      label: "Authority, secrecy, or reward lure",
      detail: "Pairs payment wording with bank/authority claims, secrecy, or guaranteed rewards.",
      severity: "high",
    });
  }

  // Anti-false-positive calibration: benign split-bill/family context without hard traps stays LOW
  if (isBenignContext && !hardTrap && !hasLure) {
    score = Math.min(score, 24);
  }

  // Single soft signal alone (just an amount or plain personal UPI ID) stays LOW
  const hasFinancialAnchor =
    hasMoneyReq || Boolean(extractedUpiId) || Boolean(extractedLink) || hasQr || hasCollectTrap;
  const hasPressure = hasUrgency || hasLure;

  if (!hardTrap && !hasPressure && reasons.length <= 2) {
    score = Math.min(score, 28);
  }

  const shouldPauseInterstitial =
    hardTrap || (hasFinancialAnchor && hasPressure && score >= 55);

  if (shouldPauseInterstitial && score < 60) {
    score = 62;
  }

  return buildResult(
    reasons,
    extractedAmount,
    extractedUpiId,
    extractedLink,
    score,
    shouldPauseInterstitial,
  );
}

export interface CheckBeforePayInput {
  upiId?: string;
  link?: string;
  amount?: string;
  note?: string;
}

/**
 * Evaluates a user-entered UPI ID, payment link/QR string, amount, and optional context note
 * on the "Check before you pay" screen.
 */
export function checkBeforeYouPay(input: CheckBeforePayInput): FinancialRiskAssessment {
  const parts: string[] = [];
  const rawUpi = input.upiId?.trim() ?? "";
  const rawLink = input.link?.trim() ?? "";
  const rawAmount = input.amount?.trim() ?? "";
  const rawNote = input.note?.trim() ?? "";

  if (rawUpi) parts.push(rawUpi);
  if (rawLink) {
    parts.push(rawLink);
    const parsedUpi = parseUpiDeepLink(rawLink);
    if (parsedUpi?.pa) parts.push(parsedUpi.pa);
    if (parsedUpi?.tn) parts.push(parsedUpi.tn);
    if (parsedUpi?.am && !rawAmount) parts.push(`₹${parsedUpi.am}`);
  }
  if (rawAmount) {
    parts.push(rawAmount.startsWith("₹") || /rs|inr/i.test(rawAmount) ? rawAmount : `₹${rawAmount}`);
  }
  if (rawNote) parts.push(rawNote);

  const combined = parts.join(" · ");
  const base = analyzeFinancialText(combined);

  // Additional amount-based caution ONLY when paired with suspicious cues or very high amount
  const numAmount = parseNumericAmount(base.extractedAmount ?? rawAmount);
  const reasons = [...base.reasons];
  let score = base.score;
  let shouldPause = base.shouldPauseInterstitial;

  if (numAmount >= 50000 && !BENIGN_CONTEXT_RE.test(rawNote)) {
    score = Math.min(100, score + 18);
    reasons.push({
      id: "fin-large-amt",
      signal: "money_request",
      label: `High-value transfer (₹${numAmount.toLocaleString("en-IN")})`,
      detail: "Large transfers are irreversible via UPI. Double-check the recipient through a separate call.",
      severity: "high",
    });
    if (base.signals.some((s) => s === "urgency" || s === "impersonation_lure" || s === "payment_link")) {
      shouldPause = true;
    }
  }

  return buildResult(
    reasons,
    base.extractedAmount ?? (rawAmount ? `₹${rawAmount.replace(/[^\d.,]/g, "")}` : null),
    base.extractedUpiId ?? (rawUpi || null),
    base.extractedLink ?? (rawLink || null),
    score,
    shouldPause,
  );
}
