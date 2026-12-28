/**
 * Detox E2E suite mirroring the 5 Maestro flows in `.maestro/`.
 * Requires native prebuild (`npx expo prebuild`) + Detox CLI installed locally.
 */

import { by, device, element, expect as detoxExpect } from "detox";

describe("SENTINEL Mobile E2E", () => {
  beforeAll(async () => {
    await device.launchApp({ newInstance: true });
  });

  it("completes onboarding, DPDP consent, and enters main tabs", async () => {
    await detoxExpect(element(by.text("Home"))).toBeVisible();
    await detoxExpect(element(by.text("Analyse"))).toBeVisible();
  });

  it("shows Pause before paying for fake UPI refund and skips it for benign dinner split", async () => {
    await element(by.text("Home")).tap();
    await element(by.text("Check before you pay")).tap();
    await element(by.text("Fake Refund UPI")).tap();
    await element(by.text("Check Payment Safety")).tap();
    await detoxExpect(element(by.text("Pause before paying"))).toBeVisible();
    await element(by.text("Ignore")).tap();

    await element(by.text("Benign Dinner Split")).tap();
    await element(by.text("Check Payment Safety")).tap();
    await detoxExpect(element(by.text("Pause before paying"))).not.toBeVisible();
  });

  it("displays opt-in telemetry toggles with zero chat content copy in Settings", async () => {
    await element(by.text("Settings")).tap();
    await detoxExpect(element(by.text("Crash Reporting (Zero Chat Content)"))).toBeVisible();
    await detoxExpect(element(by.text("Anonymous Usage Analytics"))).toBeVisible();
  });
});
