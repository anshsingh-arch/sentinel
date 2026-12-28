import {
  clearAnalyticsQueue,
  getQueuedAnalyticsEvents,
  isAnalyticsEnabled,
  sanitizeAnalyticsProperties,
  setAnalyticsEnabled,
  trackEvent,
} from "@/services/analytics";
import {
  captureException,
  clearCrashBuffer,
  getCrashBufferSnapshot,
  getDiagnosticBreadcrumbCount,
  isCrashReportingEnabled,
  sanitizeCrashContext,
  scrubDiagnosticText,
  setCrashReportingEnabled,
} from "@/services/crashReporting";

describe("privacy-safe telemetry (crashReporting + analytics)", () => {
  afterEach(() => {
    setCrashReportingEnabled(false);
    setAnalyticsEnabled(false);
    clearCrashBuffer();
    clearAnalyticsQueue();
  });

  it("defaults both crash reporting and analytics to opted-out", () => {
    expect(isCrashReportingEnabled()).toBe(false);
    expect(isAnalyticsEnabled()).toBe(false);
    expect(captureException(new Error("boom"))).toBeNull();
    expect(trackEvent("app_opened")).toBeNull();
    expect(getDiagnosticBreadcrumbCount()).toBe(0);
    expect(getQueuedAnalyticsEvents()).toHaveLength(0);
  });

  it("redacts sensitive PII and secrets from crash messages and drops forbidden keys", () => {
    const fakeJwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.sigxyz";
    const scrubbed = scrubDiagnosticText(
      `Bearer ${fakeJwt} call +91 9876543210 upi scam@ybl pan ABCDE1234F aadhaar 2345 6789 0123 https://evil.test/x`,
    );
    expect(scrubbed).not.toContain(fakeJwt);
    expect(scrubbed).not.toContain("9876543210");
    expect(scrubbed).not.toContain("scam@ybl");
    expect(scrubbed).not.toContain("ABCDE1234F");
    expect(scrubbed).not.toContain("2345 6789 0123");
    expect(scrubbed).not.toContain("https://evil.test/x");

    const ctx = sanitizeCrashContext({
      screen: "analyse",
      transcript: "SECRET CHAT",
      message: "SECRET MSG",
      phone: "9876543210",
      upi: "bad@ybl",
      quote: "pay now",
      isFatal: false,
    });
    expect(ctx).toEqual({ screen: "analyse", isFatal: false });

    setCrashReportingEnabled(true);
    captureException(new Error("Timeout contacting +91 9876543210"), {
      screen: "analyse",
      transcript: "DO NOT STORE",
      ocrText: "DO NOT STORE",
    });
    const snap = getCrashBufferSnapshot();
    expect(snap).toHaveLength(1);
    const serialized = JSON.stringify(snap[0]);
    expect(serialized).not.toContain("9876543210");
    expect(serialized).not.toContain("DO NOT STORE");
  });

  it("allows only content-free analytics properties and strips conversation text", () => {
    const safeProps = sanitizeAnalyticsProperties({
      screen: "analyse",
      risk_level: "HIGH",
      duration_ms: 420,
      transcript: "SECRET CONVERSATION",
      message: "pay ₹20,000",
      quote: "keep between us",
      phone: "+91 9876543210",
      upi: "fraud@ybl",
      name: "Rohan",
      category: "scam@ybl Financial Fraud",
    });

    expect(safeProps.screen).toBe("analyse");
    expect(safeProps.risk_level).toBe("HIGH");
    expect(safeProps.duration_ms).toBe(420);
    expect(safeProps.transcript).toBeUndefined();
    expect(safeProps.message).toBeUndefined();
    expect(safeProps.quote).toBeUndefined();
    expect(safeProps.phone).toBeUndefined();
    expect(safeProps.upi).toBeUndefined();
    expect(safeProps.name).toBeUndefined();
    expect(String(safeProps.category)).not.toContain("scam@ybl");

    setAnalyticsEnabled(true);
    trackEvent("scan_completed", {
      risk_level: "HIGH",
      transcript: "TOP SECRET",
    });
    expect(getQueuedAnalyticsEvents()).toHaveLength(1);
    expect(JSON.stringify(getQueuedAnalyticsEvents()[0])).not.toContain("TOP SECRET");
  });
});
