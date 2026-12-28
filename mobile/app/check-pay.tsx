import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AmbientBackground } from "@/components/layout/AmbientBackground";
import { FalseAlarmFeedbackBar } from "@/components/security/FalseAlarmFeedbackBar";
import { PauseBeforePayingModal } from "@/components/security/PauseBeforePayingModal";
import { EvidenceChip } from "@/components/ui/EvidenceChip";
import { GlassCard } from "@/components/ui/GlassCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { useApp } from "@/context/AppContext";
import {
  checkBeforeYouPay,
  type FinancialRiskAssessment,
} from "@/services/financialRisk";
import { useResponsive } from "@/theme/responsive";
import { colors, radii, spacing } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

const SAMPLES = [
  {
    id: "refund-upi",
    label: "Fake Refund UPI",
    upiId: "sbi.refund.desk@ybl",
    link: "",
    amount: "8500",
    note: "Asked me to scan QR code and enter UPI PIN to receive cashback within 5 minutes",
  },
  {
    id: "kyc-link",
    label: "KYC Short Link",
    upiId: "",
    link: "https://bit.ly/sbi-kyc-verify-now",
    amount: "15000",
    note: "Account will be blocked tonight, urgent payment verification",
  },
  {
    id: "dinner-split",
    label: "Benign Dinner Split",
    upiId: "riya.sharma@okaxis",
    link: "",
    amount: "450",
    note: "Let's split the dinner bill whenever you're free",
  },
] as const;

