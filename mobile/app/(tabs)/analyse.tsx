import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Animated,
  type LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { AnalysisResultView } from "@/components/analyse/AnalysisResultView";
import { AnalyseStatusCard } from "@/components/analyse/AnalyseStatusCard";
import { OcrReviewSection } from "@/components/analyse/OcrReviewSection";
import { ScreenContainer } from "@/components/layout/ScreenContainer";
import { PauseBeforePayingModal } from "@/components/security/PauseBeforePayingModal";
import { EvidenceChip } from "@/components/ui/EvidenceChip";
import { GlassCard } from "@/components/ui/GlassCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useApp } from "@/context/AppContext";
import { ANALYSE_PRESETS, runMockAnalysis, type AnalysePreset } from "@/data/mockData";
import { useIncomingShare } from "@/hooks/useIncomingShare";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { sendScamAlertNotification } from "@/services/alertNotifications";
import {
  AnalyseApiError,
  analyseConversationApi,
  mapApiResponseToCase,
  type AnalyseApiRequest,
  type AnalyseApiResponse,
  type AnalyseMessagePayload,
  type OcrSource,
} from "@/services/analyseApi";
import {
  analyzeFinancialText,
  type FinancialRiskAssessment,
} from "@/services/financialRisk";
import {
  parseTranscriptToTurns,
  runOnDeviceOcr,
  type OcrTurnDraft,
  type SelectedScreenshot,
} from "@/services/onDeviceOcr";
import { useResponsive } from "@/theme/responsive";
import { colors, radii, spacing } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";
import { formatRedactionSummary, redactClientPii } from "@/utils/piiRedact";

type InputMode = "paste" | "screenshot";
type FlowStatus = "idle" | "loading" | "error" | "offline" | "result";

function buildOfflinePreviewResponse(
  rawText: string,
  submittedMessages: AnalyseMessagePayload[],
  ocrSource: OcrSource,
): AnalyseApiResponse {
  const local = runMockAnalysis(rawText);
  return {
    analysis_id: local.id,
    risk_level: local.riskLevel,
    risk_score: local.riskScore,
    category: local.category === "Benign" ? "Benign" : local.category,
    manipulation_tactics: local.tactics,
    message_evidence: local.evidence.map((ev, idx) => ({
      sequence_no: idx + 1,
      sender_role: "counterparty",
      quoted_phrase: ev.quote,
      tactic: ev.tactic,
      trigger_label: `"${ev.quote}" triggered ${ev.tactic}`,
      explanation: ev.explanation,
      domain: local.category.toLowerCase().replace(/\s+/g, "_"),
    })),
    timeline: submittedMessages.map((msg, idx) => ({
      sequence_no: idx + 1,
      sender_role: msg.sender_role,
      stage: idx === submittedMessages.length - 1 ? local.stage : "Early Turn",
      risk_score:
        idx === submittedMessages.length - 1
          ? local.riskScore
          : Math.round((local.riskScore * (idx + 1)) / Math.max(1, submittedMessages.length)),
      risk_level:
        idx === submittedMessages.length - 1
          ? local.riskLevel
          : local.riskLevel === "HIGH"
            ? "MEDIUM"
            : "LOW",
      risk_delta: idx === 0 ? 0 : Math.round(local.riskScore / Math.max(1, submittedMessages.length)),
      detected_tactics: idx === submittedMessages.length - 1 ? local.tactics.slice(0, 2) : [],
      reason_for_change:
        idx === submittedMessages.length - 1
          ? "Local heuristic preview detected combined risk phrasing."
          : "Turn recorded for chronological comparison.",
    })),
    recommended_actions: local.safetyActions,
    summary: local.summary,
    uncertainty_note:
      "Offline quick preview cannot determine intent with certainty or establish that anyone is a criminal. Reconnect to run full backend analysis.",
    confidence_band: "LOW",
    ocr_source: ocrSource,
    degraded_mode: true,
    model_version: "offline-preview-v1",
    created_at: new Date().toISOString(),
  };
}

