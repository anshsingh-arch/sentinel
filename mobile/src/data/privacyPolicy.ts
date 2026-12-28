export interface PrivacyPolicySection {
  id: string;
  heading: string;
  body: string;
  bullets?: string[];
}

export const PRIVACY_POLICY_VERSION = "1.0.0";
export const PRIVACY_POLICY_EFFECTIVE_DATE = "25 December 2026";

export const PRIVACY_POLICY_SECTIONS: PrivacyPolicySection[] = [
  {
    id: "purpose",
    heading: "1. Clear Purpose (DPDP Act 2023, Sec. 5)",
    body: "SENTINEL processes only the data needed to detect potential financial fraud, romance honey-traps, sextortion, impersonation, and manipulation patterns in conversations you explicitly submit.",
    bullets: [
      "Account sign-in via email/password or Indian (+91) phone OTP.",
      "User-initiated threat analysis returning evidence, timeline, and safety steps.",
      "Optional encrypted case storage strictly based on your chosen retention setting.",
      "No advertising profiles, no data resale, and no covert background monitoring.",
    ],
  },
  {
    id: "sources",
    heading: "2. Per-Source Permissions",
    body: "We never secretly read WhatsApp, Instagram, Snapchat, Telegram, SMS inboxes, or calls. You independently control three user-initiated permissions:",
    bullets: [
      "Pasted & Shared Text — clipboard or OS Share Sheet submissions.",
      "Screenshot Upload & On-Device OCR — images you pick; OCR runs on-device first where supported.",
      "Live Turn Analysis — replies you type or paste during an active chat.",
    ],
  },
  {
    id: "redaction",
    heading: "3. Automated PII Redaction",
    body: "Before text is sent to any external LLM for reasoning, SENTINEL masks phone numbers, contextual personal names, UPI IDs, emails, URLs, card/bank numbers, Aadhaar, and PAN identifiers where technically detectable.",
    bullets: [
      "All LLM and database service-role API keys live strictly on the backend server.",
      "No AI secret key is ever bundled inside the mobile app.",
      "Redaction is best-effort — remove extra identifying details before submitting if unsure.",
    ],
  },
  {
    id: "encryption",
    heading: "4. Encryption & Device Security",
    body: "Conversations are protected in transit and at rest across both cloud and mobile layers:",
    bullets: [
      "TLS (HTTPS/WSS) encrypts every network request.",
      "Server-side AES-256-GCM encryption protects stored transcripts alongside Supabase Row Level Security.",
      "Mobile local cases are encrypted using a random per-device key kept in iOS Keychain / Android Keystore.",
      "Optional Face ID / Fingerprint app lock protects local viewing on your phone.",
    ],
  },
  {
    id: "retention",
    heading: "5. Data Retention Choices",
    body: "You control whether and how long SENTINEL keeps your reports:",
    bullets: [
      "Don't Store (Ephemeral): Analysed in memory only and discarded immediately.",
      "Store 30 Days: Kept encrypted for 30 days, then purged automatically.",
      "Store Until Deleted: Kept encrypted until you remove individual cases or tap Delete All Data.",
    ],
  },
  {
    id: "rights",
    heading: "6. Your DPDP Act 2023 Rights",
    body: "As a Data Principal in India, you can exercise your statutory rights directly inside Settings:",
    bullets: [
      "Access & Export (Sec. 11): Download a structured JSON copy of your profile, consent, cases, and alerts.",
      "Correction & Erasure (Sec. 12): Edit OCR lines before analysis or use One-Tap Delete All Data.",
      "Withdraw Consent: Disable any source permission or withdraw consent in Manage Consent.",
      "Grievance Redressal (Sec. 13): Contact privacy@sentinel.safety; unresolved complaints may be escalated to the Data Protection Board of India.",
    ],
  },
  {
    id: "disclaimer",
    heading: "7. Safety & Children's Policy",
    body: "SENTINEL is designed for users 18+ (or with verifiable parental consent under Sec. 9). It provides early-warning decision support only — it is not law enforcement, legal advice, or proof that any individual is a criminal. For active fraud or sextortion in India, call 1930 or report at cybercrime.gov.in.",
  },
];
