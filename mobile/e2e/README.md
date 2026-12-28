# SENTINEL Mobile End-to-End Testing (Maestro & Detox)

## Maestro (Recommended for Expo / EAS Preview Builds)

Install Maestro CLI (macOS/Linux/WSL):
```bash
curl -Ls "https://get.maestro.mobile.dev" | bash
```

Run the full 5-flow suite against an installed `com.sentinel.mobile` simulator/emulator build:
```bash
cd mobile
npm run e2e:maestro
```

Flows included in `.maestro/`:
1. `01_onboarding_consent_auth.yaml` — Onboarding → DPDP Act 2023 consent → Private local mode.
2. `02_analyse_scam_and_disclaimer.yaml` — Analyse tab → risk badge, confidence label, `"Risk indicator, not proof"`, `"This was wrong"` feedback.
3. `03_check_before_you_pay.yaml` — Fake Refund UPI triggers `"Pause before paying"`; Benign Dinner Split stays LOW.
4. `04_complaint_packet_guardrails.yaml` — Explicit scammer confirmation + official-use attestation before PDF export.
5. `05_settings_privacy_and_telemetry.yaml` — Opt-in crash reporting / analytics toggles, 1930 directory, Delete All control.

## Detox (Optional Native Prebuild CI)

Generate native projects first:
```bash
cd mobile
npx expo prebuild --clean
npm install --save-dev detox
npx detox build --configuration android.emu.debug
npx detox test --configuration android.emu.debug
```

For iOS Simulator (macOS runner):
```bash
npx detox build --configuration ios.sim.debug
npx detox test --configuration ios.sim.debug
```
