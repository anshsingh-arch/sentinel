import { formatRedactionSummary, redactClientPii } from "@/utils/piiRedact";

describe("piiRedact", () => {
  it("redacts Indian phones, UPI IDs, emails, Aadhaar, PAN, and speaker names", () => {
    const sample = [
      "Rohan Sharma: Call me at +91 9876543210 or email rohan@example.com",
      "Rohan Sharma: Pay to fake.desk@ybl. Aadhaar 2345 6789 0123 PAN ABCDE1234F",
    ].join("\n");

    const res = redactClientPii(sample);

    expect(res.redactedText).not.toContain("9876543210");
    expect(res.redactedText).not.toContain("rohan@example.com");
    expect(res.redactedText).not.toContain("fake.desk@ybl");
    expect(res.redactedText).not.toContain("2345 6789 0123");
    expect(res.redactedText).not.toContain("ABCDE1234F");
    expect(res.redactedText).not.toContain("Rohan Sharma:");
    expect(res.totalRedacted).toBeGreaterThanOrEqual(5);

    const summary = formatRedactionSummary(res.counts);
    expect(summary).toContain("on-device before sending");
  });

  it("preserves benign non-PII phrasing and stops false name redactions", () => {
    const res = redactClientPii("Bank Officer: Share your OTP immediately.");
    expect(res.redactedText).toContain("Bank Officer:");
    expect(res.totalRedacted).toBe(0);
    expect(formatRedactionSummary(res.counts)).toBeNull();
  });
});
