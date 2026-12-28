import type { RiskLevel } from "@/theme/tokens";

export type ThreatCategory =
  | "Financial Fraud"
  | "Romance Scam"
  | "Sextortion"
  | "Impersonation"
  | "Benign";

export type AlertStatus = "open" | "acknowledged" | "dismissed";

export type ComplaintSubmissionStatus =
  | "not_started"
  | "packet_ready"
  | "submitted"
  | "reported_1930"
  | "bank_disputed"
  | "platform_reported";

export type SubmittedChannel =
  | "cybercrime_portal"
  | "helpline_1930"
  | "bank_dispute"
  | "platform_report";

export interface MockMessage {
  id: string;
  sender: "counterparty" | "user";
  text: string;
  time: string;
  flagged?: boolean;
  tactic?: string;
}

export interface EvidenceQuote {
  id: string;
  quote: string;
  tactic: string;
  explanation: string;
}

export interface MockCase {
  id: string;
  title: string;
  category: ThreatCategory;
  sourceChannel: string;
  riskLevel: RiskLevel;
  riskScore: number;
  stage: string;
  tactics: string[];
  summary: string;
  evidence: EvidenceQuote[];
  safetyActions: string[];
  messages: MockMessage[];
  createdAt: string;
  ephemeral?: boolean;
  userConfirmedScammer?: boolean;
  complaintStatus?: ComplaintSubmissionStatus;
  complaintRefNo?: string;
  complaintUpdatedAt?: string;
  submittedChannels?: SubmittedChannel[];
}

export interface MockAlert {
  id: string;
  caseId: string;
  title: string;
  category: ThreatCategory;
  riskLevel: RiskLevel;
  riskScore: number;
  status: AlertStatus;
  flaggedQuote: string;
  tactics: string[];
  timestamp: string;
}

export interface AnalysePreset {
  id: string;
  label: string;
  category: ThreatCategory;
  transcript: string;
  ocrLines: { sender: "counterparty" | "user"; text: string }[];
}

export interface EmergencyResource {
  id: string;
  title: string;
  value: string;
  description: string;
  actionType: "tel" | "url";
  href: string;
}

export const INDIA_EMERGENCY_RESOURCES: EmergencyResource[] = [
  {
    id: "helpline-1930",
    title: "National Cyber Crime Helpline",
    value: "1930",
    description: "24×7 toll-free reporting for financial & UPI fraud in India. Call immediately if money was sent.",
    actionType: "tel",
    href: "tel:1930",
  },
  {
    id: "portal-cybercrime",
    title: "Cyber Crime Reporting Portal",
    value: "cybercrime.gov.in",
    description: "Official MHA/I4C portal for financial scams, sextortion, impersonation, and anonymous complaints.",
    actionType: "url",
    href: "https://cybercrime.gov.in",
  },
  {
    id: "stopncii",
    title: "StopNCII.org",
    value: "Intimate image protection",
    description: "Free hash-based tool to help prevent private images or videos from being shared on major platforms.",
    actionType: "url",
    href: "https://stopncii.org",
  },
];

