import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WolfLogo } from "@/components/brand/WolfLogo";
import { AmbientBackground } from "@/components/layout/AmbientBackground";
import { GlassCard } from "@/components/ui/GlassCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useApp } from "@/context/AppContext";
import {
  sendPhoneOtp,
  signInWithEmail,
  signUpWithEmail,
  verifyPhoneOtp,
} from "@/services/supabaseAuth";
import { useResponsive } from "@/theme/responsive";
import { colors, radii, spacing } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

type AuthMethod = "phone" | "email";

export default function AuthScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { horizontalPadding, contentMaxWidth, scaleFont } = useResponsive();
  const { setAuthSession, hapticsEnabled } = useApp();

  const [method, setMethod] = useState<AuthMethod>("phone");
  const [isRegister, setIsRegister] = useState(false);

  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "error" | "info"; text: string } | null>(null);

  const handlePhoneAction = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      if (!otpSent) {
        const res = await sendPhoneOtp(phone);
        if (res.ok) {
          void triggerHaptic("success", hapticsEnabled);
          setOtpSent(true);
          setFeedback({ tone: "info", text: res.message ?? "OTP sent." });
        } else {
          void triggerHaptic("warning", hapticsEnabled);
          setFeedback({ tone: "error", text: res.message ?? "Could not send OTP." });
        }
      } else {
        const res = await verifyPhoneOtp(phone, otp);
        if (res.ok && res.accessToken) {
          void triggerHaptic("success", hapticsEnabled);
          setAuthSession({
            mode: "supabase",
            userId: res.userId ?? null,
            identifier: res.identifier ?? phone,
            accessToken: res.accessToken,
          });
          router.replace("/(tabs)");
        } else {
          void triggerHaptic("warning", hapticsEnabled);
          setFeedback({ tone: "error", text: res.message ?? "Invalid OTP." });
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAction = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const res = isRegister
        ? await signUpWithEmail(email, password)
        : await signInWithEmail(email, password);
      if (res.ok && res.accessToken) {
        void triggerHaptic("success", hapticsEnabled);
        setAuthSession({
          mode: "supabase",
          userId: res.userId ?? null,
          identifier: res.identifier ?? email,
          accessToken: res.accessToken,
        });
        router.replace("/(tabs)");
      } else if (res.ok) {
        void triggerHaptic("success", hapticsEnabled);
        setFeedback({ tone: "info", text: res.message ?? "Account created." });
      } else {
        void triggerHaptic("warning", hapticsEnabled);
        setFeedback({ tone: "error", text: res.message ?? "Authentication failed." });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLocalPrivate = () => {
    void triggerHaptic("selection", hapticsEnabled);
    setAuthSession({
      mode: "local_private",
      userId: null,
      identifier: "Private Local Mode",
      accessToken: null,
    });
    router.replace("/(tabs)");
  };

  return (
    <AmbientBackground>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scroll,
          {
            paddingTop: Math.max(insets.top, 12) + spacing.xl,
            paddingBottom: Math.max(insets.bottom, 16) + spacing.xxl,
            paddingHorizontal: horizontalPadding,
          },
        ]}
      >
        <View style={[styles.container, { maxWidth: contentMaxWidth }]}>
          <View style={styles.logoHeader}>
            <View style={styles.logoRing}>
              <WolfLogo size={42} />
            </View>
            <Text style={styles.wordmark}>SENTINEL</Text>
            <Text
              style={[styles.title, { fontSize: scaleFont(24), lineHeight: scaleFont(30) }]}
              accessibilityRole="header"
            >
              Sign in securely
            </Text>
            <Text style={styles.subtitle}>
              Tokens stay encrypted in OS Keychain / Keystore. No AI keys are stored on your phone.
            </Text>
          </View>

          <View style={styles.tabs} accessibilityRole="tablist">
            <Pressable
              onPress={() => {
                void triggerHaptic("selection", hapticsEnabled);
                setMethod("phone");
                setFeedback(null);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: method === "phone" }}
              style={[styles.tabBtn, method === "phone" ? styles.tabActive : undefined]}
            >
              <Ionicons
                name="call-outline"
                size={16}
                color={method === "phone" ? colors.orange : colors.muted}
              />
              <Text style={[styles.tabText, method === "phone" ? styles.tabTextActive : undefined]}>
                Phone (+91 OTP)
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                void triggerHaptic("selection", hapticsEnabled);
                setMethod("email");
                setFeedback(null);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: method === "email" }}
              style={[styles.tabBtn, method === "email" ? styles.tabActive : undefined]}
            >
              <Ionicons
                name="mail-outline"
                size={16}
                color={method === "email" ? colors.orange : colors.muted}
              />
              <Text style={[styles.tabText, method === "email" ? styles.tabTextActive : undefined]}>
                Email
              </Text>
            </Pressable>
          </View>

          <GlassCard variant="elevated" accentGlow="orange" padding="lg">
            {method === "phone" ? (
              <View style={styles.form}>
                <Text style={styles.label}>Indian Mobile Number</Text>
                <TextInput
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                  placeholder="+91 98765 43210"
                  placeholderTextColor={colors.subtle}
                  style={styles.input}
                  editable={!otpSent}
                  accessibilityLabel="Mobile phone number"
                />

                {otpSent ? (
                  <>
                    <Text style={styles.label}>6-Digit OTP Code</Text>
                    <TextInput
                      value={otp}
                      onChangeText={setOtp}
                      keyboardType="number-pad"
                      maxLength={6}
                      placeholder="123456"
                      placeholderTextColor={colors.subtle}
                      style={styles.input}
                      accessibilityLabel="One-time password code"
                    />
                  </>
                ) : null}

                <PrimaryButton
                  title={otpSent ? "Verify OTP & Sign In" : "Send OTP"}
                  icon="shield-checkmark"
                  size="lg"
                  fullWidth
                  loading={loading}
                  disabled={otpSent ? otp.trim().length < 4 : phone.replace(/\D/g, "").length < 10}
                  onPress={() => void handlePhoneAction()}
                />

                {otpSent ? (
                  <PrimaryButton
                    title="Change phone number"
                    variant="ghost"
                    onPress={() => {
                      setOtpSent(false);
                      setOtp("");
                      setFeedback(null);
                    }}
                  />
                ) : null}
              </View>
            ) : (
              <View style={styles.form}>
                <Text style={styles.label}>Email Address</Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder="you@example.com"
                  placeholderTextColor={colors.subtle}
                  style={styles.input}
                  accessibilityLabel="Email address"
                />

                <Text style={styles.label}>Password</Text>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  placeholder="Minimum 6 characters"
                  placeholderTextColor={colors.subtle}
                  style={styles.input}
                  accessibilityLabel="Password"
                />

                <PrimaryButton
                  title={isRegister ? "Create Account" : "Sign In"}
                  icon={isRegister ? "person-add-outline" : "log-in-outline"}
                  size="lg"
                  fullWidth
                  loading={loading}
                  disabled={!email.includes("@") || password.length < 6}
                  onPress={() => void handleEmailAction()}
                />

                <Pressable
                  onPress={() => {
                    setIsRegister((v) => !v);
                    setFeedback(null);
                  }}
                  hitSlop={8}
                  style={styles.switchAuthMode}
                  accessibilityRole="button"
                >
                  <Text style={styles.switchAuthText}>
                    {isRegister
                      ? "Already have an account? Sign In"
                      : "New to SENTINEL? Create an account"}
                  </Text>
                </Pressable>
              </View>
            )}

            {feedback ? (
              <View
                style={[
                  styles.feedbackBox,
                  feedback.tone === "error" ? styles.feedbackErr : styles.feedbackInfo,
                ]}
                accessibilityRole="alert"
              >
                <Ionicons
                  name={
                    feedback.tone === "error" ? "alert-circle-outline" : "information-circle-outline"
                  }
                  size={16}
                  color={feedback.tone === "error" ? colors.danger : colors.lime}
                />
                <Text
                  style={[
                    styles.feedbackText,
                    { color: feedback.tone === "error" ? colors.danger : colors.mint },
                  ]}
                >
                  {feedback.text}
                </Text>
              </View>
            ) : null}
          </GlassCard>

          <PrimaryButton
            title="Continue in Private Local Mode"
            variant="secondary"
            icon="lock-closed-outline"
            fullWidth
            onPress={handleLocalPrivate}
            accessibilityHint="Uses encrypted on-device storage without signing into an account"
          />

          <Pressable
            onPress={() => router.push("/privacy-policy")}
            hitSlop={8}
            accessibilityRole="link"
            style={styles.policyLink}
          >
            <Text style={styles.policyText}>Privacy Policy · DPDP Act 2023</Text>
          </Pressable>
        </View>
      </ScrollView>
    </AmbientBackground>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  container: {
    width: "100%",
    gap: spacing.lg,
  },
  logoHeader: {
    alignItems: "center",
    gap: spacing.xs,
  },
  logoRing: {
    width: 72,
    height: 72,
    borderRadius: radii.pill,
    backgroundColor: colors.limeSoft,
    borderWidth: 1,
    borderColor: colors.limeBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  wordmark: {
    color: colors.lime,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 3,
  },
  title: {
    color: colors.text,
    fontWeight: "700",
    textAlign: "center",
  },
  subtitle: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
    maxWidth: 320,
  },
  tabs: {
    flexDirection: "row",
    backgroundColor: "rgba(255, 255, 255, 0.04)",
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 4,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: radii.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  tabActive: {
    backgroundColor: colors.orangeSoft,
    borderWidth: 1,
    borderColor: colors.orangeBorder,
  },
  tabText: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: "600",
  },
  tabTextActive: {
    color: colors.orange,
    fontWeight: "700",
  },
  form: {
    gap: spacing.sm,
  },
  label: {
    color: colors.mint,
    fontSize: 12,
    fontWeight: "600",
    marginTop: spacing.xs,
  },
  input: {
    minHeight: 48,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: "rgba(12, 9, 7, 0.65)",
    color: colors.text,
    paddingHorizontal: spacing.md,
    fontSize: 15,
    marginBottom: spacing.xs,
  },
  switchAuthMode: {
    alignItems: "center",
    paddingVertical: spacing.xs,
  },
  switchAuthText: {
    color: colors.lime,
    fontSize: 13,
    fontWeight: "600",
  },
  feedbackBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  feedbackErr: {
    backgroundColor: colors.dangerSoft,
    borderColor: colors.dangerBorder,
  },
  feedbackInfo: {
    backgroundColor: colors.limeSoft,
    borderColor: colors.limeBorder,
  },
  feedbackText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
  },
  policyLink: {
    alignItems: "center",
  },
  policyText: {
    color: colors.muted,
    fontSize: 12,
    textDecorationLine: "underline",
  },
});
