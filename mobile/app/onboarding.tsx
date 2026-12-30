import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { InteractiveWolf3D } from "@/components/brand/InteractiveWolf3D";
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

const TOTAL_STEPS = 4;

/**
 * Interactive 4-step guided tutorial:
 * 1. Hands-on 360° 3D Wolf Shield (drag to spin, tap to nod)
 * 2. Interactive scam-spotting mini-challenge (live evidence reveal)
 * 3. Swipe navigation & UPI Pause-Before-Paying guard
 * 4. DPDP privacy, Fingerprint lock & zero mock data promise
 */
export default function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { horizontalPadding, contentMaxWidth, scaleFont } = useResponsive();
  const { consent, completeOnboarding, hapticsEnabled } = useApp();

  const [step, setStep] = useState(0);
  const [wolfNodded, setWolfNodded] = useState(false);
  const [quizChoice, setQuizChoice] = useState<"scam" | "safe" | null>(null);

  const handleFinish = () => {
    void triggerHaptic("success", hapticsEnabled);
    completeOnboarding();
    if (!consent.accepted) {
      router.replace("/consent");
    } else {
      router.replace("/(tabs)");
    }
  };

  const handleNext = () => {
    if (step < TOTAL_STEPS - 1) {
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
          {/* Top Bar */}
          <View style={styles.topRow}>
            <View style={styles.brandLockup}>
              <WolfLogo size={26} />
              <Text style={styles.brandText}>SENTINEL</Text>
            </View>
            <Pressable
              onPress={handleFinish}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Skip tutorial"
              style={({ pressed }) => [styles.skipBtn, pressed ? styles.pressed : undefined]}
            >
              <Text style={styles.skipText}>Skip</Text>
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollBody}
          >
            {/* STEP 1: Interactive 360° Wolf */}
            {step === 0 ? (
              <View style={styles.slide}>
                <GlassCard variant="elevated" accentGlow="lime" padding="lg" style={styles.cardFull}>
                  <View style={styles.center}>
                    <InteractiveWolf3D
                      alwaysActive
                      size={180}
                      onPress={() => setWolfNodded(true)}
                      hintText="Drag 360° to spin · Tap to make it nod"
                    />
                    {wolfNodded ? (
                      <View style={styles.successPill}>
                        <Ionicons name="checkmark-circle" size={15} color={colors.lime} />
                        <Text style={styles.successPillText}>Wolf nodded! Ready to protect.</Text>
                      </View>
                    ) : null}
                  </View>
                </GlassCard>

                <Text
                  style={[styles.title, { fontSize: scaleFont(26), lineHeight: scaleFont(32) }]}
                  accessibilityRole="header"
                >
                  Meet your <Text style={styles.orangeAccent}>SENTINEL</Text> shield
                </Text>
                <Text style={styles.subtitle}>
                  Spin the 3D wolf 360° or tap it to nod. SENTINEL spots UPI fraud, romance
                  honey-traps, and sextortion before money or privacy is lost.
                </Text>
              </View>
            ) : null}

            {/* STEP 2: Interactive Scam-Spotting Mini-Challenge */}
            {step === 1 ? (
              <View style={styles.slide}>
                <Text style={styles.eyebrow}>INTERACTIVE CHECK · TRY IT</Text>
                <Text
                  style={[styles.title, { fontSize: scaleFont(25), lineHeight: scaleFont(31) }]}
                  accessibilityRole="header"
                >
                  Spot the <Text style={styles.orangeAccent}>UPI trap</Text>
                </Text>
                <Text style={styles.subtitle}>
                  You receive this message from an OLX buyer. What would you do?
                </Text>

                <GlassCard variant="elevated" accentGlow="orange" padding="md" style={styles.cardFull}>
                  <View style={styles.chatBubble}>
                    <Text style={styles.chatSender}>Unknown Buyer</Text>
                    <Text style={styles.chatText}>
                      &ldquo;I sent ₹8,500 advance. Scan this QR and enter your UPI PIN quickly to
                      receive the money.&rdquo;
                    </Text>
                  </View>

                  <View style={styles.choiceRow}>
                    <PrimaryButton
                      title="Flag as Scam"
                      size="sm"
                      variant={quizChoice === "scam" ? "primary" : "secondary"}
                      onPress={() => {
                        void triggerHaptic("success", hapticsEnabled);
                        setQuizChoice("scam");
                      }}
                      style={styles.choiceBtn}
                    />
                    <PrimaryButton
                      title="Looks Safe"
                      size="sm"
                      variant="secondary"
                      onPress={() => {
                        void triggerHaptic("warning", hapticsEnabled);
                        setQuizChoice("safe");
                      }}
                      style={styles.choiceBtn}
                    />
                  </View>

                  {quizChoice ? (
                    <View style={styles.resultBox}>
                      <RiskBadge level="HIGH" score={92} size="sm" />
                      <Text style={styles.resultTitle}>
                        {quizChoice === "scam"
                          ? "Spot on! Entering a UPI PIN only sends money — never receives it."
                          : "Watch out! You never enter a UPI PIN to receive money."}
                      </Text>
                      <View style={styles.chipRow}>
                        <EvidenceChip label="UPI PIN Trap" tone="danger" />
                        <EvidenceChip label="Urgency" tone="orange" />
                      </View>
                    </View>
                  ) : null}
                </GlassCard>
              </View>
            ) : null}

            {/* STEP 3: Swipe & Guard */}
            {step === 2 ? (
              <View style={styles.slide}>
                <Text style={styles.eyebrow}>EFFORTLESS GESTURES</Text>
                <Text
                  style={[styles.title, { fontSize: scaleFont(25), lineHeight: scaleFont(31) }]}
                  accessibilityRole="header"
                >
                  Swipe, share &amp; <Text style={styles.orangeAccent}>verify</Text>
                </Text>

                <View style={styles.featureList}>
                  <GlassCard padding="md">
                    <View style={styles.featureRow}>
                      <View style={[styles.featureIcon, { backgroundColor: colors.orangeSoft }]}>
                        <Ionicons name="swap-horizontal" size={20} color={colors.orange} />
                      </View>
                      <View style={styles.featureCopy}>
                        <Text style={styles.featureTitle}>Swipe Between Tabs</Text>
                        <Text style={styles.featureDesc}>
                          Swipe left or right anywhere to glide across Home, Analyse, Alerts, Cases,
                          and Settings.
                        </Text>
                      </View>
                    </View>
                  </GlassCard>

                  <GlassCard padding="md">
                    <View style={styles.featureRow}>
                      <View style={[styles.featureIcon, { backgroundColor: colors.limeSoft }]}>
                        <Ionicons name="share-social-outline" size={20} color={colors.lime} />
                      </View>
                      <View style={styles.featureCopy}>
                        <Text style={styles.featureTitle}>Share to Sentinel &amp; OCR</Text>
                        <Text style={styles.featureDesc}>
                          Share suspicious chats or screenshots directly from WhatsApp, Instagram,
                          or Snapchat for instant analysis.
                        </Text>
                      </View>
                    </View>
                  </GlassCard>

                  <GlassCard padding="md">
                    <View style={styles.featureRow}>
                      <View style={[styles.featureIcon, { backgroundColor: colors.dangerSoft }]}>
                        <Ionicons name="shield-checkmark-outline" size={20} color={colors.danger} />
                      </View>
                      <View style={styles.featureCopy}>
                        <Text style={styles.featureTitle}>Pause Before Paying</Text>
                        <Text style={styles.featureDesc}>
                          Check any UPI ID, QR code, or payment link before sending money — plus
                          1-tap 1930 helpline &amp; PDF reports.
                        </Text>
                      </View>
                    </View>
                  </GlassCard>
                </View>
              </View>
            ) : null}

            {/* STEP 4: Privacy & Real Data Only */}
            {step === 3 ? (
              <View style={styles.slide}>
                <Text style={styles.eyebrow}>DPDP ACT 2023 READY</Text>
                <Text
                  style={[styles.title, { fontSize: scaleFont(25), lineHeight: scaleFont(31) }]}
                  accessibilityRole="header"
                >
                  Only <Text style={styles.orangeAccent}>your data</Text>. Locked tight.
                </Text>
                <Text style={styles.subtitle}>
                  SENTINEL starts completely clean with zero fake data. Everything you scan is
                  encrypted on-device, protected by Fingerprint unlock, and exportable as PDF
                  anytime.
                </Text>

                <GlassCard variant="elevated" accentGlow="lime" padding="md" style={styles.cardFull}>
                  <View style={styles.privacyList}>
                    <View style={styles.privacyItem}>
                      <Ionicons name="finger-print-outline" size={18} color={colors.lime} />
                      <Text style={styles.privacyText}>Hardware Fingerprint app lock</Text>
                    </View>
                    <View style={styles.privacyItem}>
                      <Ionicons name="eye-off-outline" size={18} color={colors.orange} />
                      <Text style={styles.privacyText}>Phone numbers &amp; names redacted before AI</Text>
                    </View>
                    <View style={styles.privacyItem}>
                      <Ionicons name="document-text-outline" size={18} color={colors.lime} />
                      <Text style={styles.privacyText}>Export all your data as PDF · 1-tap delete</Text>
                    </View>
                  </View>
                </GlassCard>
              </View>
            ) : null}
          </ScrollView>

          {/* Progress Dots + Navigation Buttons */}
          <View style={styles.footer}>
            <View style={styles.dots}>
              {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
                <View
                  key={i}
                  style={[styles.dot, i === step ? styles.dotActive : undefined]}
                />
              ))}
            </View>

            <View style={styles.navRow}>
              {step > 0 ? (
                <PrimaryButton
                  title="Back"
                  variant="secondary"
                  size="md"
                  onPress={handleBack}
                  style={styles.backBtn}
                />
              ) : null}
              <PrimaryButton
                title={step === TOTAL_STEPS - 1 ? "Start Protecting" : "Next"}
                icon={step === TOTAL_STEPS - 1 ? "shield-checkmark" : "arrow-forward"}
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
    justifyContent: "space-between",
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.md,
  },
  brandLockup: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  brandText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: 3.2,
  },
  skipBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  skipText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "600",
  },
  scrollBody: {
    flexGrow: 1,
    justifyContent: "center",
    paddingVertical: spacing.sm,
  },
  slide: {
    gap: spacing.md,
    alignItems: "center",
  },
  cardFull: {
    width: "100%",
  },
  center: {
    alignItems: "center",
    gap: spacing.sm,
  },
  successPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: colors.limeSoft,
    borderWidth: 1,
    borderColor: colors.limeBorder,
  },
  successPillText: {
    color: colors.mint,
    fontSize: 12,
    fontWeight: "600",
  },
  eyebrow: {
    color: colors.lime,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.4,
    alignSelf: "flex-start",
  },
  title: {
    color: colors.text,
    fontWeight: "700",
    letterSpacing: -0.4,
    textAlign: "center",
  },
  orangeAccent: {
    color: colors.orange,
  },
  subtitle: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 20,
    textAlign: "center",
    paddingHorizontal: spacing.xs,
  },
  chatBubble: {
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: "rgba(12, 9, 7, 0.62)",
    borderWidth: 1,
    borderColor: colors.border,
    gap: 4,
  },
  chatSender: {
    color: colors.orange,
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  chatText: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 19,
  },
  choiceRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  choiceBtn: {
    flex: 1,
  },
  resultBox: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.sm,
  },
  resultTitle: {
    color: colors.text,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: "600",
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  featureList: {
    width: "100%",
    gap: spacing.sm + 2,
  },
  featureRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  featureIcon: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  featureCopy: {
    flex: 1,
    gap: 2,
  },
  featureTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
  },
  featureDesc: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
  },
  privacyList: {
    gap: spacing.md,
  },
  privacyItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm + 2,
  },
  privacyText: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  footer: {
    gap: spacing.md,
    paddingTop: spacing.sm,
  },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    gap: spacing.xs + 2,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: radii.pill,
    backgroundColor: "rgba(255, 255, 255, 0.22)",
  },
  dotActive: {
    width: 22,
    backgroundColor: colors.orange,
  },
  navRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  backBtn: {
    minWidth: 96,
  },
  nextBtn: {
    flex: 1,
  },
  pressed: {
    opacity: 0.78,
  },
});