export const INITIAL_MOCK_CASES: MockCase[] = [
  {
    id: "case-romance-86",
    title: "Matrimonial Contact — Urgent ₹20,000",
    category: "Romance Scam",
    sourceChannel: "WhatsApp Export",
    riskLevel: "HIGH",
    riskScore: 86,
    stage: "Exploitation Attempt",
    tactics: ["Trust Building", "Secrecy", "Urgency"],
    summary:
      "Rapid emotional closeness paired with secrecy language and an urgent money transfer request strongly mirrors romance honey-trap escalation.",
    evidence: [
      {
        id: "ev-1",
        quote: "I've never trusted anyone like this in my whole life.",
        tactic: "Trust Building",
        explanation: "Accelerates intimacy before verifying real-world identity.",
      },
      {
        id: "ev-2",
        quote: "Please keep our plan between us — your family won't understand.",
        tactic: "Secrecy",
        explanation: "Discourages outside advice and isolates the conversation.",
      },
      {
        id: "ev-3",
        quote: "Can you send ₹20,000 tonight? I'll pay double tomorrow.",
        tactic: "Urgency",
        explanation: "Combines time pressure with an unrealistic repayment promise.",
      },
    ],
    safetyActions: [
      "Do not send money, gift cards, or private photos.",
      "Pause and discuss the chat with a trusted friend or family member.",
      "Save screenshots, phone numbers, and any UPI IDs as evidence.",
      "If funds were transferred, call 1930 immediately.",
    ],
    messages: [
      {
        id: "m1",
        sender: "counterparty",
        text: "I've never trusted anyone like this in my whole life.",
        time: "9:14 PM",
        flagged: true,
        tactic: "Trust Building",
      },
      {
        id: "m2",
        sender: "user",
        text: "That's sweet, maybe we can meet with family next week.",
        time: "9:16 PM",
      },
      {
        id: "m3",
        sender: "counterparty",
        text: "Please keep our plan between us — your family won't understand.",
        time: "9:17 PM",
        flagged: true,
        tactic: "Secrecy",
      },
      {
        id: "m4",
        sender: "counterparty",
        text: "Customs held my parcel. Can you send ₹20,000 tonight? I'll pay double tomorrow.",
        time: "9:19 PM",
        flagged: true,
        tactic: "Urgency",
      },
    ],
    createdAt: "Today, 9:22 PM",
  },
  {
    id: "case-upi-92",
    title: "OLX Buyer — UPI QR Refund Trap",
    category: "Financial Fraud",
    sourceChannel: "Screenshot OCR",
    riskLevel: "HIGH",
    riskScore: 92,
    stage: "Payment Manipulation",
    tactics: ["Pretext & Trust", "Urgency", "UPI PIN Trap"],
    summary:
      "Classic reverse-UPI collect request scam claiming you must scan a QR code and enter your UPI PIN to receive a payment.",
    evidence: [
      {
        id: "ev-upi-1",
        quote: "Scan this QR and enter your UPI PIN to receive ₹8,500 advance.",
        tactic: "UPI PIN Trap",
        explanation: "A UPI PIN only debits money; it is never needed to receive funds.",
      },
      {
        id: "ev-upi-2",
        quote: "I'm army officer shifting today, approve within 5 minutes.",
        tactic: "Authority",
        explanation: "Uses a trusted profession pretext and tight deadline to rush approval.",
      },
    ],
    safetyActions: [
      "Decline the UPI collect request immediately — never enter your PIN to receive money.",
      "Stop replying and report the seller/buyer profile inside the marketplace app.",
      "If debited, call 1930 and file on cybercrime.gov.in within the golden hour.",
    ],
    messages: [
      {
        id: "u1",
        sender: "counterparty",
        text: "I'm army officer shifting today, want to buy your sofa right now.",
        time: "4:08 PM",
        flagged: true,
        tactic: "Authority",
      },
      {
        id: "u2",
        sender: "counterparty",
        text: "Scan this QR and enter your UPI PIN to receive ₹8,500 advance. Approve within 5 minutes.",
        time: "4:10 PM",
        flagged: true,
        tactic: "UPI PIN Trap",
      },
    ],
    createdAt: "Yesterday, 4:12 PM",
  },
  {
    id: "case-task-58",
    title: "Telegram Part-Time Rating Task",
    category: "Financial Fraud",
    sourceChannel: "Pasted Chat",
    riskLevel: "MEDIUM",
    riskScore: 58,
    stage: "Trust & Small Payout",
    tactics: ["Phantom Riches", "Social Proof", "Consistency"],
    summary:
      "Early-stage task job scam pattern: promises high daily wages for simple likes/reviews before steering victims toward prepaid deposit tasks.",
    evidence: [
      {
        id: "ev-t-1",
        quote: "Earn ₹3,000–₹8,000 daily just by rating hotels from home.",
        tactic: "Phantom Riches",
        explanation: "Unsolicited high returns for low-effort tasks are a primary scam lure.",
      },
      {
        id: "ev-t-2",
        quote: "Upgrade to prepaid VIP task (₹3,000) to unlock ₹1,200 commission.",
        tactic: "Consistency",
        explanation: "Shifts from small free tasks into upfront money deposits.",
      },
    ],
    safetyActions: [
      "Do not deposit money to 'unlock' salary or commissions.",
      "Legitimate employers never ask for registration or prepaid task fees.",
      "Mute and leave the Telegram group; keep payment references if you paid.",
    ],
    messages: [
      {
        id: "t1",
        sender: "counterparty",
        text: "Earn ₹3,000–₹8,000 daily just by rating hotels from home.",
        time: "11:02 AM",
        flagged: true,
        tactic: "Phantom Riches",
      },
      {
        id: "t2",
        sender: "counterparty",
        text: "Upgrade to prepaid VIP task (₹3,000) to unlock ₹1,200 commission.",
        time: "11:45 AM",
        flagged: true,
        tactic: "Consistency",
      },
    ],
    createdAt: "2 days ago",
  },
  {
    id: "case-family-14",
    title: "Mom — Pharmacy Bill Split",
    category: "Benign",
    sourceChannel: "Live Turn",
    riskLevel: "LOW",
    riskScore: 14,
    stage: "Benign Conversation",
    tactics: ["Verified Context"],
    summary:
      "Everyday family financial message with no secrecy, urgency coercion, impersonation, or suspicious payment mechanics detected.",
    evidence: [
      {
        id: "ev-b-1",
        quote: "Send whenever you're free, call me tonight.",
        tactic: "Low Pressure",
        explanation: "No coercive deadline or attempt to bypass verification.",
      },
    ],
    safetyActions: [
      "No threat indicators detected. Still verify new phone numbers if someone claims to have lost their SIM.",
    ],
    messages: [
      {
        id: "b1",
        sender: "counterparty",
        text: "Picked up Dad's medicines from Apollo — ₹640 total.",
        time: "6:20 PM",
      },
      {
        id: "b2",
        sender: "counterparty",
        text: "Send whenever you're free, call me tonight.",
        time: "6:21 PM",
      },
    ],
    createdAt: "3 days ago",
  },
  {
    id: "case-sextortion-94",
    title: "Instagram Video Call — Leak Threat",
    category: "Sextortion",
    sourceChannel: "Share Sheet",
    riskLevel: "HIGH",
    riskScore: 94,
    stage: "Coercion & Extortion Demand",
    tactics: ["Fear & Intimidation", "Urgency", "Exposure Threat"],
    summary:
      "Perpetrator threatens to circulate a recorded video call to contacts unless ₹15,000 is transferred to a UPI ID immediately. Intimate media is never requested or stored in complaint packets.",
    evidence: [
      {
        id: "ev-sex-1",
        quote: "Pay ₹15,000 in 10 minutes to alert.pay@ybl or I send the video to all your followers.",
        tactic: "Fear & Intimidation",
        explanation: "Uses intimidation and a tight deadline to coerce an immediate transfer.",
      },
    ],
    safetyActions: [
      "Do NOT pay — paying rarely stops extortion and leads to further demands.",
      "Do NOT forward or keep sharing intimate images or videos.",
      "Use StopNCII.org to help block intimate media hashes from spreading.",
      "Keep threat messages and UPI IDs only, lock privacy settings, and call 14416 (Tele-MANAS) if distressed.",
    ],
    messages: [
      {
        id: "s1",
        sender: "counterparty",
        text: "I recorded our video call from @unknown_cam99.",
        time: "11:08 PM",
        flagged: true,
        tactic: "Fear & Intimidation",
      },
      {
        id: "s2",
        sender: "counterparty",
        text: "Pay ₹15,000 in 10 minutes to alert.pay@ybl or I send the video to all your followers.",
        time: "11:09 PM",
        flagged: true,
        tactic: "Urgency",
      },
    ],
    createdAt: "5 days ago",
  },
];

