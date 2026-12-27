# Apple App Store — Privacy Nutrition Labels & Review Notes

> **App:** SENTINEL (`com.sentinel.mobile`) · **Bundle ID:** `com.sentinel.mobile` · **Version:** 1.0.0

---

## 1. App Store Connect Privacy Nutrition Labels

### Tracking
- **Data Used to Track You:** **None** (`NSPrivacyTracking: false`, zero IDFA, zero third-party ad SDKs).

### Data Linked to You (Only if User Signs In via Optional Supabase Auth)
| Data Type | Linked to You? | Used for Tracking? | Purpose |
| --- | :---: | :---: | --- |
| **Contact Info → Email Address / Phone Number** | Yes (if user creates an optional account) | No | App Functionality (Authentication, account export/deletion under DPDP Act 2023) |

> Users who choose **Private Local Mode** (no account) share **no** Email Address or Phone Number.

### Data Not Linked to You
| Data Type | Collected? | Linked? | Tracking? | Purpose & Notes |
| --- | :---: | :---: | :---: | --- |
| **User Content → Other User Content** (pasted / shared conversation text) | Only when user taps Analyse | No (PII-redacted on-device + server-side before analysis; ephemeral by default) | No | App Functionality (Scam/manipulation risk analysis) |
| **User Content → Photos or Videos** (screenshots) | **Not collected off-device** (processed via on-device OCR preview before user confirms) | No | No | On-device preview only |
| **Diagnostics → Crash Data** | **Optional / Opt-in only** (default **OFF** in Settings) | No | No | App Functionality / Stability (scrubbed error type & screen name only; zero chat text or PII) |
| **Usage Data → Product Interaction** | **Optional / Opt-in only** (default **OFF** in Settings) | No | No | Analytics (anonymous event counts; zero chat text or identifiers) |

### Data Not Collected
- Financial Info (UPI PIN, Bank Account, Cards)
- Location (Precise or Coarse)
- Contacts / Address Book
- Browsing History / Search History
- Health & Fitness / Sensitive Info
- Identifiers (Device ID / Advertising ID)
- Audio / Call Logs / SMS

---

## 2. Privacy Manifest (`ios.privacyManifests` in `mobile/app.json`)

```json
{
  "NSPrivacyTracking": false,
  "NSPrivacyTrackingDomains": [],
  "NSPrivacyCollectedDataTypes": [],
  "NSPrivacyAccessedAPITypes": [
    {
      "NSPrivacyAccessedAPIType": "NSPrivacyAccessedAPICategoryUserDefaults",
      "NSPrivacyAccessedAPITypeReasons": ["CA92.1"]
    }
  ]
}
```
- **`CA92.1` Rationale:** Used exclusively by React Native / Expo `AsyncStorage` to persist non-sensitive user preferences (onboarding completion, retention policy choice, haptics, reduced motion, and opt-in telemetry switches). Local saved cases are encrypted using a SecureStore/Keychain-backed key.

---

## 3. App Store Review Notes (Paste into App Store Connect)

> **Demo / Review Access:**
> Reviewers can tap **"Continue in Private Local Mode"** after completing Onboarding and the DPDP Act 2023 Consent screen—no phone number or email sign-in is required to test all features.
>
> **Core Capabilities to Review:**
> 1. **Analyse Tab:** Paste a sample message (e.g., `"Your SBI account will be blocked today, share your OTP immediately"`) or pick a screenshot to preview on-device OCR extraction and view quoted evidence, confidence label, timeline, and `"Risk indicator, not proof"` disclaimer.
> 2. **Check Before You Pay:** Tap the **"Fake Refund UPI"** sample on the Home → Check Before You Pay screen to test the full-screen `"Pause before paying"` safety modal.
> 3. **Share Extension ("Share to Sentinel"):** On iOS, SENTINEL uses a standard Share Sheet extension (`ios-share-extension/`) so users explicitly share suspicious text or screenshots to SENTINEL. **iOS does NOT expose private WhatsApp/Instagram/Snapchat databases or notifications, and SENTINEL does NOT claim or attempt hidden monitoring on iOS.**
> 4. **Confirmed-Only Reporting:** High-risk cases require explicit `"Do you confirm this person is a scammer?"` confirmation and an official-use-only attestation before exporting a PDF packet for India's `1930` helpline / `cybercrime.gov.in`.
> 5. **Export Compliance:** `ITSAppUsesNonExemptEncryption: false` (uses standard iOS HTTPS/TLS and OS Keychain cryptography only).
> 6. **Deletion Compliance (Guideline 5.1.1(v)):** One-tap **Delete All Data** is available directly in `Settings`.
