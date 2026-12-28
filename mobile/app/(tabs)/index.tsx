import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { WolfLogo } from "@/components/brand/WolfLogo";
import { ScreenContainer } from "@/components/layout/ScreenContainer";
import { EvidenceChip } from "@/components/ui/EvidenceChip";
import { GlassCard } from "@/components/ui/GlassCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { useApp } from "@/context/AppContext";
import { useMonitor } from "@/context/MonitorContext";
import { useResponsive } from "@/theme/responsive";
import { colors, radii, spacing } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

export default function HomeScreen() {
  const router = useRouter();
  const { cases, unreadAlertsCount, ephemeralDefault, hapticsEnabled } = useApp();
  const { enabled: monitorEnabled, paused: monitorPaused, apps: monitorApps, togglePaused } =
    useMonitor();
  const { isSmallPhone, scaleFont } = useResponsive();

  const highRiskCount = cases.filter((c) => c.riskLevel === "HIGH").length;
  const activeMonitorApps = Object.values(monitorApps).filter(Boolean).length;

  const dialHelpline = () => {
    void triggerHaptic("warning", hapticsEnabled);
    void Linking.openURL("tel:1930").catch(() => {
      // Simulator / web fallback safely ignored.
    });
  };

  return (
    <ScreenContainer>
      {/* Top Brand Header */}
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <WolfLogo size={30} />
          <View>
            <Text style={styles.wordmark}>SENTINEL</Text>
            <Text style={styles.subtitle}>India Threat Shield</Text>
          </View>
        </View>
        <EvidenceChip
          label={ephemeralDefault ? "Ephemeral" : "Protected"}
          tone={ephemeralDefault ? "orange" : "lime"}
          icon={ephemeralDefault ? "eye-off-outline" : "shield-checkmark-outline"}
        />
      </View>

      {/* Hero Protection Card */}
      <GlassCard variant="elevated" accentGlow="orange" padding="lg">
        <View style={styles.heroTopRow}>
          <View style={styles.heroTitleCol}>
            <Text style={styles.heroEyebrow}>EARLY-WARNING STATUS</Text>
            <Text
              style={[
                styles.heroTitle,
                { fontSize: scaleFont(23), lineHeight: scaleFont(29) },
              ]}
              accessibilityRole="header"
            >
              Check a chat before{"\n"}it becomes a loss.
            </Text>
          </View>
          <View style={styles.shieldIconCircle}>
            <Ionicons name="shield-checkmark" size={26} color={colors.lime} />
          </View>
        </View>

        <View style={styles.metricsRow}>
          <View style={styles.metricBox} accessible accessibilityLabel={`${cases.length} total scans`}>
            <Text style={styles.metricValue}>{cases.length}</Text>
            <Text style={styles.metricLabel}>Scans</Text>
          </View>
          <View style={styles.metricDivider} />
          <View
            style={styles.metricBox}
            accessible
            accessibilityLabel={`${unreadAlertsCount} open alerts`}
          >
            <Text style={[styles.metricValue, { color: colors.orange }]}>
              {unreadAlertsCount}
            </Text>
            <Text style={styles.metricLabel}>Open Alerts</Text>
          </View>
          <View style={styles.metricDivider} />
          <View
            style={styles.metricBox}
            accessible
            accessibilityLabel={`${highRiskCount} high risk cases`}
          >
            <Text style={[styles.metricValue, { color: colors.danger }]}>{highRiskCount}</Text>
            <Text style={styles.metricLabel}>High Risk</Text>
          </View>
        </View>

        <PrimaryButton
          title="Analyse a Conversation"
          icon="scan"
          size="lg"
          fullWidth
          onPress={() => router.navigate("/(tabs)/analyse")}
          accessibilityHint="Opens the conversation scanner"
        />
      </GlassCard>

      {/* Quick Entry Pair */}
      <View style={styles.quickGrid}>
        <Pressable
          onPress={() => {
            void triggerHaptic("light", hapticsEnabled);
            router.navigate("/(tabs)/analyse");
          }}
          style={({ pressed }) => [styles.quickCell, pressed ? styles.pressed : undefined]}
          accessibilityRole="button"
          accessibilityLabel="Scan chat screenshot"
          accessibilityHint="Opens Analyse tab to review screenshot text"
        >
          <GlassCard padding="md">
            <View style={styles.quickIconWrap}>
              <Ionicons name="image-outline" size={20} color={colors.orange} />
            </View>
            <Text style={[styles.quickTitle, { fontSize: isSmallPhone ? 13 : 14 }]}>
              Screenshot OCR
            </Text>
            <Text style={styles.quickHint}>Extract & verify chat turns</Text>
          </GlassCard>
        </Pressable>

        <Pressable
          onPress={() => {
            void triggerHaptic("light", hapticsEnabled);
            router.push("/check-pay");
          }}
          style={({ pressed }) => [styles.quickCell, pressed ? styles.pressed : undefined]}
          accessibilityRole="button"
          accessibilityLabel="Check before you pay"
          accessibilityHint="Opens UPI ID, payment link, and amount checker"
        >
          <GlassCard padding="md">
            <View style={[styles.quickIconWrap, { backgroundColor: colors.limeSoft }]}>
              <Ionicons name="cash-outline" size={20} color={colors.lime} />
            </View>
            <Text style={[styles.quickTitle, { fontSize: isSmallPhone ? 13 : 14 }]}>
              Check Before Pay
            </Text>
            <Text style={styles.quickHint}>Verify UPI ID or link</Text>
          </GlassCard>
        </Pressable>
      </View>

      {/* Opt-In Monitoring Quick Status Card */}
      <Pressable
        onPress={() => {
          void triggerHaptic("light", hapticsEnabled);
          router.push("/monitor");
        }}
        accessibilityRole="button"
        accessibilityLabel="Open opt-in monitoring and Share to Sentinel settings"
        style={({ pressed }) => (pressed ? styles.pressed : undefined)}
      >
        <GlassCard
          accentGlow={monitorEnabled && !monitorPaused ? "lime" : monitorPaused ? "orange" : "none"}
          padding="sm"
        >
          <View style={styles.helplineRow}>
            <View
              style={[
                styles.helplineIcon,
                { backgroundColor: monitorEnabled ? colors.limeSoft : "rgba(255,255,255,0.06)" },
              ]}
            >
              <Ionicons
                name={monitorEnabled ? (monitorPaused ? "pause-outline" : "radio-outline") : "notifications-off-outline"}
                size={18}
                color={monitorEnabled ? (monitorPaused ? colors.orange : colors.lime) : colors.muted}
              />
            </View>
            <View style={styles.helplineText}>
              <Text style={styles.helplineTitle}>Opt-In Notification Monitor</Text>
              <Text style={styles.helplineBody}>
                {!monitorEnabled
                  ? "Off — tap to enable per app or use Share to Sentinel."
                  : monitorPaused
                    ? "Paused — nothing is being read."
                    : `Active · ${activeMonitorApps} app${activeMonitorApps === 1 ? "" : "s"} · tap to inspect read log`}
              </Text>
            </View>
            {monitorEnabled ? (
              <Pressable
                onPress={(event) => {
                  event.stopPropagation();
                  void triggerHaptic("selection", hapticsEnabled);
                  togglePaused();
                }}
                style={styles.pausePill}
                accessibilityRole="button"
                accessibilityLabel={monitorPaused ? "Resume monitoring" : "Pause monitoring"}
              >
                <Text style={styles.pausePillText}>{monitorPaused ? "Resume" : "Pause"}</Text>
              </Pressable>
            ) : (
              <Ionicons name="chevron-forward" size={16} color={colors.muted} />
            )}
          </View>
        </GlassCard>
      </Pressable>

      {/* India Cybercrime Helpline Strip */}
      <GlassCard accentGlow="danger" padding="sm">
        <View style={styles.helplineRow}>
          <View style={styles.helplineIcon}>
            <Ionicons name="call" size={18} color={colors.danger} />
          </View>
          <View style={styles.helplineText}>
            <Text style={styles.helplineTitle}>Lost money or threatened?</Text>
            <Text style={styles.helplineBody}>
              India 24×7 Cyber Helpline · Do not pay extortionists.
            </Text>
          </View>
          <Pressable
            onPress={dialHelpline}
            style={({ pressed }) => [styles.callPill, pressed ? styles.pressed : undefined]}
            accessibilityRole="button"
            accessibilityLabel="Call 1930 cybercrime helpline"
          >
            <Text style={styles.callPillText}>Call 1930</Text>
          </Pressable>
        </View>
      </GlassCard>

      {/* Recent Cases Section */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          Recent Scans
        </Text>
        <Pressable
          onPress={() => {
            void triggerHaptic("light", hapticsEnabled);
            router.navigate("/(tabs)/cases");
          }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="View all cases"
        >
          <Text style={styles.sectionLink}>See all</Text>
        </Pressable>
      </View>

      <View style={styles.list}>
        {cases.slice(0, 3).map((item) => (
          <Pressable
            key={item.id}
            onPress={() => {
              void triggerHaptic("light", hapticsEnabled);
              router.push(`/evidence/${item.id}` as "/evidence/[id]");
            }}
            accessibilityRole="button"
            accessibilityLabel={`${item.title}, ${item.riskLevel} risk, score ${item.riskScore}`}
            style={({ pressed }) => (pressed ? styles.pressed : undefined)}
          >
            <GlassCard padding="md">
              <View style={styles.caseTopRow}>
                <RiskBadge level={item.riskLevel} score={item.riskScore} size="sm" />
                <Text style={styles.caseTime}>{item.createdAt}</Text>
              </View>
              <Text style={styles.caseTitle}>{item.title}</Text>
              <Text style={styles.caseMeta}>
                {item.category} · {item.stage}
              </Text>
              <View style={styles.chipRow}>
                {item.tactics.slice(0, 3).map((tactic) => (
                  <EvidenceChip key={tactic} label={tactic} />
                ))}
              </View>
            </GlassCard>
          </Pressable>
        ))}
      </View>

      <Text style={styles.mockNote}>
        Preview shell using mock India scam scenarios. No live backend or LLM calls are made.
      </Text>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  wordmark: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: 3,
  },
  subtitle: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: "500",
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  heroTitleCol: {
    flex: 1,
    gap: spacing.xs,
  },
  heroEyebrow: {
    color: colors.lime,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.1,
  },
  heroTitle: {
    color: colors.text,
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  shieldIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.limeSoft,
    borderWidth: 1,
    borderColor: colors.limeBorder,
  },
  metricsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginVertical: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radii.md,
    backgroundColor: "rgba(12, 9, 7, 0.48)",
    borderWidth: 1,
    borderColor: colors.border,
  },
  metricBox: {
    flex: 1,
    alignItems: "center",
    gap: 2,
  },
  metricValue: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "700",
  },
  metricLabel: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: "600",
  },
  metricDivider: {
    width: 1,
    height: 28,
    backgroundColor: colors.border,
  },
  quickGrid: {
    flexDirection: "row",
    gap: spacing.md,
  },
  quickCell: {
    flex: 1,
  },
  quickIconWrap: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    backgroundColor: colors.orangeSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.sm,
  },
  quickTitle: {
    color: colors.text,
    fontWeight: "700",
  },
  quickHint: {
    color: colors.muted,
    fontSize: 12,
    marginTop: 2,
  },
  helplineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  helplineIcon: {
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    backgroundColor: colors.dangerSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  helplineText: {
    flex: 1,
    gap: 1,
  },
  helplineTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "700",
  },
  helplineBody: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 15,
  },
  callPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  callPillText: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: "700",
  },
  pausePill: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.orangeSoft,
    borderWidth: 1,
    borderColor: colors.orangeBorder,
  },
  pausePillText: {
    color: colors.orange,
    fontSize: 11,
    fontWeight: "700",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: spacing.xs,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "700",
  },
  sectionLink: {
    color: colors.orange,
    fontSize: 13,
    fontWeight: "700",
  },
  list: {
    gap: spacing.md,
  },
  caseTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  caseTime: {
    color: colors.subtle,
    fontSize: 11,
    fontWeight: "600",
  },
  caseTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
  },
  caseMeta: {
    color: colors.muted,
    fontSize: 12,
    marginTop: 2,
    marginBottom: spacing.sm,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs + 2,
  },
  pressed: {
    opacity: 0.78,
  },
  mockNote: {
    color: colors.subtle,
    fontSize: 11,
    textAlign: "center",
    marginTop: spacing.xs,
  },
});