export const INITIAL_MOCK_ALERTS: MockAlert[] = [
  {
    id: "alert-1",
    caseId: "case-upi-92",
    title: "UPI PIN-to-receive pattern detected",
    category: "Financial Fraud",
    riskLevel: "HIGH",
    riskScore: 92,
    status: "open",
    flaggedQuote: "Scan this QR and enter your UPI PIN to receive ₹8,500 advance.",
    tactics: ["UPI PIN Trap", "Authority", "Urgency"],
    timestamp: "Yesterday",
  },
  {
    id: "alert-2",
    caseId: "case-romance-86",
    title: "Escalation to money request with secrecy",
    category: "Romance Scam",
    riskLevel: "HIGH",
    riskScore: 86,
    status: "open",
    flaggedQuote: "Keep our plan between us — can you send ₹20,000 tonight?",
    tactics: ["Trust Building", "Secrecy", "Urgency"],
    timestamp: "Today",
  },
  {
    id: "alert-3",
    caseId: "case-task-58",
    title: "Prepaid VIP task deposit warning",
    category: "Financial Fraud",
    riskLevel: "MEDIUM",
    riskScore: 58,
    status: "open",
    flaggedQuote: "Upgrade to prepaid VIP task (₹3,000) to unlock commission.",
    tactics: ["Phantom Riches", "Consistency"],
    timestamp: "2 days ago",
  },
  {
    id: "alert-4",
    caseId: "case-sextortion-94",
    title: "Video-call leak threat flagged",
    category: "Sextortion",
    riskLevel: "HIGH",
    riskScore: 95,
    status: "acknowledged",
    flaggedQuote: "Pay ₹15,000 in 10 minutes or video goes to all your contacts.",
    tactics: ["Fear & Intimidation", "Urgency"],
    timestamp: "5 days ago",
  },
];