export default function CheckBeforeYouPayScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { horizontalPadding, contentMaxWidth, scaleFont } = useResponsive();
  const { hapticsEnabled } = useApp();

  const [upiId, setUpiId] = useState("");
  const [link, setLink] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [result, setResult] = useState<FinancialRiskAssessment | null>(null);
  const [showInterstitial, setShowInterstitial] = useState(false);

  const canCheck = Boolean(upiId.trim() || link.trim() || amount.trim() || note.trim());

  const handleCheck = () => {
    if (!canCheck) return;
    const assessment = checkBeforeYouPay({ upiId, link, amount, note });
    setResult(assessment);
    if (assessment.shouldPauseInterstitial) {
      void triggerHaptic("warning", hapticsEnabled);
      setShowInterstitial(true);
    } else {
      void triggerHaptic(assessment.riskLevel === "LOW" ? "success" : "selection", hapticsEnabled);
    }
  };

  const applySample = (sample: (typeof SAMPLES)[number]) => {
    void triggerHaptic("selection", hapticsEnabled);
    setUpiId(sample.upiId);
    setLink(sample.link);
    setAmount(sample.amount);
    setNote(sample.note);
    setResult(null);
  };

  return (
    <AmbientBackground>
      <ScrollView
        keyboardShouldPersistTaps="handled"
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
            <EvidenceChip label="UPI Guard" tone="lime" icon="shield-checkmark-outline" />
          </View>

          <View style={styles.head}>
            <Text style={styles.eyebrow}>PRE-PAYMENT CHECK</Text>
            <Text
              style={[styles.title, { fontSize: scaleFont(26), lineHeight: scaleFont(32) }]}
              accessibilityRole="header"
            >
              Check before <Text style={styles.orangeText}>you pay.</Text>
            </Text>
            <Text style={styles.subtitle}>
              Paste a UPI ID, payment link/QR text, or amount to catch refund traps, urgency
              pressure, and suspicious handles before transferring money.
            </Text>
          </View>

          <View style={styles.chipRow}>
            {SAMPLES.map((s) => (
              <EvidenceChip
                key={s.id}
                label={s.label}
                onPress={() => applySample(s)}
              />
            ))}
          </View>

          <GlassCard padding="md">
            <View style={styles.form}>
              <Text style={styles.label}>UPI ID (optional)</Text>
              <TextInput
                value={upiId}
                onChangeText={(t) => {
                  setUpiId(t);
                  setResult(null);
                }}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="e.g. name@okaxis or refund.desk@ybl"
                placeholderTextColor={colors.subtle}
                style={styles.input}
                accessibilityLabel="UPI ID to check"
              />

              <Text style={styles.label}>Payment Link or QR Text (optional)</Text>
              <TextInput
                value={link}
                onChangeText={(t) => {
                  setLink(t);
                  setResult(null);
                }}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="e.g. upi://pay?pa=... or https://bit.ly/..."
                placeholderTextColor={colors.subtle}
                style={styles.input}
                accessibilityLabel="Payment link or QR code text"
              />

              <Text style={styles.label}>Amount in ₹ (optional)</Text>
              <TextInput
                value={amount}
                onChangeText={(t) => {
                  setAmount(t);
                  setResult(null);
                }}
                keyboardType="numeric"
                placeholder="e.g. 5000"
                placeholderTextColor={colors.subtle}
                style={styles.input}
                accessibilityLabel="Amount in Indian rupees"
              />

              <Text style={styles.label}>Context / What did they ask? (optional)</Text>
              <TextInput
                value={note}
                onChangeText={(t) => {
                  setNote(t);
                  setResult(null);
                }}
                multiline
                textAlignVertical="top"
                placeholder="e.g. Asked me to enter PIN to receive refund, or split dinner..."
                placeholderTextColor={colors.subtle}
                style={styles.textArea}
                accessibilityLabel="Payment context message"
              />

              <PrimaryButton
                title="Check Payment Safety"
                icon="shield-checkmark"
                size="lg"
                fullWidth
                disabled={!canCheck}
                onPress={handleCheck}
              />
            </View>
          </GlassCard>

          {result ? (
            <GlassCard
              variant="elevated"
              accentGlow={
                result.riskLevel === "HIGH"
                  ? "danger"
                  : result.riskLevel === "MEDIUM"
                    ? "orange"
                    : "lime"
              }
              padding="lg"
            >
              <View style={styles.resultTop}>
                <RiskBadge level={result.riskLevel} score={result.score} size="lg" />
                <EvidenceChip
                  label={result.confidenceLabel}
                  tone={result.confidenceLabel === "High Confidence" ? "lime" : "neutral"}
                />
                {result.shouldPauseInterstitial ? (
                  <PrimaryButton
                    title="Open Pause Screen"
                    variant="secondary"
                    icon="hand-left-outline"
                    onPress={() => setShowInterstitial(true)}
                  />
                ) : null}
              </View>

              {result.reasons.length === 0 ? (
                <Text style={styles.okText}>
                  No financial scam triggers detected in the provided fields. Always confirm the
                  recipient name inside your UPI app before entering your PIN.
                </Text>
              ) : (
                <View style={styles.reasonsList}>
                  {result.reasons.map((r) => (
                    <View key={r.id} style={styles.reasonRow}>
                      <Ionicons
                        name={r.severity === "high" ? "warning" : "alert-circle"}
                        size={16}
                        color={r.severity === "high" ? colors.danger : colors.orange}
                      />
                      <View style={styles.reasonCopy}>
                        <Text style={styles.reasonLabel}>{r.label}</Text>
                        <Text style={styles.reasonDetail}>{r.detail}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              )}

              <Text style={styles.uncertainty}>{result.disclaimer}</Text>

              <View style={styles.feedbackWrap}>
                <FalseAlarmFeedbackBar
                  targetId={`pay-check-${upiId || link || amount || "note"}`}
                  targetType="payment_check"
                  category="Financial Fraud"
                  score={result.score}
                />
              </View>
            </GlassCard>
          ) : null}
        </View>
      </ScrollView>

      <PauseBeforePayingModal
        visible={showInterstitial}
        assessment={result}
        targetId={`pay-interstitial-${upiId || link || amount || "check"}`}
        onIgnore={() => setShowInterstitial(false)}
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
  head: {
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
  },
  orangeText: {
    color: colors.orange,
  },
  subtitle: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs + 2,
  },
  form: {
    gap: spacing.xs + 2,
  },
  label: {
    color: colors.mint,
    fontSize: 12,
    fontWeight: "600",
    marginTop: spacing.xs,
  },
  input: {
    minHeight: 46,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: "rgba(12, 9, 7, 0.65)",
    color: colors.text,
    paddingHorizontal: spacing.md,
    fontSize: 14,
  },
  textArea: {
    minHeight: 84,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: "rgba(12, 9, 7, 0.65)",
    color: colors.text,
    padding: spacing.md,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: spacing.sm,
  },
  resultTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  okText: {
    color: colors.mint,
    fontSize: 13,
    lineHeight: 19,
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
  uncertainty: {
    color: colors.subtle,
    fontSize: 11,
    lineHeight: 16,
    marginTop: spacing.md,
  },
  feedbackWrap: {
    marginTop: spacing.md,
  },
});
