import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { InteractiveWolf3D, type WolfThreatMood } from "@/components/brand/InteractiveWolf3D";
import { WolfLogo } from "@/components/brand/WolfLogo";
import { ScreenContainer } from "@/components/layout/ScreenContainer";
import { EvidenceChip } from "@/components/ui/EvidenceChip";
import { FadeInSlide } from "@/components/ui/FadeInSlide";
import { GlassCard } from "@/components/ui/GlassCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { useApp } from "@/context/AppContext";
import { useMonitor } from "@/context/MonitorContext";
import { useResponsive } from "@/theme/responsive";
import { colors, radii, spacing } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

/**
 * Minimalistic, iOS-inspired Home screen anchored by the interactive 3D Wolf Shield,
 * a compact 3-action control dock, and clean recent scan rows.
 */
export default function HomeScreen() {
  const router = useRouter();
  const { cases, unreadAlertsCount, ephemeralDefault, hapticsEnabled } = useApp();
  const { enabled: monitorEnabled, paused: monitorPaused } = useMonitor();
  const { scaleFont } = useResponsive();

  const highRiskCount = cases.filter((c) => c.riskLevel === "HIGH").length;
  const wolfMood: WolfThreatMood =
    highRiskCount > 0 ? "critical" : unreadAlertsCount > 0 ? "alert" : "calm";

  const statusHeadline =
    unreadAlertsCount > 0
      ? `${unreadAlertsCount} open warning${unreadAlertsCount === 1 ? "" : "s"}`
      : "All clear · Shield active";

  const dialHelpline = () => {
    void triggerHaptic("warning", hapticsEnabled);
    void Linking.openURL("tel:1930").catch(() => {});
  };

  const webNoOutline =
    Platform.OS === "web" ? ({ outlineStyle: "none" } as Record<string, string>) : undefined;

  return (
    <ScreenContainer>
      {/* Minimal Top Bar */}
      <FadeInSlide delayMs={0}>
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <WolfLogo size={26} />
            <Text style={styles.wordmark}>SENTINEL</Text>
          </View>
          <EvidenceChip
            label={ephemeralDefault ? "Ephemeral" : "Protected"}
            tone={ephemeralDefault ? "orange" : "lime"}
            icon={ephemeralDefault ? "eye-off-outline" : "shield-checkmark-outline"}
          />
        </View>
      </FadeInSlide>

      {/* Focal Interactive 3D Wolf Hero Card */}
      <FadeInSlide delayMs={50}>
        <GlassCard
          variant="elevated"
          accentGlow={wolfMood === "calm" ? "lime" : "orange"}
          padding="lg"
        >
          <View style={styles.heroCenter}>
            <InteractiveWolf3D
              mood={wolfMood}
              size={172}
              onPress={() => router.navigate("/(tabs)/analyse")}
              hintText="Drag to rotate · Tap to scan"
            />

            <Text
              style={[styles.heroTitle, { fontSize: scaleFont(24), lineHeight: scaleFont(30) }]}
              accessibilityRole="header"
            >
              Stay alert. <Text style={styles.orangeText}>Stay protected.</Text>
            </Text>
            <Text style={styles.heroSubtitle}>{statusHeadline}</Text>
          </View>

          {/* Compact interactive 3-metric hairline bar */}
          <View style={styles.metricsRow}>
            <Pressable
              onPress={() => {
                void triggerHaptic("selection", hapticsEnabled);
                router.navigate("/(tabs)/cases");
              }}
              style={[styles.metricBox, webNoOutline]}
              accessibilityRole="button"
              accessibilityLabel={`${cases.length} total scans`}
            >
              <Text style={styles.metricValue}>{cases.length}</Text>
              <Text style={styles.metricLabel}>Scans</Text>
            </Pressable>
            <View style={styles.metricDivider} />
            <Pressable
              onPress={() => {
                void triggerHaptic("selection", hapticsEnabled);
                router.navigate("/(tabs)/alerts");
              }}
              style={[styles.metricBox, webNoOutline]}
              accessibilityRole="button"
              accessibilityLabel={`${unreadAlertsCount} open alerts`}
            >
              <Text style={[styles.metricValue, { color: colors.orange }]}>
                {unreadAlertsCount}
              </Text>
              <Text style={styles.metricLabel}>Alerts</Text>
            </Pressable>
            <View style={styles.metricDivider} />
            <Pressable
              onPress={() => {
                void triggerHaptic("selection", hapticsEnabled);
                router.navigate("/(tabs)/alerts");
              }}
              style={[styles.metricBox, webNoOutline]}
              accessibilityRole="button"
              accessibilityLabel={`${highRiskCount} high risk cases`}
            >
              <Text style={[styles.metricValue, { color: colors.danger }]}>{highRiskCount}</Text>
              <Text style={styles.metricLabel}>High Risk</Text>
            </Pressable>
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
      </FadeInSlide>

      {/* Minimal iOS Control-Center 3-Action Dock */}
      <FadeInSlide delayMs={100}>
        <View style={styles.dockRow}>
          <Pressable
            onPress={() => {
              void triggerHaptic("light", hapticsEnabled);
              router.push("/check-pay");
            }}
            style={({ pressed }) => [styles.dockTile, webNoOutline, pressed ? styles.pressed : undefined]}
            accessibilityRole="button"
            accessibilityLabel="Check before you pay"
          >
            <View style={[styles.dockIcon, { backgroundColor: colors.limeSoft }]}>
              <Ionicons name="cash-outline" size={19} color={colors.lime} />
            </View>
            <Text style={styles.dockLabel} numberOfLines={1}>
              UPI Check
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              void triggerHaptic("light", hapticsEnabled);
              router.push("/monitor");
            }}
            style={({ pressed }) => [styles.dockTile, webNoOutline, pressed ? styles.pressed : undefined]}
            accessibilityRole="button"
            accessibilityLabel="Opt-in notification monitor"
          >
            <View
              style={[
                styles.dockIcon,
                { backgroundColor: monitorEnabled ? colors.orangeSoft : "rgba(255,255,255,0.06)" },
              ]}
            >
              <Ionicons
                name={monitorEnabled && !monitorPaused ? "radio-outline" : "notifications-off-outline"}
                size={19}
                color={monitorEnabled ? (monitorPaused ? colors.orange : colors.lime) : colors.muted}
              />
            </View>
            <Text style={styles.dockLabel} numberOfLines={1}>
              {monitorEnabled ? (monitorPaused ? "Paused" : "Monitor On") : "Monitor"}
            </Text>
          </Pressable>

          <Pressable
            onPress={dialHelpline}
            style={({ pressed }) => [styles.dockTile, webNoOutline, pressed ? styles.pressed : undefined]}
            accessibilityRole="button"
            accessibilityLabel="Call 1930 India cybercrime helpline"
          >
            <View style={[styles.dockIcon, { backgroundColor: colors.dangerSoft }]}>
              <Ionicons name="call" size={18} color={colors.danger} />
            </View>
            <Text style={styles.dockLabel} numberOfLines={1}>
              1930 Help
            </Text>
          </Pressable>
        </View>
      </FadeInSlide>

      {/* Minimal Recent Scans */}
      <FadeInSlide delayMs={150}>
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
              style={({ pressed }) => [webNoOutline, pressed ? styles.pressed : undefined]}
            >
              <GlassCard padding="sm">
                <View style={styles.compactRow}>
                  <View style={styles.compactCopy}>
                    <View style={styles.compactTop}>
                      <RiskBadge level={item.riskLevel} score={item.riskScore} size="sm" />
                      <Text style={styles.caseTime}>{item.createdAt}</Text>
                    </View>
                    <Text style={styles.caseTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={styles.caseMeta} numberOfLines={1}>
                      {item.category} · {item.stage}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={colors.subtle} />
                </View>
              </GlassCard>
            </Pressable>
          ))}
        </View>
      </FadeInSlide>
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
    gap: spacing.sm + 2,
  },
  wordmark: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: 3.2,
  },
  heroCenter: {
    alignItems: "center",
    gap: spacing.xs,
  },
  heroTitle: {
    color: colors.text,
    fontWeight: "700",
    letterSpacing: -0.4,
    textAlign: "center",
    marginTop: spacing.xs,
  },
  orangeText: {
    color: colors.orange,
  },
  heroSubtitle: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "500",
    textAlign: "center",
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
    fontSize: 20,
    fontWeight: "700",
  },
  metricLabel: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: "600",
  },
  metricDivider: {
    width: 1,
    height: 24,
    backgroundColor: colors.border,
  },
  dockRow: {
    flexDirection: "row",
    gap: spacing.sm + 2,
  },
  dockTile: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs + 2,
    paddingVertical: spacing.md + 2,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: "rgba(25, 18, 14, 0.68)",
  },
  dockIcon: {
    width: 38,
    height: 38,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  dockLabel: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "600",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.sm,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
  },
  sectionLink: {
    color: colors.lime,
    fontSize: 12,
    fontWeight: "700",
  },
  list: {
    gap: spacing.sm + 2,
  },
  compactRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  compactCopy: {
    flex: 1,
    gap: 3,
  },
  compactTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginBottom: 2,
  },
  caseTime: {
    color: colors.subtle,
    fontSize: 11,
    fontWeight: "600",
  },
  caseTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
  },
  caseMeta: {
    color: colors.muted,
    fontSize: 12,
  },
  pressed: {
    opacity: 0.84,
    transform: [{ scale: 0.98 }],
  },
});
