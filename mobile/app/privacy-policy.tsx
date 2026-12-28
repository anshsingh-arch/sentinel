import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AmbientBackground } from "@/components/layout/AmbientBackground";
import { EvidenceChip } from "@/components/ui/EvidenceChip";
import { GlassCard } from "@/components/ui/GlassCard";
import {
  PRIVACY_POLICY_EFFECTIVE_DATE,
  PRIVACY_POLICY_SECTIONS,
  PRIVACY_POLICY_VERSION,
} from "@/data/privacyPolicy";
import { useResponsive } from "@/theme/responsive";
import { colors, spacing } from "@/theme/tokens";

export default function PrivacyPolicyScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { horizontalPadding, contentMaxWidth, scaleFont } = useResponsive();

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
            <EvidenceChip label={`v${PRIVACY_POLICY_VERSION}`} tone="lime" />
          </View>

          <View style={styles.head}>
            <Text style={styles.eyebrow}>INDIA · DPDP ACT 2023</Text>
            <Text
              style={[styles.title, { fontSize: scaleFont(26), lineHeight: scaleFont(32) }]}
              accessibilityRole="header"
            >
              Privacy <Text style={styles.orangeText}>Policy</Text>
            </Text>
            <Text style={styles.meta}>Effective {PRIVACY_POLICY_EFFECTIVE_DATE}</Text>
          </View>

          {PRIVACY_POLICY_SECTIONS.map((sec) => (
            <GlassCard key={sec.id} padding="md">
              <Text style={styles.sectionHeading} accessibilityRole="header">
                {sec.heading}
              </Text>
              <Text style={styles.sectionBody}>{sec.body}</Text>
              {sec.bullets ? (
                <View style={styles.bulletList}>
                  {sec.bullets.map((b, i) => (
                    <View key={i} style={styles.bulletRow}>
                      <Text style={styles.bulletDot}>•</Text>
                      <Text style={styles.bulletText}>{b}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </GlassCard>
          ))}
        </View>
      </ScrollView>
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
  head: {
    gap: spacing.xs,
    marginBottom: spacing.xs,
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
  },
  orangeText: {
    color: colors.orange,
  },
  meta: {
    color: colors.subtle,
    fontSize: 12,
  },
  sectionHeading: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
    marginBottom: spacing.xs,
  },
  sectionBody: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
  },
  bulletList: {
    marginTop: spacing.sm,
    gap: 6,
  },
  bulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  bulletDot: {
    color: colors.orange,
    fontSize: 14,
    lineHeight: 18,
  },
  bulletText: {
    flex: 1,
    color: colors.text,
    fontSize: 12,
    lineHeight: 18,
  },
});
