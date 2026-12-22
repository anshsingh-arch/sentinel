import { expect, test } from "@playwright/test";

const MOCK_ASSESSMENT = {
  assessment_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  conversation_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  up_to_sequence_no: 3,
  overall_score: 78,
  severity: "CRITICAL",
  detected_category: "honey_trap",
  confidence_band: "HIGH",
  confidence_score: 0.88,
  domain_scores: {
    financial_scam: 44,
    honey_trap: 78,
    sextortion: 0,
    psychological_manipulation: 38,
  },
  escalation_delta: 42,
  detected_tactics: [
    {
      domain: "honey_trap",
      tactic_code: "SUSPICIOUS_SECRECY_REQUEST",
      signal_strength: 0.38,
      evidence_quote: "Keep our plan between us.",
    },
  ],
  supporting_messages: [
    {
      sequence_no: 2,
      domain: "honey_trap",
      tactic_code: "SUSPICIOUS_SECRECY_REQUEST",
      evidence_quote: "Keep our plan between us.",
      explanation: "Requests secrecy around plans.",
      prescam_tactic: null,
    },
  ],
  psychological_tactics: ["Urgency and Scarcity"],
  summary_explanation: "Detected combined trust-building, secrecy, and urgent money request.",
  recommended_actions: ["Do not send money before verifying independently."],
  multiturn: {
    timeline: [
      {
        sequence_no: 1,
        sender_role: "counterparty",
        stage: "trust_and_intimacy_development",
        detected_tactics: ["MANIPULATIVE_TRUST_BUILDING"],
        risk_score: 28,
        severity: "MODERATE",
        risk_delta: 28,
        new_findings: ["MANIPULATIVE_TRUST_BUILDING"],
        reason_for_change: "Initial soft trust-building signal.",
      },
      {
        sequence_no: 2,
        sender_role: "counterparty",
        stage: "exploitation_attempt",
        detected_tactics: ["SUSPICIOUS_SECRECY_REQUEST", "PAYMENT_PRESSURE_REQUEST"],
        risk_score: 78,
        severity: "CRITICAL",
        risk_delta: 50,
        new_findings: ["SUSPICIOUS_SECRECY_REQUEST"],
        reason_for_change: "Escalated with secrecy and urgent money transfer request.",
      },
    ],
    progression: {
      current_stage: "exploitation_attempt",
      stage_sequence: ["trust_and_intimacy_development", "exploitation_attempt"],
      tactic_transitions: ["MANIPULATIVE_TRUST_BUILDING -> SUSPICIOUS_SECRECY_REQUEST"],
      suspicious_request_count: 1,
      urgency_escalation_count: 1,
      secrecy_isolation_count: 1,
      financial_demand_count: 1,
      threat_escalation_count: 0,
      peak_risk_score: 78,
      risk_velocity: 39.0,
    },
    early_warnings: [],
    overall_early_warning_score: 0.82,
    early_warning_triggered: true,
    next_action_forecast: null,
    model_version: "v3.0.0-phase6",
  },
  rag_intelligence: {
    verified_sources: [
      {
        chunk_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        source_title: "FTC Consumer Advice: Romance Scams",
        url: "https://consumer.ftc.gov/articles/what-know-about-romance-scams",
        retrieval_date: "2026-12-21",
        jurisdiction: "GLOBAL",
        source_version: "2024.1",
        source_type: "romance_sextortion_guidance",
        reliability_assessment: "official_authority",
        domain: "honey_trap",
        tactic_code: "FABRICATED_EMERGENCY_MONEY",
        verified_excerpt: "Romance scammers request secrecy before asking for urgent transfers.",
        official_guidance: "Talk to someone you trust before sending money.",
        similarity: 0.81,
      },
    ],
    ai_contextual_explanation: "[AI Interpretation] Matches documented romance scam patterns.",
    knowledge_graph_chains: [],
    retrieval_model: "intfloat/multilingual-e5-small",
    embedding_dimension: 384,
    prompt_injection_sanitized: true,
    separation_notice: "Verified sources are separated from AI interpretation.",
  },
  degraded_mode: false,
  pipeline_version: "v4.0.0-phase7",
  created_at: "2026-12-21T18:00:00Z",
};