export default function AnalyseScreen() {
  const router = useRouter();
  const routeParams = useLocalSearchParams<{ mode?: string }>();
  const { apiBaseUrl, consent, ephemeralDefault, addCase, hapticsEnabled } = useApp();
  const { scaleFont } = useResponsive();
  const { isOnline, isChecking, refresh } = useNetworkStatus();
  const { reducedMotion } = useReducedMotion();
  const { sharedPayload, clearSharedPayload } = useIncomingShare();

  const abortRef = useRef<AbortController | null>(null);
  const [segWidth, setSegWidth] = useState(0);
  const segPillX = useRef(new Animated.Value(0)).current;
  const hasSegMeasuredRef = useRef(false);

  const [mode, setMode] = useState<InputMode>("paste");
  const [redactionNotice, setRedactionNotice] = useState<string | null>(null);
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(ANALYSE_PRESETS[1].id);
  const [inputText, setInputText] = useState<string>(ANALYSE_PRESETS[1].transcript);
  const [sourceTag, setSourceTag] = useState<OcrSource>("text_paste");
  const [screenshot, setScreenshot] = useState<SelectedScreenshot | null>(null);
  const [ocrTurns, setOcrTurns] = useState<OcrTurnDraft[]>([]);
  const [ocrNotice, setOcrNotice] = useState<string | null>(null);
  const [ocrEngine, setOcrEngine] = useState<"mlkit_on_device" | "manual_review" | null>(null);
  const [ephemeral, setEphemeral] = useState<boolean>(ephemeralDefault);

  const handleSegLayout = (event: LayoutChangeEvent) => {
    const w = event.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - segWidth) > 0.5) {
      setSegWidth(w);
    }
  };

  useEffect(() => {
    if (segWidth <= 0) return;
    const slotW = (segWidth - 8) / 2;
    const targetX = mode === "paste" ? 0 : slotW;
    if (!hasSegMeasuredRef.current || reducedMotion) {
      hasSegMeasuredRef.current = true;
      segPillX.setValue(targetX);
      return;
    }
    Animated.spring(segPillX, {
      toValue: targetX,
      stiffness: 260,
      damping: 28,
      mass: 0.85,
      useNativeDriver: true,
    }).start();
  }, [mode, reducedMotion, segPillX, segWidth]);

  const [status, setStatus] = useState<FlowStatus>("idle");
  const [errorTitle, setErrorTitle] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [result, setResult] = useState<AnalyseApiResponse | null>(null);
  const [isOfflinePreview, setIsOfflinePreview] = useState<boolean>(false);
  const [lastSubmittedMessages, setLastSubmittedMessages] = useState<AnalyseMessagePayload[]>([]);
  const [savedFlag, setSavedFlag] = useState<boolean>(false);
  const [financialAlert, setFinancialAlert] = useState<FinancialRiskAssessment | null>(null);
  const [showPauseModal, setShowPauseModal] = useState<boolean>(false);

  // Respect ?mode=screenshot route parameter
  useEffect(() => {
    if (routeParams.mode === "screenshot") {
      setMode("screenshot");
    }
  }, [routeParams.mode]);

  // Accept incoming Share-Sheet text or image payloads (Android Intent & iOS Share Extension)
  useEffect(() => {
    if (!sharedPayload) return;
    if (sharedPayload.imageUri) {
      const sharedAsset: SelectedScreenshot = {
        uri: sharedPayload.imageUri,
        width: 0,
        height: 0,
        mimeType: sharedPayload.mimeType ?? "image/jpeg",
      };
      setMode("screenshot");
      setScreenshot(sharedAsset);
      setStatus("idle");
      setResult(null);
      void runOnDeviceOcr(sharedAsset).then((ocrResult) => {
        setOcrTurns(ocrResult.turns);
        setOcrNotice(
          ocrResult.warning ? `${ocrResult.notice} ${ocrResult.warning}` : ocrResult.notice,
        );
        setOcrEngine(ocrResult.engine);
      });
    } else if (sharedPayload.text) {
      setMode("paste");
      setInputText(sharedPayload.text);
      setSelectedPresetId(null);
      setSourceTag("share_sheet");
      setStatus("idle");
      setResult(null);
    }
    clearSharedPayload();
  }, [clearSharedPayload, sharedPayload]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const getSubmission = (): {
    payload: AnalyseApiRequest;
    messages: AnalyseMessagePayload[];
    rawText: string;
  } | null => {
    if (mode === "screenshot") {
      if (!consent.permissions.screenshotOcr) return null;
      const cleaned = ocrTurns
        .filter((t) => t.content.trim().length > 0)
        .map((t) => {
          const red = redactClientPii(t.content.trim());
          return {
            sender_role: t.senderRole,
            content: red.redactedText,
            counts: red.counts,
          };
        });
      if (cleaned.length === 0) return null;
      const totalCounts: Record<string, number> = {};
      for (const item of cleaned) {
        for (const [k, v] of Object.entries(item.counts)) {
          totalCounts[k] = (totalCounts[k] ?? 0) + v;
        }
      }
      setRedactionNotice(formatRedactionSummary(totalCounts));
      const sanitizedMessages: AnalyseMessagePayload[] = cleaned.map((c) => ({
        sender_role: c.sender_role,
        content: c.content,
      }));
      const ocrSrc: OcrSource = ocrEngine === "mlkit_on_device" ? "on_device_ocr" : "server_ocr";
      return {
        payload: {
          messages: sanitizedMessages,
          ocr_source: ocrSrc,
          language_hint: "en",
          ephemeral,
        },
        messages: sanitizedMessages,
        rawText: sanitizedMessages.map((m) => m.content).join("\n"),
      };
    }

    if (!consent.permissions.pasteText) return null;
    const trimmed = inputText.trim();
    if (!trimmed) return null;
    const redacted = redactClientPii(trimmed);
    setRedactionNotice(formatRedactionSummary(redacted.counts));
    const parsedTurns: AnalyseMessagePayload[] = parseTranscriptToTurns(redacted.redactedText).map(
      (t) => ({
        sender_role: t.senderRole,
        content: t.content,
      }),
    );
    return {
      payload: {
        transcript: redacted.redactedText,
        ocr_source: sourceTag,
        language_hint: "en",
        ephemeral,
      },
      messages: parsedTurns,
      rawText: redacted.redactedText,
    };
  };

  const sourceAllowed =
    mode === "screenshot" ? consent.permissions.screenshotOcr : consent.permissions.pasteText;

  const canSubmit =
    sourceAllowed &&
    (mode === "screenshot"
      ? ocrTurns.some((t) => t.content.trim().length > 0)
      : inputText.trim().length > 0);

  const handlePasteClipboard = async () => {
    try {
      const clip = await Clipboard.getStringAsync();
      if (clip.trim()) {
        void triggerHaptic("selection", hapticsEnabled);
        setInputText(clip.trim());
        setSelectedPresetId(null);
        setSourceTag("text_paste");
        setStatus("idle");
        setSavedFlag(false);
      }
    } catch {
      // Clipboard may be restricted on some browsers/simulators.
    }
  };

  const handleSelectPreset = (preset: AnalysePreset) => {
    setSelectedPresetId(preset.id);
    setInputText(preset.transcript);
    setSourceTag("text_paste");
    setResult(null);
    setStatus("idle");
    setSavedFlag(false);
  };

  const handleRunOfflinePreview = () => {
    const sub = getSubmission();
    if (!sub) return;
    const offlineResult = buildOfflinePreviewResponse(
      sub.rawText,
      sub.messages,
      sub.payload.ocr_source,
    );
    setLastSubmittedMessages(sub.messages);
    setIsOfflinePreview(true);
    setResult(offlineResult);
    setSavedFlag(false);
    setStatus("result");
    void triggerHaptic(offlineResult.risk_level === "HIGH" ? "warning" : "success", hapticsEnabled);
  };

  const handleAnalyse = async () => {
    const sub = getSubmission();
    if (!sub) return;

    abortRef.current?.abort();
    const online = await refresh();
    if (!online) {
      void triggerHaptic("warning", hapticsEnabled);
      setStatus("offline");
      return;
    }

    const finRisk = analyzeFinancialText(sub.rawText);
    setFinancialAlert(finRisk);
    if (finRisk.shouldPauseInterstitial) {
      setShowPauseModal(true);
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setStatus("loading");
    setSavedFlag(false);
    setIsOfflinePreview(false);
    setLastSubmittedMessages(sub.messages);

    try {
      const apiRes = await analyseConversationApi(apiBaseUrl, sub.payload, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setResult(apiRes);
      setStatus("result");
      void triggerHaptic(apiRes.risk_level === "HIGH" ? "warning" : "success", hapticsEnabled);

      if (apiRes.risk_level === "HIGH") {
        void sendScamAlertNotification({
          caseId: apiRes.analysis_id,
          riskLevel: apiRes.risk_level,
          riskScore: apiRes.risk_score,
          category: apiRes.category,
          topReason:
            finRisk.reasons[0]?.label ??
            apiRes.message_evidence[0]?.trigger_label ??
            apiRes.category,
          signalCount: apiRes.manipulation_tactics.length,
          hasCriticalFinancialTrap: finRisk.shouldPauseInterstitial,
        });
      }
    } catch (err) {
      if (controller.signal.aborted) {
        return;
      }
      void triggerHaptic("warning", hapticsEnabled);
      if (err instanceof AnalyseApiError) {
        const titles: Record<typeof err.kind, string> = {
          offline: "You’re Offline",
          timeout: "Request Timed Out",
          validation: "Check Your Input",
          rate_limited: "Rate Limit Reached",
          abuse_blocked: "Request Not Permitted",
          server: "Server Error",
          network: "Connection Failed",
        };
        setErrorTitle(titles[err.kind]);
        setErrorMessage(err.message);
        setStatus(err.kind === "offline" ? "offline" : "error");
      } else {
        setErrorTitle("Analysis Unavailable");
        setErrorMessage("An unexpected error occurred while contacting SENTINEL.");
        setStatus("error");
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStatus("idle");
  };

  const handleSaveCase = () => {
    if (!result || ephemeral || savedFlag) return;
    addCase(mapApiResponseToCase(result, lastSubmittedMessages));
    setSavedFlag(true);
    void triggerHaptic("success", hapticsEnabled);
  };

  return (
    <ScreenContainer>
      <View style={styles.headingWrap}>
        <View style={styles.eyebrowRow}>
          <Text style={styles.eyebrow}>CONVERSATION SCANNER</Text>
          <EvidenceChip
            label={isOnline ? "Online" : "Offline"}
            tone={isOnline ? "lime" : "orange"}
            icon={isOnline ? "cloud-done-outline" : "cloud-offline-outline"}
          />
        </View>
        <Text
          style={[styles.title, { fontSize: scaleFont(26), lineHeight: scaleFont(32) }]}
          accessibilityRole="header"
        >
          Analyse a <Text style={styles.orangeText}>Conversation</Text>
        </Text>
        <Text style={styles.subtitle}>
          Paste messages or upload a screenshot (on-device OCR first) to get quoted evidence, a
          risk timeline, and cautious safety guidance.
        </Text>
      </View>

      {/* Glossy Liquid-Glass Segmented Mode Selector */}
      <View
        style={[
          styles.segmentWrap,
          Platform.OS === "web"
            ? ({
                backdropFilter: "blur(18px) saturate(185%)",
                WebkitBackdropFilter: "blur(18px) saturate(185%)",
                boxShadow:
                  "inset 0 1px 1px rgba(255, 255, 255, 0.36), 0 10px 24px rgba(0, 0, 0, 0.38)",
              } as Record<string, string>)
            : undefined,
        ]}
        onLayout={handleSegLayout}
        accessibilityRole="tablist"
      >
        {segWidth > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.segmentLiquidPill,
              Platform.OS === "web"
                ? ({
                    backdropFilter: "blur(8px) saturate(200%)",
                    WebkitBackdropFilter: "blur(8px) saturate(200%)",
                    boxShadow:
                      "inset 0 1px 1px rgba(255, 255, 255, 0.8), inset 0 -6px 10px rgba(195, 212, 92, 0.16), 0 6px 14px rgba(0, 0, 0, 0.32)",
                  } as Record<string, string>)
                : undefined,
              {
                width: (segWidth - 8) / 2,
                transform: [{ translateX: segPillX }],
              },
            ]}
          >
            <LinearGradient
              colors={[
                "rgba(255, 255, 255, 0.30)",
                "rgba(255, 255, 255, 0.07)",
                "rgba(255, 140, 66, 0.24)",
              ]}
              locations={[0, 0.48, 1]}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={styles.fillLayer}
            />
            <View style={styles.pillTopSpec} />
          </Animated.View>
        ) : null}

        <Pressable
          onPress={() => {
            void triggerHaptic("selection", hapticsEnabled);
            setMode("paste");
          }}
          accessibilityRole="tab"
          accessibilityState={{ selected: mode === "paste" }}
          accessibilityLabel="Paste or share text mode"
          style={[
            styles.segmentBtn,
            Platform.OS === "web" ? ({ outlineStyle: "none" } as Record<string, string>) : undefined,
          ]}
        >
          <Ionicons
            name="document-text-outline"
            size={16}
            color={mode === "paste" ? colors.orange : colors.muted}
          />
          <Text
            style={[
              styles.segmentLabel,
              mode === "paste" ? styles.segmentLabelActive : undefined,
            ]}
          >
            Paste / Share
          </Text>
        </Pressable>

        <Pressable
          onPress={() => {
            void triggerHaptic("selection", hapticsEnabled);
            setMode("screenshot");
          }}
          accessibilityRole="tab"
          accessibilityState={{ selected: mode === "screenshot" }}
          accessibilityLabel="Screenshot on-device OCR mode"
          style={[
            styles.segmentBtn,
            Platform.OS === "web" ? ({ outlineStyle: "none" } as Record<string, string>) : undefined,
          ]}
        >
          <Ionicons
            name="image-outline"
            size={16}
            color={mode === "screenshot" ? colors.orange : colors.muted}
          />
          <Text
            style={[
              styles.segmentLabel,
              mode === "screenshot" ? styles.segmentLabelActive : undefined,
            ]}
          >
            Screenshot OCR
          </Text>
        </Pressable>
      </View>

      {/* Input Card */}
      {!sourceAllowed ? (
        <GlassCard variant="elevated" accentGlow="orange" padding="lg">
          <View style={styles.permissionGate}>
            <Ionicons name="lock-closed-outline" size={28} color={colors.orange} />
            <Text style={styles.gateTitle}>
              {mode === "screenshot" ? "Screenshot OCR Disabled" : "Paste & Share Disabled"}
            </Text>
            <Text style={styles.gateBody}>
              You turned off this input source in your DPDP Act 2023 consent settings. Enable it
              any time to scan from this source.
            </Text>
            <PrimaryButton
              title="Manage Permissions"
              icon="shield-checkmark-outline"
              onPress={() => router.push({ pathname: "/consent", params: { mode: "manage" } })}
            />
          </View>
        </GlassCard>
      ) : (
      <GlassCard padding="md">
        {mode === "paste" ? (
          <View style={styles.inputSection}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>
                {sourceTag === "share_sheet" ? "Received from Share Sheet" : "Conversation text"}
              </Text>
              <Pressable
                onPress={() => void handlePasteClipboard()}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Paste text from clipboard"
                style={styles.pastePill}
              >
                <Ionicons name="clipboard-outline" size={13} color={colors.orange} />
                <Text style={styles.pastePillText}>Paste</Text>
              </Pressable>
            </View>

            <TextInput
              value={inputText}
              onChangeText={(text) => {
                setInputText(text);
                setSelectedPresetId(null);
                setSourceTag("text_paste");
                setSavedFlag(false);
              }}
              multiline
              textAlignVertical="top"
              placeholder="Paste suspicious WhatsApp, Telegram, Instagram, or SMS messages..."
              placeholderTextColor={colors.subtle}
              style={styles.textArea}
              accessibilityLabel="Conversation transcript input"
            />

            <View style={styles.presetWrap}>
              <Text style={styles.presetHint}>Sample scenarios:</Text>
              <View style={styles.chipRow}>
                {ANALYSE_PRESETS.map((preset) => (
                  <EvidenceChip
                    key={preset.id}
                    label={preset.label}
                    selected={selectedPresetId === preset.id}
                    onPress={() => handleSelectPreset(preset)}
                  />
                ))}
              </View>
            </View>
          </View>
        ) : (
          <OcrReviewSection
            screenshot={screenshot}
            turns={ocrTurns}
            ocrNotice={ocrNotice}
            ocrEngine={ocrEngine}
            onScreenshotChange={(asset, nextTurns, notice, engine) => {
              setScreenshot(asset);
              setOcrTurns(nextTurns);
              setOcrNotice(notice);
              setOcrEngine(engine);
              setStatus("idle");
              setSavedFlag(false);
            }}
            onTurnsChange={(nextTurns) => {
              setOcrTurns(nextTurns);
              setSavedFlag(false);
            }}
          />
        )}

        <View style={styles.ephemeralRow}>
          <View style={styles.ephemeralCopy}>
            <Text style={styles.ephemeralTitle}>Ephemeral Zero-Retention</Text>
            <Text style={styles.ephemeralHint}>
              {ephemeral
                ? "Backend processes in memory and does not save."
                : "Allows saving the report to your Cases tab."}
            </Text>
          </View>
          <Switch
            value={ephemeral}
            onValueChange={(value) => {
              void triggerHaptic("selection", hapticsEnabled);
              setEphemeral(value);
            }}
            trackColor={{ false: "rgba(255,255,255,0.16)", true: colors.orange }}
            thumbColor={colors.text}
            accessibilityLabel="Toggle ephemeral zero-retention scan"
          />
        </View>

        <PrimaryButton
          title={isOnline ? "Analyse with SENTINEL" : "Check Offline Status"}
          icon="shield-checkmark"
          size="lg"
          fullWidth
          loading={status === "loading"}
          disabled={!canSubmit || status === "loading"}
          onPress={() => void handleAnalyse()}
          accessibilityHint="Sends redacted text to the SENTINEL backend for evidence-based analysis"
        />
        {redactionNotice ? (
          <View style={styles.redactionPill}>
            <Ionicons name="eye-off-outline" size={14} color={colors.lime} />
            <Text style={styles.redactionPillText}>{redactionNotice}</Text>
          </View>
        ) : null}
      </GlassCard>
      )}

      {/* States: Loading / Offline / Error / Structured Result */}
      {status === "loading" ? (
        <AnalyseStatusCard mode="loading" onCancel={handleCancel} />
      ) : null}

      {status === "offline" ? (
        <AnalyseStatusCard
          mode="offline"
          checkingNetwork={isChecking}
          onRetry={() => void handleAnalyse()}
          onOfflineFallback={canSubmit ? handleRunOfflinePreview : undefined}
        />
      ) : null}

      {status === "error" ? (
        <AnalyseStatusCard
          mode="error"
          title={errorTitle}
          message={errorMessage}
          onRetry={() => void handleAnalyse()}
          onOfflineFallback={canSubmit ? handleRunOfflinePreview : undefined}
        />
      ) : null}

      {status === "result" && result ? (
        <AnalysisResultView
          result={result}
          ephemeral={ephemeral}
          isOfflinePreview={isOfflinePreview}
          saved={savedFlag}
          onSave={handleSaveCase}
        />
      ) : null}

      <PauseBeforePayingModal
        visible={showPauseModal}
        assessment={financialAlert}
        targetId={result?.analysis_id ?? "analyse-financial-interstitial"}
        onIgnore={() => setShowPauseModal(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headingWrap: {
    gap: spacing.xs,
  },
  eyebrowRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  eyebrow: {
    color: colors.lime,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.1,
  },
  title: {
    color: colors.text,
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  orangeText: {
    color: colors.orange,
  },
  subtitle: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
  },
  segmentWrap: {
    flexDirection: "row",
    position: "relative",
    backgroundColor: "rgba(22, 16, 13, 0.56)",
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.22)",
    padding: 4,
    overflow: "hidden",
  },
  segmentLiquidPill: {
    position: "absolute",
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: radii.pill,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.36)",
  },
  fillLayer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  pillTopSpec: {
    position: "absolute",
    top: 0,
    left: 16,
    right: 16,
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.78)",
  },
  segmentBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: radii.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: spacing.sm,
    zIndex: 1,
  },
  segmentLabel: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: "600",
  },
  segmentLabelActive: {
    color: colors.orange,
    fontWeight: "700",
  },
  inputSection: {
    gap: spacing.sm,
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  label: {
    color: colors.mint,
    fontSize: 12,
    fontWeight: "600",
  },
  pastePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.orangeSoft,
    borderWidth: 1,
    borderColor: colors.orangeBorder,
  },
  pastePillText: {
    color: colors.orange,
    fontSize: 11,
    fontWeight: "700",
  },
  textArea: {
    minHeight: 132,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.2)",
    backgroundColor: "rgba(12, 9, 7, 0.54)",
    color: colors.text,
    padding: spacing.md,
    fontSize: 14,
    lineHeight: 20,
  },
  presetWrap: {
    gap: spacing.xs + 2,
    marginTop: spacing.xs,
  },
  presetHint: {
    color: colors.subtle,
    fontSize: 11,
    fontWeight: "600",
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs + 2,
  },
  ephemeralRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    marginVertical: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  ephemeralCopy: {
    flex: 1,
    gap: 2,
  },
  ephemeralTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "700",
  },
  ephemeralHint: {
    color: colors.muted,
    fontSize: 11,
  },
  permissionGate: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  gateTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
  },
  gateBody: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    marginBottom: spacing.xs,
  },
  redactionPill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: spacing.sm,
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.limeSoft,
    borderWidth: 1,
    borderColor: colors.limeBorder,
  },
  redactionPillText: {
    color: colors.lime,
    fontSize: 11,
    fontWeight: "600",
  },
});
