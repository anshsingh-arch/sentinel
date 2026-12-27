# Google Play Store — Data Safety Form & Notification Listener Justification

> **App:** SENTINEL (`com.sentinel.mobile`) · **Target Region:** India · **Version:** 1.0.0

---

## 1. Google Play Data Safety Form Answers

### High-Level Questions
| Question | Answer |
| --- | --- |
| Does your app collect or share any of the required user data types? | **Yes** (only when user explicitly signs in or submits text for analysis) |
| Is all of the user data collected by your app encrypted in transit? | **Yes** (TLS 1.2+ HTTPS to `sentinel-api-yf4c.onrender.com` and Supabase) |
| Do you provide a way for users to request that their data be deleted? | **Yes** (One-tap **Delete All Data** in `Settings`, plus DPDP Act 2023 web deletion request) |
| Is user data encrypted at rest? | **Yes** (On-device encrypted via Keystore-backed key; server-side AES-256-GCM) |
| Does the app follow the Families Policy? | **No** (Target audience: 16+ / General India smartphone users) |

### Data Types Matrix
| Category | Data Type | Collected? | Shared? | Ephemeral? | Required or Optional? | Purpose |
| --- | --- | :---: | :---: | :---: | :---: | --- |
| **Personal info** | Email address / Phone number (for optional Supabase Auth) | Yes (Optional) | No | No | **Optional** (users may use Private Local Mode without an account) | Account management, App functionality |
| **Messages** | Other in-app messages (user-pasted text, shared text, or opted-in notification snippet) | Yes (when user scans) | Processed by backend LLM API strictly to return risk analysis (no ads, no broker sharing) | **Yes by default** in Zero-Retention / Ephemeral mode (`ephemeral: true`); stored only if user selects `30_days` or `until_deleted` | **Optional** (user explicitly initiates scan or enables opt-in monitor) | App functionality (Fraud & scam risk detection) |
| **Photos & videos** | Photos (screenshots selected by user for OCR) | No (processed on-device first; never auto-uploaded) | No | Yes | **Optional** | App functionality (OCR text extraction) |
| **App info & performance** | Crash logs (scrubbed error type & screen name only) | Opt-in only | No | No | **Optional** (defaults **OFF**) | Diagnostics (zero chat content, zero PII) |
| **App activity** | App interactions (button/screen event counts, zero message content) | Opt-in only | No | No | **Optional** (defaults **OFF**) | Analytics (defaults **OFF**) |
| **Financial info** | Payment info / UPI PIN / Bank account numbers | **No** | No | N/A | Never collected | — |
| **Location / Contacts / SMS / Call Log** | Precise/coarse location, Contacts, SMS, Call logs | **No** | No | N/A | **Explicitly blocked** in `app.json` | — |

### Data Deletion URL & In-App Flow
- **In-app:** `Settings → Delete All Data` permanently wipes local encrypted cases, Keystore key, feedback log, monitoring audit log, telemetry buffers, and calls `DELETE /api/v1/auth/account` when signed in.
- **Privacy Policy URL:** `https://sentinel-beta-brown.vercel.app/privacy` (matching in-app `docs/PRIVACY_POLICY.md`).

---

## 2. Android `BIND_NOTIFICATION_LISTENER_SERVICE` Policy Justification

SENTINEL includes an **optional, strictly user-initiated** Android native module (`modules/sentinel-notification-monitor`) that uses `NotificationListenerService`.

### What SENTINEL Does **NOT** Use
- **Zero Accessibility Services:** `android.permission.BIND_ACCESSIBILITY_SERVICE` is explicitly blocked in `app.json` (`blockedPermissions`).
- **Zero SMS / Call Log / Contacts Permissions:** `READ_SMS`, `RECEIVE_SMS`, `READ_CALL_LOG`, `READ_CONTACTS`, and Location permissions are explicitly blocked.
- **Zero Hidden / Background Spying:** Nothing is ever read until the user completes the 3-step opt-in walkthrough, manually grants Android Notification Access, and toggles on one or more apps.

### Hard-Coded Safety Constraints (Verifiable in Source)
1. **Strict 3-App Allowlist:** Only processes notifications originating from:
   - WhatsApp (`com.whatsapp`, `com.whatsapp.w4b`)
   - Instagram (`com.instagram.android`)
   - Snapchat (`com.snapchat.android`)
   All other app notifications (including OTPs, SMS, banking apps, emails, and system alerts) are ignored immediately in native Kotlin code.
2. **Per-App Toggles & Instant Pause:** Users control each app independently inside `Monitor Settings`, with a single **Pause Monitoring** button and **Turn Off** toggle.
3. **On-Device PII Redaction Before Analysis:** Phone numbers, UPI IDs, emails, Aadhaar, PAN, and likely person names are masked locally (`redactClientPii`) before any rolling snippet leaves the device with `ephemeral: true`.
4. **Full User Transparency Log:** The **Exactly What Was Read** audit log displays every processed snippet verbatim, letting users verify and wipe it instantly.
5. **No Automatic Actions:** SENTINEL never replies to messages, blocks contacts, clicks links, or files cybercrime complaints without explicit user confirmation.

### Play Console Form Justification Copy (Paste-Ready)
> *SENTINEL is a personal digital safety and scam-prevention app for users in India. Its core optional feature helps users detect emerging financial fraud, romance scams, honey traps, and sextortion inside incoming chat notifications from WhatsApp, Instagram, and Snapchat before they suffer financial loss. Users must explicitly complete an in-app disclosure walkthrough, manually enable Notification Access in Android Settings, and toggle individual apps ON. All other apps (including banking and SMS OTPs) are strictly ignored via a hard-coded package allowlist. Detected snippets are redacted on-device to mask phone numbers and personal identifiers before ephemeral risk analysis, shown in a verbatim "Exactly What Was Read" transparency log, and can be paused or wiped with one tap. SENTINEL does NOT use AccessibilityService, READ_SMS, or background hidden monitoring.*

### 60-Second Play Review Video Script
1. **0:00–0:10:** Launch SENTINEL, show DPDP Act 2023 consent screen and dark Home tab.
2. **0:10–0:25:** Open **Opt-In Monitoring**, walk through the 3-step explanation highlighting the hard-coded allowlist (WhatsApp, Instagram, Snapchat only) and prominent statement that banking/OTP apps are ignored.
3. **0:25–0:40:** Grant Notification Access in Android Settings, return to SENTINEL, toggle WhatsApp ON, show **Pause** button.
4. **0:40–0:55:** Receive a test WhatsApp scam message (`"Share your OTP or your SBI account will be blocked"`), show high-priority local alert deep-linking to the **Evidence** screen with `"Risk indicator, not proof"`.
5. **0:55–1:00:** Open **Exactly What Was Read** log, tap **Pause** and **Clear All**, demonstrating instant user control.
