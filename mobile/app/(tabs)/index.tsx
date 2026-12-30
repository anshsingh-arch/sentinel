import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { InteractiveWolf3D, type WolfThreatMood } from "@/components/brand/InteractiveWolf3D";
import { WolfLogo } from "@/components/brand/WolfLogo";
import { ScreenContainer } from "@/components/layout/ScreenContainer";
import { FadeInSlide } from "@/components/ui/FadeInSlide";
import { GlassCard } from "@/components/ui/GlassCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { useApp } from "@/context/AppContext";
import { useResponsive } from "@/theme/responsive";
import { colors, radii, spacing } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

/**
 * Clean, minimalistic iOS-style Home screen:
 * - Minimal top bar with brand lockup & 1-tap Interactive Tutorial button
 * - Focal 360° Interactive Nodding Wolf Hero Card
 * - Compact 3-tile quick dock (UPI Check · Tutorial · 1930 Help)
 * - Real user scans only (zero mock data; clean empty state when fresh)
 */
export default function HomeScreen() {
  const router = useRouter();
  const { cases, unreadAlertsCount, hapticsEnabled } = useApp();
  const { scaleFont } = useResponsive();

  const highRiskCount = cases.filter((c) => c.riskLevel === "HIGH").length;
  const wolfMood: WolfThreatMood =
    highRiskCount > 0 ? "critical" : unreadAlertsCount > 0 ? "alert" : "calm";

  const statusHeadline =
    unreadAlertsCount > 0
      ? `${unreadAlertsCount} open warning${unreadAlertsCount === 1 ? "" : "s"}`
      : cases.length > 0
        ? `${cases.length} scan${cases.length === 1 ? "" : "s"} saved · Shield active`
        : "Shield active · Ready to scan";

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
          <Pressable
            onPress={() => {
              void triggerHaptic("light", hapticsEnabled);
              router.push("/onboarding");
            }}
            accessibilityRole="button"
            accessibilityLabel="Open interactive tutorial"
            style={({ pressed }) => [
              styles.guidePill,
              webNoOutline,
              pressed ? styles.pressed : undefined,
            ]}
          >
            <Ionicons name="sparkles-outline" size={14} color={colors.lime} />
            <Text style={styles.guidePillText}>Guide</Text>
          </Pressable>
        </View>
      </FadeInSlide>

      {/* Focal Interactive 360° Nodding Wolf Hero Card */}
      <FadeInSlide delayMs={40}>
        <GlassCard
          variant="elevated"
          accentGlow={wolfMood === "calm" ? "lime" : "orange"}
          padding="lg"
        >
          <View style={styles.heroCenter}>
            <InteractiveWolf3D
              mood={wolfMood}
              size={180}
              hintText="Drag 360° · Tap to nod"
            />

            <Text
              style={[styles.heroTitle, { fontSize: scaleFont(24), lineHeight: scaleFont(30) }]}
              accessibilityRole="header"
            >
              Stay alert. <Text style={styles.orangeText}>Stay protected.</Text>
            </Text>
            <Text style={styles.heroSubtitle}>{statusHeadline}</Text>
          </View>

          <View style={styles.heroCtaWrap}>
            <PrimaryButton
              title="Analyse a Conversation"
              icon="scan"
              size="lg"
              fullWidth
              onPress={() => router.navigate("/(tabs)/analyse")}
              accessibilityHint="Opens the conversation scanner"
            />
          </View>
        </GlassCard>
      </FadeInSlide>

      {/* Minimal 3-Tile iOS Quick Dock */}
      <FadeInSlide delayMs={80}>
        <View style={styles.dockRow}>
          <Pressable
            onPress={() => {
              void triggerHaptic("light", hapticsEnabled);
              router.push("/check-pay");
            }}
            style={({ pressed }) => [
              styles.dockTile,
              webNoOutline,
              pressed ? styles.pressed : undefined,
            ]}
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
              router.push("/onboarding");
            }}
            style={({ pressed }) => [
              styles.dockTile,
              webNoOutline,
              pressed ? styles.pressed : undefined,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Interactive tutorial"
          >
            <View style={[styles.dockIcon, { backgroundColor: colors.orangeSoft }]}>
              <Ionicons name="compass-outline" size={19} color={colors.orange} />
            </View>
            <Text style={styles.dockLabel} numberOfLines={1}>
              Tutorial
            </Text>
          </Pressable>

          <Pressable
            onPress={dialHelpline}
            style={({ pressed }) => [
              styles.dockTile,
              webNoOutline,
              pressed ? styles.pressed : undefined,
            ]}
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

      {/* Real User Scans Only (Zero Mock Data) */}
      <FadeInSlide delayMs={120}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle} accessibilityRole="header">
            Your Scans
          </Text>
          {cases.length > 0 ? (
            <Pressable
              onPress={() => {
                void triggerHaptic("light", hapticsEnabled);
                router.navigate("/(tabs)/cases");
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="View all cases"
            >
              <Text style={styles.sectionLink}>See all ({cases.length})</Text>
            </Pressable>
          ) : null}
        </View>

        {cases.length === 0 ? (
          <GlassCard padding="md">
            <View style={styles.emptyBox}>
              <Ionicons name="shield-checkmark-outline" size={26} color={colors.lime} />
              <Text style={styles.emptyTitle}>No scans yet</Text>
              <Text style={styles.emptyDesc}>
                Swipe right to Analyse or tap the button above to check a suspicious chat or
                screenshot. Only your own scans are stored here.
              </Text>
            </View>
          </GlassCard>
        ) : (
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
        )}
      </FadeInSlide>

      <Text style={styles.footerCredit}>
        © 2026 SENTINEL · Built by <Text style={styles.footerAuthor}>Ansh Singh</Text>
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
    gap: spacing.sm + 2,
  },
  wordmark: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: 3.2,
  },
  guidePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.limeBorder,
    backgroundColor: colors.limeSoft,
  },
  guidePillText: {
    color: colors.mint,
    fontSize: 12,
    fontWeight: "700",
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
  heroCtaWrap: {
    marginTop: spacing.lg,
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
  emptyBox: {
    alignItems: "center",
    gap: spacing.xs + 2,
    paddingVertical: spacing.sm,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
  },
  emptyDesc: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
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
  footerCredit: {
    color: colors.subtle,
    fontSize: 11,
    textAlign: "center",
    marginTop: spacing.xs,
  },
  footerAuthor: {
    color: colors.lime,
    fontWeight: "600",
  },
});
