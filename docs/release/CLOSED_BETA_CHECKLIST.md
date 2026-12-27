# SENTINEL Mobile — Closed Beta Release Checklist (India v1.0.0)

Use this checklist before inviting closed-beta testers on **Google Play (Internal / Closed Testing)** and **Apple TestFlight**.

---

## 1. Automated Verification Gates (Must All Be Green)
- [ ] `cd backend && .\.venv\Scripts\python.exe -m ruff check app tests evals` → 0 errors
- [ ] `cd backend && .\.venv\Scripts\python.exe -m mypy app --strict` → 0 errors
- [ ] `cd backend && .\.venv\Scripts\python.exe -m pytest -q` → 114+ passed, 0 failed
- [ ] `cd mobile && npm run typecheck` → 0 errors
- [ ] `cd mobile && npm test` → All Jest unit tests passed
- [ ] `cd mobile && $env:EXPO_NO_TELEMETRY='1'; npx expo config --type public` → Valid JSON, zero errors
- [ ] `cd mobile && $env:EXPO_NO_TELEMETRY='1'; npx expo export --platform web` → Exit 0
- [ ] Maestro E2E flows (`.maestro/01`–`05`) verified on at least 1 Android emulator and 1 iOS simulator preview build.

## 2. Security, Privacy & DPDP Act 2023 Verification
- [ ] Confirmed **0** server secrets (`SUPABASE_SERVICE_ROLE_KEY`, `LLM_API_KEY`, `HF_API_TOKEN`, `CONVERSATION_ENCRYPTION_KEY`) in `mobile/` bundle.
- [ ] Confirmed **0** `AccessibilityService` / `BIND_ACCESSIBILITY_SERVICE` / `READ_SMS` / `READ_CALL_LOG` permissions in built Android APK/AAB manifest.
- [ ] Confirmed `Crash Reporting` and `Anonymous Usage Analytics` default to **OFF** on fresh install and transmit zero chat text/PII when toggled ON.
- [ ] Verified fresh install flow: Onboarding → DPDP Act 2023 Consent → Auth/Private Local Mode.
- [ ] Verified **Delete All Data** wipes local encrypted cases, Keychain/Keystore key, monitoring audit log, telemetry queues, and backend records.
- [ ] Verified **Export My Data (JSON)** works in both Private Local Mode and authenticated Supabase mode.
- [ ] Verified **Biometric App Lock** (Fingerprint / Face ID) locks app on background/resume and unlocks cleanly.

## 3. Core Fraud-Safety & India-Specific UX Checks
- [ ] **Financial Risk:** Fake QR/UPI PIN refund trap triggers `"Pause before paying"` full-screen modal; benign dinner split & mom pharmacy bill stay LOW.
- [ ] **Multilingual Testing:** Testers validate real-world screenshots & pasted chats in **English, Hinglish, Hindi (Devanagari), and Kannada**.
- [ ] **False Alarm Feedback:** `"This was wrong"` button logs feedback and dismisses alert cleanly.
- [ ] **Complaint Packet Guardrails:** Cannot build packet without explicit `"Yes, confirm"`; cannot export PDF without Official-Use Only attestation; daily export cap (`5/24h`) works.
- [ ] **Sextortion Care:** Packet explicitly excludes intimate media and surfaces **StopNCII.org**, **Tele-MANAS (`14416`)**, **iCall (`9152987821`)**, and **`cybercrime.gov.in`**.
- [ ] **Disclaimers & Confidence:** Every result shows `Low / Medium / High Confidence` pill and `"Risk indicator, not proof"`.
- [ ] **Abuse Prevention:** Bare phone/UPI lookup and doxxing queries are blocked cleanly by backend `AbuseGuard` (`400`).

## 4. Platform-Specific Monitoring Checks
- [ ] **Android:** 3-step Notification Access walkthrough → toggle WhatsApp/Instagram/Snapchat individually → verify banking/OTP notifications are **ignored** → verify **Exactly What Was Read** audit log → verify instant **Pause**.
- [ ] **iOS:** Verify **"Share to Sentinel"** extension appears in the iOS Share Sheet and opens `Analyse` with prefilled text/image.

## 5. EAS Build & Distribution Steps
1. Link EAS project (once, interactively):
   ```bash
   cd mobile
   npx eas login
   npx eas init
   ```
2. Build Closed Beta Preview Artifacts:
   ```bash
   npm run eas:preview:android   # Internal APK for closed testers
   npm run eas:preview:ios       # Internal / TestFlight build (requires Apple Developer account)
   ```
3. Configure optional runtime env vars in EAS Dashboard (`eas secret:create`):
   - `EXPO_PUBLIC_API_URL=https://sentinel-api-yf4c.onrender.com`
   - `EXPO_PUBLIC_SUPABASE_URL=https://xqgnkthoqpneclovzusj.supabase.co`
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY=<publishable_key_only>`
   - *(Optional)* `EXPO_PUBLIC_SENTRY_DSN=<sentry_dsn>`
   - *(Optional)* `EXPO_PUBLIC_ANALYTICS_ENDPOINT=<privacy_safe_endpoint>`
4. Upload to **Google Play Console → Testing → Closed Testing** (min 12–20 India testers for 14 days if using a personal developer account) and **App Store Connect → TestFlight**.

## 6. Closed Beta Tester Feedback Loop (2 Weeks)
- Target mix: **20–50 testers** across Android (budget & flagship devices, Android 11–15) and iOS (iOS 16–18), speaking English, Hindi, Hinglish, and Kannada.
- Track ONLY privacy-safe metrics (opt-in crash-free rate, scan completion latency, false-alarm feedback rate, qualitative UX survey—**never** collect tester chat transcripts).
- **Go / No-Go Production Gate:**
  - Crash-free sessions `>= 99.0%`
  - Zero PII leaks in backend or crash logs
  - False-positive complaints reviewed and addressed on genuine family/romance chats
  - Play Store Data Safety + NotificationListener review video approved
  - App Store Privacy Labels + Review Notes approved
