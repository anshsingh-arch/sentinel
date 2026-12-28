import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Linking, Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AmbientBackground } from "@/components/layout/AmbientBackground";
import { FalseAlarmFeedbackBar } from "@/components/security/FalseAlarmFeedbackBar";
import { EvidenceChip } from "@/components/ui/EvidenceChip";
import { GlassCard } from "@/components/ui/GlassCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { useApp } from "@/context/AppContext";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import type { FinancialRiskAssessment } from "@/services/financialRisk";
import { useResponsive } from "@/theme/responsive";
import { colors, radii, spacing } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

export interface PauseBeforePayingModalProps {
  visible: boolean;
  assessment: FinancialRiskAssessment | null;
  targetId: string;
  onIgnore: () => void;
  onReported?: () => void;
}

/**
 * Full-screen "Pause before paying" financial safety interstitial.
 * Surfaces exact risk reasons and 3 calm paths: Verify through another route / Report / Ignore.
 */
export function PauseBeforePayingModal({
  visible,
  assessment,
  targetId,
  onIgnore,
  onReported,
}: PauseBeforePayingModalProps) {
  const { reducedMotion } = useReducedMotion();
  const { hapticsEnabled } = useApp();
  const { horizontalPadding, contentMaxWidth, scaleFont } = useResponsive();
  const [showVerifySteps, setShowVerifySteps] = useState(false);
  const [showReportPanel, setShowReportPanel] = useState(false);

  if (!assessment) {
    return null;
  }

  const openExternal = (url: string) => {
    void triggerHaptic("warning", hapticsEnabled);
    void Linking.openURL(url).catch(() => {});
  };

  return (
    <Modal
      visible={visible}
      animationType={reducedMotion ? "none" : "fade"}
      presentationStyle="fullScreen"
      onRequestClose={onIgnore}
    >
      <AmbientBackground>
        <SafeAreaView style={styles.safe}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.scroll,
              { paddingHorizontal: horizontalPadding },
            ]}
          >
            <View style={[styles.container, { maxWidth: contentMaxWidth }]}>
              <View style={styles.iconWrap}>
                <Ionicons name="hand-left" size={34} color={colors.orange} />
              </View>

              <View style={styles.badgeRow}>
                <RiskBadge level={assessment.riskLevel} score={assessment.score} size="lg" />
                <EvidenceChip
                  label={assessment.confidenceLabel}
                  tone={assessment.confidenceLabel === "High Confidence" ? "lime" : "neutral"}
                />
              </View>

              <Text
                style={[styles.title, { fontSize: scaleFont(28), lineHeight: scaleFont(34) }]}
                accessibilityRole="header"
              >
                Pause before paying
              </Text>
              <Text style={styles.subtitle}>
                Take 30 seconds to double-check. Legitimate banks, friends, and refunds allow time
                to verify safely.
              </Text>

              {(assessment.extractedAmount || assessment.extractedUpiId || assessment.extractedLink) ? (
                <GlassCard padding="sm" accentGlow="orange">
                  <View style={styles.summaryPills}>
                    {assessment.extractedAmount ? (
                      <EvidenceChip label={assessment.extractedAmount} tone="danger" icon="cash-outline" />
                    ) : null}
                    {assessment.extractedUpiId ? (
                      <EvidenceChip label={assessment.extractedUpiId} tone="orange" icon="at-outline" />
                    ) : null}
                    {assessment.extractedLink ? (
                      <EvidenceChip label="Payment link detected" tone="orange" icon="link-outline" />
                    ) : null}
                  </View>
                </GlassCard>
              ) : null}

              {/* Why SENTINEL Paused This */}
              <GlassCard variant="elevated" accentGlow="danger" padding="md">
                <Text style={styles.cardHead} accessibilityRole="header">
                  Why SENTINEL flagged this payment
                </Text>
                <View style={styles.reasonsList}>
                  {assessment.reasons.map((reason) => (
                    <View key={reason.id} style={styles.reasonRow}>
                      <Ionicons
                        name={reason.severity === "high" ? "warning" : "alert-circle"}
                        size={17}
                        color={reason.severity === "high" ? colors.danger : colors.orange}
                      />
                      <View style={styles.reasonCopy}>
                        <Text style={styles.reasonLabel}>{reason.label}</Text>
                        <Text style={styles.reasonDetail}>{reason.detail}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              </GlassCard>

              {/* Inline Verify Panel */}
              {showVerifySteps ? (
                <GlassCard accentGlow="lime" padding="md">
                  <Text style={styles.cardHead}>Verify through another route</Text>
                  <View style={styles.reasonsList}>
                    {assessment.verificationSteps.map((step, idx) => (
                      <View key={idx} style={styles.reasonRow}>
                        <Ionicons name="checkmark-circle-outline" size={16} color={colors.lime} />
                        <Text style={styles.verifyText}>{step}</Text>
                      </View>
                    ))}
                  </View>
                </GlassCard>
              ) : null}

              {/* Inline Report Panel */}
              {showReportPanel ? (
                <GlassCard accentGlow="danger" padding="md">
                  <Text style={styles.cardHead}>Report suspected fraud (India)</Text>
                  <View style={styles.reportActions}>
                    <PrimaryButton
                      title="Call 1930 Helpline"
                      icon="call"
                      variant="danger"
                      fullWidth
                      onPress={() => openExternal("tel:1930")}
                    />
                    <PrimaryButton
                      title="Open cybercrime.gov.in"
                      icon="globe-outline"
                      variant="secondary"
                      fullWidth
                      onPress={() => openExternal("https://cybercrime.gov.in")}
                    />
                  </View>
                </GlassCard>
              ) : null}

              {/* 3 Required Interstitial Options */}
              <View style={styles.buttons}>
                <PrimaryButton
                  title="Verify through another route"
                  icon="shield-checkmark"
                  size="lg"
                  fullWidth
                  onPress={() => {
                    void triggerHaptic("selection", hapticsEnabled);
                    setShowVerifySteps(true);
                    setShowReportPanel(false);
                  }}
                />
                <PrimaryButton
                  title="Report"
                  icon="flag-outline"
                  variant="danger"
                  size="lg"
                  fullWidth
                  onPress={() => {
                    void triggerHaptic("warning", hapticsEnabled);
                    setShowReportPanel(true);
                    setShowVerifySteps(false);
                    onReported?.();
                  }}
                />
                <PrimaryButton
                  title="Ignore"
                  variant="ghost"
                  size="md"
                  fullWidth
                  onPress={() => {
                    void triggerHaptic("light", hapticsEnabled);
                    setShowVerifySteps(false);
                    setShowReportPanel(false);
                    onIgnore();
                  }}
                />
              </View>

              <Text style={styles.uncertainty}>{assessment.disclaimer}</Text>

              <View style={styles.feedbackWrap}>
                <FalseAlarmFeedbackBar
                  targetId={targetId}
                  targetType="payment_check"
                  category="Financial Fraud"
                  score={assessment.score}
                />
              </View>
            </View>
          </ScrollView>
        </SafeAreaView>
      </AmbientBackground>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    alignItems: "center",
    paddingVertical: spacing.xxl,
  },
  container: {
    width: "100%",
    gap: spacing.md,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  iconWrap: {
    width: 68,
    height: 68,
    borderRadius: radii.pill,
    backgroundColor: colors.orangeSoft,
    borderWidth: 1,
    borderColor: colors.orangeBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    color: colors.text,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  subtitle: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  summaryPills: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs + 2,
  },
  cardHead: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
    marginBottom: spacing.sm,
  },
  reasonsList: {
    gap: spacing.sm,
  },
  reasonRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  reasonCopy: {
    flex: 1,
    gap: 2,
  },
  reasonLabel: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "700",
  },
  reasonDetail: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
  },
  verifyText: {
    flex: 1,
    color: colors.text,
    fontSize: 12,
    lineHeight: 18,
  },
  reportActions: {
    gap: spacing.sm,
  },
  buttons: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  uncertainty: {
    color: colors.subtle,
    fontSize: 11,
    lineHeight: 16,
    textAlign: "center",
  },
  feedbackWrap: {
    marginTop: spacing.xs,
    alignItems: "center",
  },
});