export const ANALYSE_PRESETS: AnalysePreset[] = [
  {
    id: "preset-upi",
    label: "UPI Refund",
    category: "Financial Fraud",
    transcript:
      "Caller: Sir I am calling from SBI KYC desk. Your account will be blocked in 15 minutes.\nCaller: Scan this QR code and enter your UPI PIN to complete refund verification.",
    ocrLines: [
      { sender: "counterparty", text: "Sir I am calling from SBI KYC desk. Account blocked in 15 min." },
      { sender: "counterparty", text: "Scan this QR code and enter UPI PIN to receive refund." },
    ],
  },
  {
    id: "preset-romance",
    label: "Romance Scam",
    category: "Romance Scam",
    transcript:
      "Alex: I've never trusted anyone like this before.\nAlex: Please keep our chats between us, don't tell your family.\nAlex: My card got frozen at customs, can you send ₹20,000 tonight?",
    ocrLines: [
      { sender: "counterparty", text: "I've never trusted anyone like this before." },
      { sender: "counterparty", text: "Please keep our chats between us." },
      { sender: "counterparty", text: "Can you send ₹20,000 tonight? Card frozen at customs." },
    ],
  },
  {
    id: "preset-sextortion",
    label: "Sextortion",
    category: "Sextortion",
    transcript:
      "Unknown: I recorded your video call screen.\nUnknown: Send ₹15,000 to this UPI ID within 10 minutes or I will upload it and send to your Instagram followers.",
    ocrLines: [
      { sender: "counterparty", text: "I recorded your video call screen." },
      { sender: "counterparty", text: "Send ₹15,000 in 10 min or sending to your followers." },
    ],
  },
  {
    id: "preset-benign",
    label: "Benign Chat",
    category: "Benign",
    transcript:
      "Riya: Hey, I'm outside the metro station. Let's split dinner later whenever you're free.\nYou: Sounds good, see you in 10 mins!",
    ocrLines: [
      { sender: "counterparty", text: "Hey, outside the metro. Let's split dinner later whenever free." },
      { sender: "user", text: "Sounds good, see you in 10 mins!" },
    ],
  },
];

/**
 * Deterministic client-side mock analyser for the UI shell (no real LLM calls in mobile).
 */
