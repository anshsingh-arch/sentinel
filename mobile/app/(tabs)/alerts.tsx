import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ScreenContainer } from "@/components/layout/ScreenContainer";
import { FalseAlarmFeedbackBar } from "@/components/security/FalseAlarmFeedbackBar";
import { EvidenceChip } from "@/components/ui/EvidenceChip";
import { GlassCard } from "@/components/ui/GlassCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { useApp } from "@/context/AppContext";
import { sendScamAlertNotification } from "@/services/alertNotifications";
import { useResponsive } from "@/theme/responsive";
import { colors, radii, spacing } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

type AlertFilter = "ALL" | "OPEN" | "HIGH" | "MEDIUM";

const FILTERS: { id: AlertFilter; label: string }[] = [
  { id: "ALL", label: "All" },
  { id: "OPEN", label: "Open" },
  { id: "HIGH", label: "High Risk" },
  { id: "MEDIUM", label: "Medium" },
];

export default function AlertsScreen() {
  const router = useRouter();
  const { alerts, unreadAlertsCount, updateAlertStatus, hapticsEnabled } = useApp();
  const { scaleFont } = useResponsive();
  const [filter, setFilter] = useState<AlertFilter>("ALL");
  const [testNotice, setTestNotice] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return alerts.filter((alert) => {
      if (filter === "OPEN") return alert.status === "open";
      if (filter === "HIGH") return alert.riskLevel === "HIGH";
      if (filter === "MEDIUM") return alert.riskLevel === "MEDIUM";
      return true;
    });
  }, [alerts, filter]);

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>EARLY-WARNING FEED</Text>
        <Text
          style={[styles.title, { fontSize: scaleFont(26), lineHeight: scaleFont(32) }]}
          accessibilityRole="header"
        >
          Threat <Text style={styles.orangeText}>Alerts</Text>
        </Text>
        <Text style={styles.subtitle}>
          {unreadAlertsCount > 0
            ? `${unreadAlertsCount} open warning${unreadAlertsCount === 1 ? "" : "s"} awaiting your review.`
            : "All warnings have been reviewed."}
        </Text>
      </View>

      <View style={styles.filterRow}>
        {FILTERS.map((item) => (
          <EvidenceChip
            key={item.id}
            label={item.label}
            selected={filter === item.id}
            onPress={() => setFilter(item.id)}
          />
        ))}
      </View>

      <View style={styles.quickRow}>
        <PrimaryButton
          title="Check Before You Pay"
          icon="cash-outline"
          variant="secondary"
          size="sm"
          onPress={() => router.push("/check-pay")}
          style={styles.quickPrimaryBtn}
        />
        <PrimaryButton
          title="Test Alert"
          icon="notifications-outline"
          variant="ghost"
          size="sm"
          onPress={() => {
            const first = alerts[0];
            void sendScamAlertNotification({
              caseId: first?.caseId ?? "case-romance-86",
              riskLevel: "HIGH",
              riskScore: first?.riskScore ?? 86,
              category: first?.category ?? "Romance Scam",
              topReason: first?.title ?? "High-risk escalation detected.",
              signalCount: 3,
              forceTest: true,
            }).then((res) => {
              setTestNotice(
                res.sent
                  ? "High-priority notification sent! Tap it to open Evidence."
                  : res.reason ?? "Could not send notification.",
              );
            });
          }}
        />
      </View>

      {testNotice ? (
        <View style={styles.noticeBox}>
          <Ionicons name="information-circle-outline" size={15} color={colors.lime} />
          <Text style={styles.noticeText}>{testNotice}</Text>
        </View>
      ) : null}

      {filtered.length === 0 ? (
        <GlassCard padding="lg">
          <View style={styles.emptyState}>
            <Ionicons name="checkmark-circle-outline" size={36} color={colors.lime} />
            <Text style={styles.emptyTitle}>No alerts in this filter</Text>
            <Text style={styles.emptyBody}>
              Warnings raised by high- or medium-risk scans will appear here.
            </Text>
          </View>
        </GlassCard>
      ) : (
        <View style={styles.list}>
          {filtered.map((alert) => {
            const isOpen = alert.status === "open";
            return (
              <GlassCard
                key={alert.id}
                variant={isOpen ? "elevated" : "default"}
                accentGlow={
                  !isOpen ? "none" : alert.riskLevel === "HIGH" ? "danger" : "orange"
                }
                padding="md"
              >
                <Pressable
                  onPress={() => {
                    void triggerHaptic("light", hapticsEnabled);
                    router.push(`/evidence/${alert.caseId}` as "/evidence/[id]");
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`View evidence for ${alert.title}`}
                >
                  <View style={styles.cardTop}>
                    <RiskBadge level={alert.riskLevel} score={alert.riskScore} size="sm" />
                    <Text style={styles.metaTime}>
                      {alert.status.toUpperCase()} · {alert.timestamp}
                    </Text>
                  </View>

                  <Text style={styles.cardTitle}>{alert.title}</Text>
                  <Text style={styles.cardCategory}>{alert.category} · Tap for evidence</Text>

                  <View style={styles.quoteBox}>
                    <Text style={styles.quoteText}>“{alert.flaggedQuote}”</Text>
                  </View>

                  <View style={styles.chipRow}>
                    {alert.tactics.map((tactic) => (
                      <EvidenceChip key={tactic} label={tactic} />
                    ))}
                  </View>
                </Pressable>

                <View style={styles.actionsStack}>
                  {alert.riskLevel === "HIGH" ? (
                    <PrimaryButton
                      title="Confirm & Report"
                      icon="document-text-outline"
                      variant="danger"
                      size="md"
                      fullWidth
                      onPress={() => router.push(`/evidence/${alert.caseId}` as "/evidence/[id]")}
                    />
                  ) : null}

                  <View style={styles.actionRow}>
                    {isOpen ? (
                      <>
                        <PrimaryButton
                          title="Acknowledge"
                          icon="checkmark"
                          variant="secondary"
                          size="sm"
                          onPress={() => {
                            void triggerHaptic("success", hapticsEnabled);
                            updateAlertStatus(alert.id, "acknowledged");
                          }}
                          style={styles.flexBtn}
                        />
                        <PrimaryButton
                          title="Dismiss"
                          variant="ghost"
                          size="sm"
                          onPress={() => {
                            void triggerHaptic("light", hapticsEnabled);
                            updateAlertStatus(alert.id, "dismissed");
                          }}
                          style={styles.dismissBtn}
                        />
                      </>
                    ) : (
                      <PrimaryButton
                        title="Reopen Alert"
                        icon="refresh"
                        variant="ghost"
                        size="sm"
                        fullWidth
                        onPress={() => {
                          void triggerHaptic("selection", hapticsEnabled);
                          updateAlertStatus(alert.id, "open");
                        }}
                      />
                    )}
                  </View>
                </View>

                <View style={styles.feedbackSpacing}>
                  <FalseAlarmFeedbackBar
                    targetId={alert.id}
                    targetType="alert"
                    category={alert.category}
                    score={alert.riskScore}
                    dismissAlertId={isOpen ? alert.id : undefined}
                  />
                </View>
              </GlassCard>
            );
          })}
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.xs,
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
  filterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs + 2,
  },
  list: {
    gap: spacing.md,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  metaTime: {
    color: colors.subtle,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
  },
  cardCategory: {
    color: colors.muted,
    fontSize: 12,
    marginTop: 2,
    marginBottom: spacing.sm,
  },
  quoteBox: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "rgba(12, 9, 7, 0.56)",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    marginBottom: spacing.sm,
  },
  quoteText: {
    color: colors.text,
    fontSize: 13,
    fontStyle: "italic",
    lineHeight: 18,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs + 2,
    marginBottom: spacing.md,
  },
  actionsStack: {
    gap: spacing.sm,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  flexBtn: {
    flex: 1,
  },
  dismissBtn: {
    minWidth: 96,
  },
  emptyState: {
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
  },
  quickRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.sm,
  },
  quickPrimaryBtn: {
    flex: 1,
    minWidth: 180,
  },
  noticeBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.sm + 2,
    borderRadius: radii.md,
    backgroundColor: colors.limeSoft,
    borderWidth: 1,
    borderColor: colors.limeBorder,
  },
  noticeText: {
    flex: 1,
    color: colors.mint,
    fontSize: 12,
  },
  feedbackSpacing: {
    marginTop: spacing.sm,
  },
});
