# SENTINEL Privacy Policy (India — DPDP Act, 2023)

**Effective Date:** December 25, 2026  
**Policy Version:** 1.0.0  
**Jurisdiction:** India — Digital Personal Data Protection Act, 2023 (DPDP Act)

---

## 1. Who We Are (Data Fiduciary)

SENTINEL is a proactive digital fraud and social engineering prevention platform designed to help users in India recognize financial scams, romance honey-traps, sextortion threats, impersonation ("Digital Arrest" / KYC fraud), and psychological manipulation before harm occurs.

For questions, consent withdrawal, or grievance redressal, contact our Grievance Officer at:  
**Email:** `privacy@sentinel.safety` *(replace with your registered production contact before public launch)*

---

## 2. Clear Purpose of Data Processing (DPDP Act Section 5)

We collect and process only the minimum personal data necessary for the following explicit, lawful purposes:

1. **Account & Authentication:** Signing you in securely via email/password or Indian phone OTP (`+91`) and enforcing per-user access isolation.
2. **User-Initiated Fraud Analysis:** Examining conversation text, screenshots, or live messages that **you explicitly choose to submit**, to generate risk assessments (`Low` / `Medium` / `High`), manipulation tactic alerts, message-by-message evidence, and safety recommendations.
3. **Optional Case History & Alerts:** Storing your past reports and alerts **only** when you opt into retention (`Store 30 Days` or `Store Until Deleted`).
4. **Security & Abuse Prevention:** Rate limiting, audit logging (PII-free), and protecting service integrity.

We **never** sell personal data, profile you for advertising, train public foundation models on your private chats, or share raw conversations with marketers or brokers.

---

## 3. Per-Source Permissions & No Covert Monitoring

SENTINEL operates strictly on **user-initiated submissions**. We do **not** secretly monitor or scrape WhatsApp, Instagram, Snapchat, Telegram, SMS inboxes, or live phone calls.

Inside the app you independently control permissions for each input source:

- **Pasted & Shared Text:** Text you paste from your clipboard or send via the OS Share Sheet.
- **Screenshot Upload & On-Device OCR:** Images you pick from your gallery. Where supported by your device build, OCR text extraction runs **on-device first** so raw images stay on your phone unless you explicitly opt into server retention.
- **Live Turn Analysis:** Individual replies you type or paste into an active session.

You may revoke any individual source permission at any time under **Settings → Manage DPDP Consent & Permissions**.

---

## 4. PII Redaction Before AI Processing

Before any submitted conversation text is passed to an external LLM API for contextual reasoning, SENTINEL applies automated redaction to mask:

- Phone numbers (Indian 10-digit & international formats)
- Personal names (contextual introductions, salutations, honorifics, and speaker labels where technically detectable)
- UPI IDs, email addresses, URLs, card numbers, bank account numbers, Aadhaar, and PAN identifiers

All LLM and third-party API keys are held **exclusively on the backend server** — no LLM keys or service-role database credentials are ever bundled inside the mobile app or web client.

> *Transparency note:* Automated name and entity redaction is best-effort and may occasionally miss unusual spellings or embedded names inside unstructured text. We recommend removing unnecessary personal identifiers before submitting sensitive chats.

---

## 5. Encryption & Security Safeguards

- **In Transit:** All mobile, web, API, and WebSocket communications use HTTPS/WSS (TLS encryption).
- **At Rest (Server):** Stored conversation transcripts are encrypted using **AES-256-GCM** (`CONVERSATION_ENCRYPTION_KEY`) in addition to database-level encryption and strict **Supabase Row Level Security (RLS)** ensuring users can access only their own records.
- **At Rest (Mobile Device):** Saved local cases are encrypted with a per-device random key stored in the **iOS Keychain / Android Keystore** (`expo-secure-store`), never written as plaintext JSON.
- **Biometric App Lock:** Optional Face ID / Touch ID / Fingerprint lock guards local access to your threat reports when reopening the app.

---

## 6. Your Data Retention Choices

You choose how long submitted conversations and reports are stored:

| Retention Option | Behaviour |
| --- | --- |
| **Don't Store (Ephemeral)** | Text is analysed in memory only and discarded immediately after returning your report. Nothing is saved on your device or in our database. |
| **Store 30 Days** | Reports are kept encrypted for 30 days and automatically purged after expiration. |
| **Store Until Deleted** | Reports stay encrypted under your account until you delete individual cases or tap **Delete All Data**. |

You can change your retention choice at any time in **Settings** or **Manage Consent**.

---

## 7. Your Rights Under India's DPDP Act, 2023

As a **Data Principal**, you have the following rights:

1. **Right to Access & Data Export (Section 11):** Export a structured JSON copy of your profile, consent record, retention choice, saved cases, and alerts at any time via **Settings → Export My Data**.
2. **Right to Correction & Erasure (Section 12):** Edit OCR-extracted messages prior to submission, delete individual cases, or trigger **One-Tap Delete All Data** (permanently erasing local encrypted storage and calling `DELETE /api/v1/auth/me` on the backend when signed in).
3. **Right to Withdraw Consent:** Disable individual source permissions or withdraw consent completely inside **Settings → Manage DPDP Consent & Permissions**. Withdrawal stops future processing; previously stored data can be deleted immediately.
4. **Right to Grievance Redressal (Section 13):** Contact `privacy@sentinel.safety` with any privacy concern. If unresolved within the statutory timeline, you may escalate to the **Data Protection Board of India** as provided under the DPDP Act, 2023.
5. **Right to Nominate (Section 14):** You may nominate another individual to exercise your rights in the event of incapacity or death by contacting our Grievance Officer.

---

## 8. Children's Personal Data (Section 9)

SENTINEL is intended for users aged **18 years and older**. Users under 18 should use the platform only with verifiable consent from a parent or lawful guardian. If we learn personal data of a child was stored without required consent, we will delete it promptly upon notice.

---

## 9. Important Safety & Decision-Support Disclaimer

SENTINEL provides automated **early-warning risk assessments** based on observable conversational patterns and uncertainty-aware reasoning. It is **not** law enforcement, legal advice, or a guarantee of fraud detection, and it **cannot determine with certainty that any person is a criminal**.

If you believe you are experiencing financial fraud, extortion, or a cyber threat in India:
- **Call 1930** (National Cyber Crime Helpline, 24×7 toll-free)
- **Report at:** https://cybercrime.gov.in
- **Intimate-image threats:** https://stopncii.org

---

## 10. Updates to This Policy

We may update this Privacy Policy to reflect legal, technical, or product changes. When material changes occur, we will update the Policy Version and ask for renewed consent inside the app before continuing affected processing.
