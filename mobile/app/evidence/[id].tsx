import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AmbientBackground } from "@/components/layout/AmbientBackground";
import { ScamConfirmationCard } from "@/components/reporting/ScamConfirmationCard";
import { FalseAlarmFeedbackBar } from "@/components/security/FalseAlarmFeedbackBar";
import { PauseBeforePayingModal } from "@/components/security/PauseBeforePayingModal";
import { EvidenceChip } from "@/components/ui/EvidenceChip";
import { GlassCard } from "@/components/ui/GlassCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { useApp } from "@/context/AppContext";
import { analyzeFinancialText } from "@/services/financialRisk";
import { useResponsive } from "@/theme/responsive";
import { colors, radii, spacing } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

export default function EvidenceDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const insets = useSafeAreaInsets();
  const { horizontalPadding, contentMaxWidth, scaleFont } = useResponsive();
  const { cases, alerts, hapticsEnabled } = useApp();
  const [showPauseModal, setShowPauseModal] = useState(false);

  const item = useMemo(
    () => cases.find((c) => c.id === id) ?? null,
    [cases, id],
  );

  const linkedAlert = useMemo(
    () => alerts.find((a) => a.caseId === id) ?? null,
    [alerts, id],
  );

  const financialAssessment = useMemo(() => {
    if (!item) return null;
    const text = item.messages.map((m) => m.text).join("\n");
    return analyzeFinancialText(text);
  }, [item]);

  const openExternal = (href: string) => {
    void triggerHaptic("warning", hapticsEnabled);
    void Linking.openURL(href).catch(() => {});
  };

  return (
    <AmbientBackground>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scroll,
          {
            paddingTop: Math.max(insets.top, 12) + spacing.md,
            paddingBottom: Math.max(insets.bottom, 16) + spacing.xxl,
            paddingHorizontal: horizontalPadding,
          },
        ]}
      >
        <View style={[styles.container, { maxWidth: contentMaxWidth }]}>
          <View style={styles.topBar}>
            <Pressable
              onPress={() => router.back()}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              style={styles.backRow}
            >
              <Ionicons name="arrow-back" size={20} color={colors.text} />
              <Text style={styles.backLabel}>Back</Text>
            </Pressable>
            <EvidenceChip label="Evidence" tone="orange" icon="document-text-outline" />
          </View>

          {!item ? (
            <GlassCard padding="lg">
              <View style={styles.emptyBox}>
                <Ionicons name="alert-circle-outline" size={34} color={colors.muted} />
                <Text style={styles.emptyTitle}>Evidence record not found</Text>
                <Text style={styles.emptyBody}>
                  This scan may have been deleted or run in Ephemeral Zero-Retention mode.
                </Text>
                <PrimaryButton
                  title="Open Saved Cases"
                  variant="secondary"
                  onPress={() => router.replace("/(tabs)/cases")}
                />
              </View>
            </GlassCard>
          ) : (
            <>
              <GlassCard
                variant="elevated"
                accentGlow={
                  item.riskLevel === "HIGH"
                    ? "danger"
                    : item.riskLevel === "MEDIUM"
                      ? "orange"
                      : "lime"
                }
                padding="lg"
              >
                <View style={styles.badgeRow}>
                  <RiskBadge level={item.riskLevel} score={item.riskScore} size="lg" />
                  <EvidenceChip
                    label={
                      item.evidence.length >= 2
                        ? "High Confidence"
                        : item.evidence.length === 1
                          ? "Medium Confidence"
                          : "Low Confidence"
                    }
                    tone={item.evidence.length >= 2 ? "lime" : "neutral"}
                  />
                  <Text style={styles.metaText}>{item.createdAt}</Text>
                </View>

                <Text
                  style={[styles.title, { fontSize: scaleFont(22), lineHeight: scaleFont(28) }]}
                  accessibilityRole="header"
                >
                  {item.title}
                </Text>
                <Text style={styles.subMeta}>
                  {item.category} · {item.sourceChannel} · {item.stage}
                </Text>
                <Text style={styles.summary}>{item.summary}</Text>

                <View style={styles.chipRow}>
                  {item.tactics.map((t) => (
                    <EvidenceChip key={t} label={t} />
                  ))}
                </View>

                <Text style={styles.uncertainty}>
                  Risk indicator, not proof. This alert highlights observable behavioural patterns
                  — it cannot confirm intent or prove that anyone is a criminal.
                </Text>
              </GlassCard>

              <ScamConfirmationCard caseItem={item} />

              {financialAssessment?.shouldPauseInterstitial ? (
                <GlassCard accentGlow="orange" padding="md">
                  <View style={styles.finBanner}>
                    <Ionicons name="hand-left-outline" size={22} color={colors.orange} />
                    <View style={styles.finCopy}>
                      <Text style={styles.finTitle}>Financial Risk Detected</Text>
                      <Text style={styles.finDesc}>
                        {financialAssessment.reasons[0]?.label ??
                          "Urgent payment or UPI trap cues found."}
                      </Text>
                    </View>
                    <PrimaryButton
                      title="Pause"
                      variant="secondary"
                      onPress={() => setShowPauseModal(true)}
                    />
                  </View>
                </GlassCard>
              ) : null}

              {/* Quoted Evidence */}
              {item.evidence.length > 0 ? (
                <GlassCard padding="md">
                  <Text style={styles.sectionTitle} accessibilityRole="header">
                    Why SENTINEL Flagged This
                  </Text>
                  <View style={styles.stack}>
                    {item.evidence.map((ev) => (
                      <View key={ev.id} style={styles.evCard}>
                        <Text style={styles.evQuote}>“{ev.quote}”</Text>
                        <Text style={styles.evExplain}>
                          <Text style={styles.evTactic}>{ev.tactic}: </Text>
                          {ev.explanation}
                        </Text>
                      </View>
                    ))}
                  </View>
                </GlassCard>
              ) : null}

              {/* Transcript Timeline */}
              {item.messages.length > 0 ? (
                <GlassCard padding="md">
                  <Text style={styles.sectionTitle} accessibilityRole="header">
                    Conversation Turns
                  </Text>
                  <View style={styles.stack}>
                    {item.messages.map((msg) => (
                      <View
                        key={msg.id}
                        style={[
                          styles.bubble,
                          msg.sender === "user" ? styles.bubbleUser : undefined,
                          msg.flagged ? styles.bubbleFlagged : undefined,
                        ]}
                      >
                        <Text style={styles.bubbleText}>{msg.text}</Text>
                        <Text
                          style={[
                            styles.bubbleMeta,
                            msg.flagged ? { color: colors.orange } : undefined,
                          ]}
                        >
                          {msg.sender === "user" ? "You" : "Sender"} · {msg.time}
                          {msg.tactic ? ` · ${msg.tactic}` : ""}
                        </Text>
                      </View>
                    ))}
                  </View>
                </GlassCard>
              ) : null}

              {/* Safety Actions */}
              <GlassCard padding="md">
                <Text style={styles.sectionTitle} accessibilityRole="header">
                  Recommended Safety Steps
                </Text>
                <View style={styles.stack}>
                  {item.safetyActions.map((step, i) => (
                    <View key={i} style={styles.stepRow}>
                      <Ionicons name="checkmark-circle-outline" size={16} color={colors.lime} />
                      <Text style={styles.stepText}>{step}</Text>
                    </View>
                  ))}
                </View>

                {item.riskLevel === "HIGH" ? (
                  <View style={styles.emergencyRow}>
                    <PrimaryButton
                      title="Call 1930"
                      icon="call"
                      variant="danger"
                      size="sm"
                      onPress={() => openExternal("tel:1930")}
                      style={styles.flexBtn}
                    />
                    <PrimaryButton
                      title="cybercrime.gov.in"
                      icon="globe-outline"
                      variant="secondary"
                      size="sm"
                      onPress={() => openExternal("https://cybercrime.gov.in")}
                      style={styles.flexBtn}
                    />
                  </View>
                ) : null}
              </GlassCard>

              <FalseAlarmFeedbackBar
                targetId={item.id}
                targetType="case"
                category={item.category}
                score={item.riskScore}
                dismissAlertId={linkedAlert?.id}
              />
            </>
          )}
        </View>
      </ScrollView>

      <PauseBeforePayingModal
        visible={showPauseModal}
        assessment={financialAssessment}
        targetId={item?.id ?? "evidence"}
        onIgnore={() => setShowPauseModal(false)}
      />
    </AmbientBackground>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 1,
    alignItems: "center",
  },
  container: {
    width: "100%",
    gap: spacing.md,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  backLabel: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  metaText: {
    color: colors.subtle,
    fontSize: 11,
    fontWeight: "600",
  },
  title: {
    color: colors.text,
    fontWeight: "700",
    marginBottom: spacing.xs,
  },
  subMeta: {
    color: colors.mint,
    fontSize: 12,
    marginBottom: spacing.sm,
  },
  summary: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: spacing.md,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs + 2,
    marginBottom: spacing.md,
  },
  uncertainty: {
    color: colors.subtle,
    fontSize: 11,
    lineHeight: 16,
  },
  finBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  finCopy: {
    flex: 1,
    gap: 2,
  },
  finTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
  },
  finDesc: {
    color: colors.muted,
    fontSize: 12,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
    marginBottom: spacing.sm,
  },
  stack: {
    gap: spacing.sm,
  },
  evCard: {
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.orangeBorder,
    backgroundColor: "rgba(12, 9, 7, 0.6)",
    gap: 4,
  },
  evQuote: {
    color: colors.text,
    fontSize: 13,
    fontStyle: "italic",
  },
  evExplain: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
  },
  evTactic: {
    color: colors.orange,
    fontWeight: "700",
  },
  bubble: {
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: "rgba(12, 9, 7, 0.6)",
    borderWidth: 1,
    borderColor: colors.border,
    maxWidth: "92%",
    gap: 3,
  },
  bubbleUser: {
    alignSelf: "flex-end",
  },
  bubbleFlagged: {
    borderColor: colors.orangeBorder,
    backgroundColor: "rgba(255, 140, 66, 0.1)",
  },
  bubbleText: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
  },
  bubbleMeta: {
    color: colors.subtle,
    fontSize: 10,
    fontWeight: "600",
  },
  stepRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  stepText: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
  },
  emergencyRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  flexBtn: {
    flex: 1,
    minWidth: 132,
  },
  emptyBox: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
  },
  emptyBody: {
    color: colors.muted,
    fontSize: 13,
    textAlign: "center",
    marginBottom: spacing.xs,
  },
});
