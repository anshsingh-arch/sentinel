import {
  appendTurnToThread,
  buildRedactedRollingPayload,
  isDuplicateNotification,
  MAX_TURNS_PER_CONTACT,
  MONITORED_APPS,
} from "@/services/rollingMonitor";

describe("rollingMonitor", () => {
  it("restricts monitoring allowlist strictly to WhatsApp, Instagram, and Snapchat", () => {
    const ids = MONITORED_APPS.map((a) => a.id).sort();
    expect(ids).toEqual(["instagram", "snapchat", "whatsapp"]);
  });

  it("caps rolling context per contact and redacts PII before building backend payload", () => {
    let thread = undefined;
    for (let i = 1; i <= MAX_TURNS_PER_CONTACT + 4; i += 1) {
      const result = appendTurnToThread(
        thread,
        "whatsapp",
        "Unknown Sender",
        `Message ${i}: call +91 9876543210`,
        1_000_000 + i * 1000,
        `evt-${i}`,
      );
      thread = result.thread;
    }

    expect(thread).toBeDefined();
    expect(thread?.turns).toHaveLength(MAX_TURNS_PER_CONTACT);
    expect(thread?.turns[0]?.rawText).toContain("Message 5:");

    const payload = buildRedactedRollingPayload(thread!);
    expect(payload.ephemeral).toBe(true);
    for (const msg of payload.messages ?? []) {
      expect(msg.content).not.toContain("9876543210");
    }
  });

  it("deduplicates identical notifications inside the 60-second window", () => {
    const { thread } = appendTurnToThread(
      undefined,
      "instagram",
      "Stranger",
      "Send ₹5,000 urgently",
      1_000_000,
      "evt-1",
    );
    expect(isDuplicateNotification(thread, "Send ₹5,000 urgently", 1_015_000)).toBe(true);
    expect(isDuplicateNotification(thread, "Send ₹5,000 urgently", 1_120_000)).toBe(false);
    expect(isDuplicateNotification(thread, "Different message", 1_005_000)).toBe(false);
  });
});
