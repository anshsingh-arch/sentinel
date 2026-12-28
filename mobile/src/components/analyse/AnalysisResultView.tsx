import { Ionicons } from "@expo/vector-icons";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { FalseAlarmFeedbackBar } from "@/components/security/FalseAlarmFeedbackBar";
import { EvidenceChip } from "@/components/ui/EvidenceChip";
import { GlassCard } from "@/components/ui/GlassCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { useApp } from "@/context/AppContext";
import {
  formatConfidenceLabel,
  RISK_DISCLAIMER_TEXT,
  type AnalyseApiResponse,
} from "@/services/analyseApi";
import { colors, radii, riskTokens, spacing } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

export interface AnalysisResultViewProps {
  result: AnalyseApiResponse;
  ephemeral: boolean;
  isOfflinePreview?: boolean;
  saved: boolean;
  onSave: () => void;
}

const SOURCE_LABELS = {
  text_paste: "Pasted Text",
  on_device_ocr: "On-Device OCR",
  server_ocr: "Server OCR",
  share_sheet: "Share Sheet",
} as const;

/**
 * Renders the full structured /analyse result:
 * Risk level, category, manipulation tactics, message-by-message evidence,
 * chronological progression timeline, uncertainty notice, and recommended actions.
 */
export function AnalysisResultView({
  result,
  ephemeral,
  isOfflinePreview = false,
  saved,
  onSave,
}: AnalysisResultViewProps) {
  const { hapticsEnabled } = useApp();

  const openEmergency = (href: string) => {
    void triggerHaptic("warning", hapticsEnabled);
    void Linking.openURL(href).catch(() => {
      // Safe fallback on web/simulator.
    });
  };

  return (
    <GlassCard
      variant="elevated"
      accentGlow={
        result.risk_level === "HIGH"
          ? "danger"
          : result.risk_level === "MEDIUM"
            ? "orange"
            : "lime"
      }
      padding="lg"
    >
      {/* Top Status & Badges */}
      <View style={styles.topRow}>
        <RiskBadge level={result.risk_level} score={result.risk_score} size="lg" />
        <View style={styles.metaPills}>
          <EvidenceChip
            label={result.confidence_label ?? formatConfidenceLabel(result.confidence_band)}
            tone={result.confidence_band === "HIGH" ? "lime" : "neutral"}
          />
          <EvidenceChip label={SOURCE_LABELS[result.ocr_source]} tone="neutral" />
        </View>
      </View>

      {isOfflinePreview ? (
        <View style={styles.bannerWarn}>
          <Ionicons name="cloud-offline-outline" size={15} color={colors.orange} />
          <Text style={styles.bannerWarnText}>
            Offline Quick Preview — run online for full backend LLM & RAG analysis.
          </Text>
        </View>
      ) : result.degraded_mode ? (
        <View style={styles.bannerWarn}>
          <Ionicons name="alert-circle-outline" size={15} color={colors.orange} />
          <Text style={styles.bannerWarnText}>
            Degraded mode: upstream AI timed out; result relies on deterministic rules.
          </Text>
        </View>
      ) : null}

      <Text style={styles.categoryHeading} accessibilityRole="header">
        {result.category}
      </Text>
      <Text style={styles.summary}>{result.summary}</Text>

      {/* Explicit Risk Indicator Disclaimer */}
      <View style={styles.uncertaintyBox} accessible accessibilityRole="text">
        <Ionicons name="information-circle-outline" size={17} color={colors.mint} />
        <View style={styles.disclaimerCopy}>
          <Text style={styles.disclaimerHeading}>Risk indicator, not proof</Text>
          <Text style={styles.uncertaintyText}>
            {result.disclaimer ?? RISK_DISCLAIMER_TEXT}
          </Text>
        </View>
      </View>

      {/* Manipulation Tactics */}
      {result.manipulation_tactics.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle} accessibilityRole="header">
            Manipulation Tactics
          </Text>
          <View style={styles.chipRow}>
            {result.manipulation_tactics.map((tactic) => (
              <EvidenceChip
                key={tactic}
                label={tactic}
                tone={
                  result.risk_level === "HIGH"
                    ? "danger"
                    : result.risk_level === "MEDIUM"
                      ? "orange"
                      : "lime"
                }
              />
            ))}
          </View>
        </View>
      ) : null}

      {/* Message-by-Message Evidence */}
      {result.message_evidence.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle} accessibilityRole="header">
            Message-by-Message Evidence
          </Text>
          <View style={styles.stack}>
            {result.message_evidence.map((ev, idx) => (
              <View key={`${ev.sequence_no}-${idx}`} style={styles.evidenceCard}>
                <View style={styles.evidenceHeader}>
                  <Text style={styles.turnTag}>
                    TURN {ev.sequence_no} · {ev.sender_role === "user" ? "YOU" : "SENDER"}
                  </Text>
                  <EvidenceChip label={ev.tactic} tone="orange" />
                </View>
                <Text style={styles.triggerText}>{ev.trigger_label}</Text>
                <Text style={styles.evidenceExplain}>{ev.explanation}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {/* Risk Progression Timeline */}
      {result.timeline.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle} accessibilityRole="header">
            Conversation Timeline
          </Text>
          <View style={styles.timelineWrap}>
            {result.timeline.map((pt, idx) => {
              const tone = riskTokens[pt.risk_level];
              const isLast = idx === result.timeline.length - 1;
              return (
                <View key={`tl-${pt.sequence_no}`} style={styles.timelineRow}>
                  <View style={styles.railCol}>
                    <View
                      style={[
                        styles.nodeDot,
                        { backgroundColor: tone.color, borderColor: tone.border },
                      ]}
                    />
                    {!isLast ? <View style={styles.railLine} /> : null}
                  </View>
                  <View style={styles.timelineBody}>
                    <View style={styles.timelineHead}>
                      <Text style={styles.timelineStage}>
                        Turn {pt.sequence_no} · {pt.stage}
                      </Text>
                      <Text style={[styles.timelineScore, { color: tone.color }]}>
                        {pt.risk_score}
                        {pt.risk_delta > 0 ? ` (+${pt.risk_delta})` : ""}
                      </Text>
                    </View>
                    <Text style={styles.timelineReason}>{pt.reason_for_change}</Text>
                    {pt.detected_tactics.length > 0 ? (
                      <View style={styles.chipRow}>
                        {pt.detected_tactics.map((t) => (
                          <EvidenceChip key={`${pt.sequence_no}-${t}`} label={t} />
                        ))}
                      </View>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* Recommended Actions */}
      {result.recommended_actions.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle} accessibilityRole="header">
            Recommended Actions
          </Text>
          <View style={styles.stack}>
            {result.recommended_actions.map((action, idx) => (
              <View key={idx} style={styles.actionItem}>
                <Ionicons name="checkmark-circle-outline" size={16} color={colors.lime} />
                <Text style={styles.actionText}>{action}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {/* India Emergency Quick Actions on HIGH risk */}
      {result.risk_level === "HIGH" ? (
        <View style={styles.emergencyRow}>
          <Pressable
            onPress={() => openEmergency("tel:1930")}
            style={styles.emergencyBtn}
            accessibilityRole="button"
            accessibilityLabel="Call 1930 cybercrime helpline"
          >
            <Ionicons name="call" size={15} color={colors.danger} />
            <Text style={styles.emergencyText}>Call 1930</Text>
          </Pressable>
          <Pressable
            onPress={() => openEmergency("https://cybercrime.gov.in")}
            style={styles.emergencyBtnAlt}
            accessibilityRole="link"
            accessibilityLabel="Open cybercrime.gov.in portal"
          >
            <Ionicons name="globe-outline" size={15} color={colors.orange} />
            <Text style={styles.emergencyAltText}>cybercrime.gov.in</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Save / Ephemeral Footer */}
      {ephemeral ? (
        <View style={styles.ephemeralFooter}>
          <Ionicons name="eye-off-outline" size={15} color={colors.orange} />
          <Text style={styles.ephemeralText}>
            Ephemeral Mode — transcript and result were not saved.
          </Text>
        </View>
      ) : (
        <PrimaryButton
          title={saved ? "Saved to Cases" : "Save Report to Cases"}
          variant={saved ? "secondary" : "primary"}
          icon={saved ? "checkmark" : "bookmark-outline"}
          fullWidth
          disabled={saved}
          onPress={onSave}
          style={styles.saveBtn}
        />
      )}

      <View style={styles.feedbackWrap}>
        <FalseAlarmFeedbackBar
          targetId={result.analysis_id}
          targetType="analysis"
          category={result.category}
          score={result.risk_score}
        />
      </View>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  metaPills: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs + 2,
  },
  bannerWarn: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.sm + 2,
    borderRadius: radii.md,
    backgroundColor: colors.orangeSoft,
    borderWidth: 1,
    borderColor: colors.orangeBorder,
    marginBottom: spacing.md,
  },
  bannerWarnText: {
    flex: 1,
    color: colors.orange,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
  },
  categoryHeading: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "700",
    marginBottom: spacing.xs,
  },
  summary: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
  },
  uncertaintyBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderWidth: 1,
    borderColor: colors.border,
  },
  disclaimerCopy: {
    flex: 1,
    gap: 2,
  },
  disclaimerHeading: {
    color: colors.lime,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  uncertaintyText: {
    color: colors.mint,
    fontSize: 12,
    lineHeight: 17,
  },
  section: {
    marginTop: spacing.lg,
    gap: spacing.sm,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs + 2,
  },
  stack: {
    gap: spacing.sm,
  },
  evidenceCard: {
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: "rgba(12, 9, 7, 0.6)",
    borderWidth: 1,
    borderColor: colors.orangeBorder,
    gap: 5,
  },
  evidenceHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  turnTag: {
    color: colors.subtle,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.7,
  },
  triggerText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 18,
  },
  evidenceExplain: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
  },
  timelineWrap: {
    gap: 2,
  },
  timelineRow: {
    flexDirection: "row",
    gap: spacing.md,
  },
  railCol: {
    width: 14,
    alignItems: "center",
  },
  nodeDot: {
    width: 12,
    height: 12,
    borderRadius: 99,
    borderWidth: 2,
    marginTop: 4,
  },
  railLine: {
    flex: 1,
    width: 2,
    backgroundColor: colors.border,
    marginVertical: 2,
  },
  timelineBody: {
    flex: 1,
    paddingBottom: spacing.md,
    gap: 4,
  },
  timelineHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  timelineStage: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
    fontWeight: "700",
  },
  timelineScore: {
    fontSize: 12,
    fontWeight: "700",
  },
  timelineReason: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
  },
  actionItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  actionText: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
  },
  emergencyRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  emergencyBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 44,
    borderRadius: radii.pill,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  emergencyText: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: "700",
  },
  emergencyBtnAlt: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 44,
    borderRadius: radii.pill,
    backgroundColor: colors.orangeSoft,
    borderWidth: 1,
    borderColor: colors.orangeBorder,
  },
  emergencyAltText: {
    color: colors.orange,
    fontSize: 13,
    fontWeight: "700",
  },
  ephemeralFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs + 2,
    marginTop: spacing.lg,
    padding: spacing.sm + 2,
    borderRadius: radii.md,
    backgroundColor: colors.orangeSoft,
    borderWidth: 1,
    borderColor: colors.orangeBorder,
  },
  ephemeralText: {
    color: colors.orange,
    fontSize: 12,
    fontWeight: "600",
  },
  saveBtn: {
    marginTop: spacing.lg,
  },
  feedbackWrap: {
    marginTop: spacing.md,
  },
});
