import type { MockCase } from "@/data/mockData";
import {
  buildComplaintPacket,
  buildComplaintPdfHtml,
  checkComplaintExportQuota,
  exportComplaintPacketPdf,
  MAX_DAILY_COMPLAINT_EXPORTS,
} from "@/services/complaintPacket";

const BASE_CASE: MockCase = {
  id: "case-test-001",
  title: "Extortion Attempt <script>alert(1)</script>",
  category: "Sextortion",
  sourceChannel: "Pasted Chat",
  riskLevel: "HIGH",
  riskScore: 92,
  stage: "Threat or Extortion Demand",
  tactics: ["Intimate Media Threat", "Urgency"],
  summary: "Threatened to leak recorded video call unless ₹15,000 is sent.",
  evidence: [
    {
      id: "ev-1",
      quote: "Pay ₹15,000 to scam@ybl or I leak <script>alert(1)</script>",
      tactic: "Coercive Extortion",
      explanation: "Pairs monetary demand with exposure threat.",
    },
  ],
  safetyActions: ["Do not pay", "Preserve evidence", "Call 1930"],
  messages: [
    {
      id: "m-1",
      sender: "counterparty",
      text: "Send ₹15,000 to scam@ybl or call +91 9876543210 @bad_handle",
      time: "10:15 PM",
      flagged: true,
      tactic: "Coercive Extortion",
    },
  ],
  createdAt: "Today",
};

describe("complaintPacket", () => {
  it("refuses to build a packet without explicit user confirmation", () => {
    expect(() => buildComplaintPacket(BASE_CASE, { confirmed: false })).toThrow(
      /explicit user confirmation/i,
    );
  });

  it("includes sextortion support resources and excludes intimate media", () => {
    const packet = buildComplaintPacket(BASE_CASE, { confirmed: true, moneyLost: false });
    expect(packet.confirmedByUser).toBe(true);
    expect(packet.isSextortion).toBe(true);
    expect(packet.screenshotRefs).toEqual([]);
    expect(packet.excludeMediaNotice).toContain("intentionally excluded");
    const titles = packet.sextortionSupportResources.map((r) => r.title);
    expect(titles.some((t) => t.includes("StopNCII"))).toBe(true);
    expect(titles.some((t) => t.includes("Tele-MANAS"))).toBe(true);
    expect(titles.some((t) => t.includes("iCall"))).toBe(true);
    expect(packet.suspectIdentifiers.upiIds).toContain("scam@ybl");
  });

  it("escapes XSS HTML and stamps official-use disclaimer in PDF output", () => {
    const packet = buildComplaintPacket(BASE_CASE, { confirmed: true });
    const html = buildComplaintPdfHtml(packet);
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("Risk indicator, not proof");
    expect(html).toContain("Official Reporting Only");
  });

  it("enforces MAX_DAILY_COMPLAINT_EXPORTS = 5", async () => {
    const packet = buildComplaintPacket(BASE_CASE, { confirmed: true });
    expect(MAX_DAILY_COMPLAINT_EXPORTS).toBe(5);
    for (let i = 0; i < MAX_DAILY_COMPLAINT_EXPORTS; i += 1) {
      const res = await exportComplaintPacketPdf(packet);
      expect(res.ok).toBe(true);
    }
    const quota = checkComplaintExportQuota();
    expect(quota.allowed).toBe(false);
    expect(quota.remaining).toBe(0);
    const blocked = await exportComplaintPacketPdf(packet);
    expect(blocked.ok).toBe(false);
    expect(blocked.message).toContain("Daily export limit reached");
  });
});