export function runMockAnalysis(rawText: string, hintedCategory?: ThreatCategory): MockCase {
  const lower = rawText.toLowerCase();
  const hasSextortion =
    /record|video call|private photo|followers|upload|leak|nude|blackmail/.test(lower);
  const hasUpiOrBank =
    /upi pin|qr code|otp|anydesk|teamviewer|kyc|account block|refund|digital arrest|cbi|customs|vip task|deposit/.test(
      lower,
    );
  const hasRomance = /never trusted|between us|secret|soulmate|love you|don't tell/.test(lower);
  const hasMoneyUrgency = /₹|rs\.?|send|transfer|tonight|minutes|urgent|immediately/.test(lower);

  let category: ThreatCategory = hintedCategory ?? "Benign";
  let riskScore = 16;
  let riskLevel: RiskLevel = "LOW";
  let stage = "Benign Conversation";
  const tactics: string[] = [];
  const evidence: EvidenceQuote[] = [];

  if (hasSextortion) {
    category = "Sextortion";
    riskScore = 95;
    riskLevel = "HIGH";
    stage = "Coercion & Extortion Demand";
    tactics.push("Fear & Intimidation", "Urgency", "Exposure Threat");
    evidence.push({
      id: "dyn-1",
      quote: rawText.slice(0, 120).trim(),
      tactic: "Fear & Intimidation",
      explanation: "Threatens social exposure of private media unless immediate money is paid.",
    });
  } else if (hasUpiOrBank && hasMoneyUrgency) {
    category = lower.includes("kyc") || lower.includes("cbi") || lower.includes("digital arrest")
      ? "Impersonation"
      : "Financial Fraud";
    riskScore = 90;
    riskLevel = "HIGH";
    stage = "Payment Manipulation";
    tactics.push("Authority", "Urgency", "Financial Extraction");
    evidence.push({
      id: "dyn-2",
      quote: rawText.slice(0, 120).trim(),
      tactic: "Authority",
      explanation: "Pairs an impersonated authority or payment pretext with an urgent transfer cue.",
    });
  } else if (hasRomance && hasMoneyUrgency) {
    category = "Romance Scam";
    riskScore = 84;
    riskLevel = "HIGH";
    stage = "Exploitation Attempt";
    tactics.push("Trust Building", "Secrecy", "Urgency");
    evidence.push({
      id: "dyn-3",
      quote: rawText.slice(0, 120).trim(),
      tactic: "Secrecy",
      explanation: "Combines rapid intimacy, secrecy, and an urgent financial ask.",
    });
  } else if (hasUpiOrBank || hasRomance || hasMoneyUrgency) {
    category = hasRomance ? "Romance Scam" : "Financial Fraud";
    riskScore = 52;
    riskLevel = "MEDIUM";
    stage = "Early Escalation";
    tactics.push(hasRomance ? "Liking" : "Pretext & Trust", "Early Pressure");
    evidence.push({
      id: "dyn-4",
      quote: rawText.slice(0, 120).trim(),
      tactic: hasRomance ? "Liking" : "Pretext & Trust",
      explanation: "Emerging pattern worth pausing to verify before sharing info or funds.",
    });
  } else {
    tactics.push("Low Pressure");
    evidence.push({
      id: "dyn-5",
      quote: rawText.slice(0, 100).trim() || "No threatening phrases found.",
      tactic: "Low Pressure",
      explanation: "No coercive combination of secrecy, intimidation, or payment manipulation found.",
    });
  }

  const safetyActions =
    category === "Sextortion"
      ? [
          "Do NOT pay — paying usually triggers repeated demands.",
          "Lock down Instagram/social privacy and block the sender.",
          "Save screenshots of threats and payment IDs as evidence.",
          "Report at cybercrime.gov.in and use StopNCII.org for intimate media.",
        ]
      : riskLevel === "HIGH"
        ? [
            "Do not send money, share OTPs, or enter your UPI PIN.",
            "Disconnect and verify independently via official numbers or trusted family.",
            "Call 1930 immediately if any money was debited.",
          ]
        : riskLevel === "MEDIUM"
          ? [
              "Pause before sharing personal details or transferring funds.",
              "Verify the sender's identity through an independent channel.",
              "Keep friends or family informed if requests escalate.",
            ]
          : ["No high-risk signals detected. Stay cautious with unfamiliar payment requests."];

  const lines = rawText
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const messages: MockMessage[] = lines.map((line, index) => {
    const isUser = /^you\s*:/i.test(line);
    const cleaned = line.replace(/^[a-z0-9 ]+:\s*/i, "");
    return {
      id: `scan-msg-${index}`,
      sender: isUser ? "user" : "counterparty",
      text: cleaned || line,
      time: "Just now",
      flagged: riskLevel !== "LOW" && !isUser,
      tactic: riskLevel !== "LOW" && !isUser ? tactics[index % tactics.length] : undefined,
    };
  });

  return {
    id: `case-local-${Date.now()}`,
    title:
      category === "Benign"
        ? "Quick Scan — No Threat Found"
        : `${category} — Live Scan`,
    category,
    sourceChannel: "Mock Scanner",
    riskLevel,
    riskScore,
    stage,
    tactics,
    summary:
      riskLevel === "LOW"
        ? "No strong manipulation or exploitation chain detected. (Mock analysis — backend AI not connected in this shell.)"
        : `Detected ${riskLevel.toLowerCase()}-risk patterns consistent with ${category.toLowerCase()}. (Mock preview using local rules.)`,
    evidence,
    safetyActions,
    messages,
    createdAt: "Just now",
  };
}
