import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WolfLogo } from "@/components/brand/WolfLogo";
import { AmbientBackground } from "@/components/layout/AmbientBackground";
import { EvidenceChip } from "@/components/ui/EvidenceChip";
import { GlassCard } from "@/components/ui/GlassCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { useApp } from "@/context/AppContext";
import { useResponsive } from "@/theme/responsive";
import { colors, radii, spacing } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

const TOTAL_SLIDES = 3;

export default function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { horizontalPadding, contentMaxWidth, isSmallPhone, scaleFont } = useResponsive();
  const {
    ephemeralDefault,
    setEphemeralDefault,
    completeOnboarding,
    hapticsEnabled,
  } = useApp();

  const [step, setStep] = useState(0);

  const handleFinish = () => {
    void triggerHaptic("success", hapticsEnabled);
    completeOnboarding();
    router.replace("/consent");
  };

  const handleNext = () => {
    if (step < TOTAL_SLIDES - 1) {
      void triggerHaptic("selection", hapticsEnabled);
      setStep((s) => s + 1);
      return;
    }
    handleFinish();
  };

  const handleBack = () => {
    if (step > 0) {
      void triggerHaptic("light", hapticsEnabled);
      setStep((s) => s - 1);
    }
  };

  return (
    <AmbientBackground>
      <View
        style={[
          styles.wrapper,
          {
            paddingTop: Math.max(insets.top, 12) + spacing.md,
            paddingBottom: Math.max(insets.bottom, 16) + spacing.lg,
            paddingHorizontal: horizontalPadding,
          },
        ]}
      >
        <View style={[styles.container, { maxWidth: contentMaxWidth }]}>
          {/* Top Brand Bar + Skip */}
          <View style={styles.topRow}>
            <View style={styles.brandLockup}>
              <WolfLogo size={26} />
              <Text style={styles.brandText}>SENTINEL</Text>
            </View>
            {step < TOTAL_SLIDES - 1 ? (
              <Pressable
                onPress={handleFinish}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Skip onboarding"
                accessibilityHint="Opens the main dashboard immediately"
                style={({ pressed }) => [styles.skipBtn, pressed ? styles.pressed : undefined]}
              >
                <Text style={styles.skipText}>Skip</Text>
              </Pressable>
            ) : (
              <View style={styles.skipPlaceholder} />
            )}
          </View>

          {/* Scrollable Slide Body so small phones never clip */}
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollBody}
          >
            {step === 0 ? (
              <View style={styles.slide}>
                <View style={styles.heroEmblemRing}>
                  <WolfLogo
                    size={isSmallPhone ? 72 : 88}
                    strokeWidth={1.5}
                    decorative={false}
                    accessibilityLabel="SENTINEL geometric wolf shield"
                  />
                </View>

                <Text
                  style={[styles.heroTitle, { fontSize: scaleFont(30), lineHeight: scaleFont(37) }]}
                  accessibilityRole="header"
                >
                  Stay alert.{"\n"}
                  <Text style={styles.orangeAccent}>Stay protected.</Text>
                </Text>

                <Text style={styles.heroSubtitle}>
                  Proactive conversation intelligence built for India — catch UPI traps, romance
                  honey-traps, sextortion, and impersonation before harm happens.
                </Text>

                <View style={styles.chipGrid}>
                  <EvidenceChip label="UPI & Bank Fraud" tone="orange" icon="card-outline" />
                  <EvidenceChip label="Honey-Traps" tone="neutral" icon="heart-dislike-outline" />
                  <EvidenceChip label="Sextortion" tone="danger" icon="shield-outline" />
                  <EvidenceChip label="Digital Arrest" tone="lime" icon="alert-circle-outline" />
                </View>
              </View>
            ) : null}

            {step === 1 ? (
              <View style={styles.slide}>
                <Text
                  style={[styles.slideTitle, { fontSize: scaleFont(26), lineHeight: scaleFont(32) }]}
                  accessibilityRole="header"
                >
                  Evidence behind{"\n"}
                  <Text style={styles.orangeAccent}>every warning.</Text>
                </Text>

                <Text style={styles.heroSubtitle}>
                  SENTINEL tracks multi-turn escalation instead of guessing from one message — and
                  explains exactly why a chat looks risky.
                </Text>

                <GlassCard variant="elevated" accentGlow="orange" padding="md">
                  <View style={styles.previewHeader}>
                    <Text style={styles.previewCaption}>ILLUSTRATIVE SAMPLE</Text>
                    <RiskBadge level="HIGH" score={86} size="sm" />
                  </View>

                  <View style={styles.bubbleList}>
                    <View style={styles.bubble}>
                      <Text style={styles.bubbleQuote}>“I’ve never trusted anyone like this.”</Text>
                      <Text style={styles.bubbleMeta}>Turn 1 · Trust building</Text>
                    </View>
                    <View style={[styles.bubble, styles.bubbleRight]}>
                      <Text style={styles.bubbleQuote}>“Keep our plan between us.”</Text>
                      <Text style={styles.bubbleMeta}>Turn 2 · Secrecy</Text>
                    </View>
                    <View style={[styles.bubble, styles.bubbleFlagged]}>
                      <Text style={styles.bubbleQuote}>“Can you send ₹20,000 tonight?”</Text>
                      <Text style={[styles.bubbleMeta, { color: colors.orange }]}>
                        Turn 3 · Urgent money request
                      </Text>
                    </View>
                  </View>

                  <View style={styles.chipRowTight}>
                    <EvidenceChip label="Trust Building" tone="neutral" />
                    <EvidenceChip label="Secrecy" tone="orange" />
                    <EvidenceChip label="Urgency" tone="danger" />
                  </View>
                </GlassCard>
              </View>
            ) : null}

            {step === 2 ? (
              <View style={styles.slide}>
                <Text
                  style={[styles.slideTitle, { fontSize: scaleFont(26), lineHeight: scaleFont(32) }]}
                  accessibilityRole="header"
                >
                  Private by design.{"\n"}
                  <Text style={styles.limeAccent}>Always your choice.</Text>
                </Text>

                <Text style={styles.heroSubtitle}>
                  SENTINEL only checks messages or screenshots you explicitly share. We never
                  secretly read WhatsApp, Instagram, or Snapchat.
                </Text>

                <View style={styles.promiseList}>
                  <GlassCard padding="sm">
                    <View style={styles.promiseRow}>
                      <View style={styles.iconBox}>
                        <Ionicons name="hand-left-outline" size={20} color={colors.lime} />
                      </View>
                      <View style={styles.promiseTextWrap}>
                        <Text style={styles.promiseTitle}>User-initiated scans only</Text>
                        <Text style={styles.promiseBody}>
                          No background spying or hidden message permissions.
                        </Text>
                      </View>
                    </View>
                  </GlassCard>

                  <GlassCard padding="sm">
                    <View style={styles.promiseRow}>
                      <View style={[styles.iconBox, { backgroundColor: colors.orangeSoft }]}>
                        <Ionicons name="call-outline" size={20} color={colors.orange} />
                      </View>
                      <View style={styles.promiseTextWrap}>
                        <Text style={styles.promiseTitle}>India emergency actions</Text>
                        <Text style={styles.promiseBody}>
                          Instant access to 1930 helpline, cybercrime.gov.in, and StopNCII.
                        </Text>
                      </View>
                    </View>
                  </GlassCard>

                  <GlassCard variant="elevated" accentGlow="lime" padding="sm">
                    <View style={styles.toggleRow}>
                      <View style={styles.promiseTextWrap}>
                        <Text style={styles.promiseTitle}>Ephemeral Zero-Retention</Text>
                        <Text style={styles.promiseBody}>
                          Default new scans to never save chat history.
                        </Text>
                      </View>
                      <Switch
                        value={ephemeralDefault}
                        onValueChange={(value) => {
                          void triggerHaptic("selection", hapticsEnabled);
                          setEphemeralDefault(value);
                        }}
                        trackColor={{ false: "rgba(255,255,255,0.16)", true: colors.orange }}
                        thumbColor={colors.text}
                        accessibilityLabel="Enable ephemeral zero-retention mode by default"
                      />
                    </View>
                  </GlassCard>
                </View>
              </View>
            ) : null}
          </ScrollView>

          {/* Bottom Stepper & CTA */}
          <View style={styles.footer}>
            <View
              style={styles.dotsRow}
              accessible
              accessibilityRole="text"
              accessibilityLabel={`Step ${step + 1} of ${TOTAL_SLIDES}`}
            >
              {Array.from({ length: TOTAL_SLIDES }, (_, idx) => (
                <View
                  key={idx}
                  style={[styles.dot, idx === step ? styles.dotActive : undefined]}
                />
              ))}
            </View>

            <View style={styles.ctaRow}>
              {step > 0 ? (
                <PrimaryButton
                  title="Back"
                  variant="secondary"
                  icon="arrow-back"
                  onPress={handleBack}
                  style={styles.backBtn}
                />
              ) : null}
              <PrimaryButton
                title={step === TOTAL_SLIDES - 1 ? "Enter SENTINEL" : "Continue"}
                icon={step === TOTAL_SLIDES - 1 ? "shield-checkmark" : "arrow-forward"}
                size="lg"
                onPress={handleNext}
                style={styles.nextBtn}
              />
            </View>
          </View>
        </View>
      </View>
    </AmbientBackground>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    alignItems: "center",
  },
  container: {
    flex: 1,
    width: "100%",
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.lg,
  },
  brandLockup: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  brandText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
    letterSpacing: 3.2,
  },
  skipBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  skipPlaceholder: {
    height: 30,
  },
  skipText: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: "600",
  },
  pressed: {
    opacity: 0.72,
  },
  scrollBody: {
    flexGrow: 1,
    justifyContent: "center",
    paddingVertical: spacing.md,
  },
  slide: {
    gap: spacing.lg,
  },
  heroEmblemRing: {
    width: 126,
    height: 126,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 140, 66, 0.08)",
    borderWidth: 1,
    borderColor: colors.orangeBorder,
    alignSelf: "flex-start",
  },
  heroTitle: {
    color: colors.text,
    fontWeight: "700",
    letterSpacing: -0.7,
  },
  slideTitle: {
    color: colors.text,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  orangeAccent: {
    color: colors.orange,
  },
  limeAccent: {
    color: colors.lime,
  },
  heroSubtitle: {
    color: colors.muted,
    fontSize: 15,
    lineHeight: 22,
  },
  chipGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  chipRowTight: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs + 2,
    marginTop: spacing.md,
  },
  previewHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  previewCaption: {
    color: colors.subtle,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  bubbleList: {
    gap: spacing.sm,
  },
  bubble: {
    backgroundColor: "rgba(12, 9, 7, 0.65)",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    maxWidth: "88%",
  },
  bubbleRight: {
    alignSelf: "flex-end",
  },
  bubbleFlagged: {
    borderColor: colors.orangeBorder,
    backgroundColor: "rgba(255, 140, 66, 0.1)",
  },
  bubbleQuote: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "500",
  },
  bubbleMeta: {
    color: colors.subtle,
    fontSize: 11,
    marginTop: 3,
    fontWeight: "600",
  },
  promiseList: {
    gap: spacing.md,
  },
  promiseRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.limeSoft,
  },
  promiseTextWrap: {
    flex: 1,
    gap: 2,
  },
  promiseTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
  },
  promiseBody: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
  },
  footer: {
    paddingTop: spacing.lg,
    gap: spacing.md,
  },
  dotsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 99,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
  },
  dotActive: {
    width: 26,
    backgroundColor: colors.orange,
  },
  ctaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  backBtn: {
    flexShrink: 0,
  },
  nextBtn: {
    flex: 1,
  },
});
