import { analyzeFinancialText, checkBeforeYouPay } from "@/services/financialRisk";

describe("financialRisk", () => {
  it("flags reverse-UPI QR and PIN refund traps as HIGH with pause interstitial", () => {
    const res = checkBeforeYouPay({
      upiId: "sbi.refund.desk@ybl",
      amount: "8500",
      note: "Scan this QR code and enter your UPI PIN to receive cashback within 5 minutes",
    });

    expect(res.riskLevel).toBe("HIGH");
    expect(res.shouldPauseInterstitial).toBe(true);
    expect(res.confidenceLabel).toBe("High Confidence");
    expect(res.disclaimer.toLowerCase()).toContain("risk indicator, not proof");
    expect(res.signals).toContain("collect_request");
    expect(res.signals).toContain("qr_code");
  });

  it("keeps benign dinner split LOW without pause interstitial", () => {
    const res = checkBeforeYouPay({
      upiId: "riya.sharma@okaxis",
      amount: "450",
      note: "Let's split the dinner bill whenever you're free",
    });

    expect(res.riskLevel).toBe("LOW");
    expect(res.shouldPauseInterstitial).toBe(false);
    expect(res.disclaimer.toLowerCase()).toContain("risk indicator, not proof");
  });

  it("keeps single personal UPI ID without pressure LOW", () => {
    const res = analyzeFinancialText("Send ₹800 for mom's medicines to mom.home@okhdfcbank, no rush.");
    expect(res.riskLevel).toBe("LOW");
    expect(res.shouldPauseInterstitial).toBe(false);
  });

  it("flags shortened KYC phishing links as HIGH and triggers pause", () => {
    const res = checkBeforeYouPay({
      link: "https://bit.ly/sbi-kyc-verify-now",
      amount: "15000",
      note: "Account will be blocked tonight, urgent verification",
    });

    expect(res.riskLevel).toBe("HIGH");
    expect(res.shouldPauseInterstitial).toBe(true);
    expect(res.signals).toContain("payment_link");
  });
});