test.describe("SENTINEL End-to-End & Mobile Responsiveness", () => {
  test("Landing page preserves brand identity and CTA navigation", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Detect the Threat/i })).toBeVisible();
    await expect(page.getByRole("link", { name: "Analyse a Conversation" })).toHaveAttribute(
      "href",
      "/analyse",
    );
    await expect(page.getByRole("link", { name: "Get Protected" })).toHaveAttribute(
      "href",
      "/register",
    );
    await expect(page.getByRole("link", { name: "Sign In" })).toHaveAttribute("href", "/login");

    // Verify no horizontal overflow on desktop or mobile
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(2);
  });

  test("Registration and Login pages render and validate forms", async ({ page }) => {
    await page.goto("/register");
    await expect(page.getByRole("heading", { name: /Create your SENTINEL account/i })).toBeVisible();
    await page.fill("#reg-email", "tester@example.com");
    await page.fill("#reg-password", "short");
    await page.fill("#reg-confirm", "short");
    await page.getByRole("button", { name: "Create Account" }).click();
    await expect(page.getByText(/at least 8 characters/i)).toBeVisible();

    await page.goto("/login");
    await expect(page.getByRole("heading", { name: /Sign in to SENTINEL/i })).toBeVisible();
  });

  test("Authenticated dashboard, scanner, screenshot OCR, report, history & account deletion", async ({
    page,
  }) => {
    // Seed local test token and mock backend API responses for deterministic E2E flow
    await page.addInitScript(() => {
      window.localStorage.setItem("sentinel_dev_token", "test-e2e-jwt");
    });

    await page.route("**/api/v1/dashboard/stats", (route) =>
      route.fulfill({
        json: {
          total_conversations: 1,
          active_conversations: 1,
          total_analyses: 1,
          open_alerts: 1,
          high_or_critical_analyses: 1,
          average_risk_score: 78,
          severity_distribution: { LOW: 0, MODERATE: 0, HIGH: 0, CRITICAL: 1 },
          recent_conversations: [
            {
              id: MOCK_ASSESSMENT.conversation_id,
              title: "Suspicious Romance Chat",
              source_channel: "manual",
              status: "active",
              latest_risk_score: 78,
              latest_severity: "CRITICAL",
              message_count: 3,
              created_at: "2026-12-21T18:00:00Z",
              updated_at: "2026-12-21T18:00:00Z",
            },
          ],
        },
      }),
    );

    await page.route("**/api/v1/history**", (route) =>
      route.fulfill({
        json: {
          items: [
            {
              assessment_id: MOCK_ASSESSMENT.assessment_id,
              conversation_id: MOCK_ASSESSMENT.conversation_id,
              conversation_title: "Suspicious Romance Chat",
              overall_score: 78,
              severity: "CRITICAL",
              confidence_band: "HIGH",
              domain_scores: MOCK_ASSESSMENT.domain_scores,
              summary_explanation: MOCK_ASSESSMENT.summary_explanation,
              created_at: "2026-12-21T18:00:00Z",
            },
          ],
          total: 1,
          limit: 12,
          offset: 0,
        },
      }),
    );

    await page.route(`**/api/v1/analyses/${MOCK_ASSESSMENT.assessment_id}`, (route) =>
      route.fulfill({ json: MOCK_ASSESSMENT }),
    );
    await page.route(`**/api/v1/conversations/${MOCK_ASSESSMENT.conversation_id}`, (route) =>
      route.fulfill({
        json: {
          id: MOCK_ASSESSMENT.conversation_id,
          title: "Suspicious Romance Chat",
          source_channel: "manual",
          status: "active",
          latest_risk_score: 78,
          latest_severity: "CRITICAL",
          message_count: 2,
          created_at: "2026-12-21T18:00:00Z",
          updated_at: "2026-12-21T18:00:00Z",
          messages: [
            {
              id: "m1",
              conversation_id: MOCK_ASSESSMENT.conversation_id,
              sequence_no: 1,
              sender_role: "counterparty",
              content_redacted: "I've never trusted anyone like this.",
              language_hint: "en",
              created_at: "2026-12-21T18:00:00Z",
            },
            {
              id: "m2",
              conversation_id: MOCK_ASSESSMENT.conversation_id,
              sequence_no: 2,
              sender_role: "counterparty",
              content_redacted: "Keep our plan between us.",
              language_hint: "en",
              created_at: "2026-12-21T18:00:01Z",
            },
          ],
          latest_assessment: MOCK_ASSESSMENT,
        },
      }),
    );
    await page.route("**/api/v1/auth/me", (route) => {
      if (route.request().method() === "DELETE") {
        return route.fulfill({ status: 204 });
      }
      return route.fulfill({
        json: {
          user_id: "11111111-1111-4111-8111-111111111111",
          role: "user",
          display_name: "QA Tester",
          locale: "en-IN",
          ephemeral_default: true,
        },
      });
    });

    // 1. Dashboard renders real KPIs
    await page.goto("/dashboard");
    await expect(page.getByText("Threat Dashboard")).toBeVisible();
    await expect(page.getByText("Suspicious Romance Chat").first()).toBeVisible();

    // 2. Conversation scanner & Screenshot OCR tab
    await page.goto("/analyse");
    await expect(page.getByText("Paste Multi-Turn Conversation")).toBeVisible();
    await page.getByRole("button", { name: /Manual \/ Live WS \/ Screenshot OCR/i }).click();
    await page.getByRole("button", { name: "Screenshot OCR" }).click();
    await expect(page.getByText("1. Upload & Preview Screenshot")).toBeVisible();

    // 3. Analysis report & Risk timeline
    await page.goto(`/analysis/${MOCK_ASSESSMENT.assessment_id}`);
    await expect(page.getByText("Conversation Manipulation Timeline")).toBeVisible();
    await expect(page.getByText("FTC Consumer Advice: Romance Scams")).toBeVisible();

    // 4. Scan history & filtering
    await page.goto("/history");
    await expect(page.getByText("Suspicious Romance Chat")).toBeVisible();

    // 5. Settings & Account data deletion
    await page.goto("/settings");
    await expect(page.getByRole("button", { name: /Delete All My Data/i })).toBeVisible();
    await page.getByRole("button", { name: /Delete All My Data/i }).click();
    await expect(page).toHaveURL(/\/login/);
  });
});
