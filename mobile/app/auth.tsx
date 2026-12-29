import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Animated,
  type LayoutChangeEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FloatingThreadCanvas } from "@/components/brand/FloatingThreadCanvas";
import { WolfLogo } from "@/components/brand/WolfLogo";
import { GlassCard } from "@/components/ui/GlassCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useApp } from "@/context/AppContext";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import {
  sendPhoneOtp,
  signInWithEmail,
  signUpWithEmail,
  verifyPhoneOtp,
} from "@/services/supabaseAuth";
import { useResponsive } from "@/theme/responsive";
import { colors, radii, spacing } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

type AuthMethod = "email" | "phone";

/**
 * First-launch standalone Sign In screen modeled after the SENTINEL website's
 * `/login` page with the floating warm-orange + olive-lime thread and liquid-glass card.
 */
export default function AuthScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { horizontalPadding, contentMaxWidth, scaleFont } = useResponsive();
  const { consent, setAuthSession, hapticsEnabled } = useApp();
  const { reducedMotion } = useReducedMotion();

  const [method, setMethod] = useState<AuthMethod>("email");
  const [isRegister, setIsRegister] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);

  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "error" | "info"; text: string } | null>(null);

  // Smooth elastic liquid-glass pill for the Email / Phone (+91 OTP) toggle
  const [segWidth, setSegWidth] = useState(0);
  const segPillX = useRef(new Animated.Value(0)).current;
  const hasSegMeasuredRef = useRef(false);

  const handleSegLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - segWidth) > 0.5) setSegWidth(w);
  };

  useEffect(() => {
    if (segWidth <= 0) return;
    const slotW = (segWidth - 8) / 2;
    const targetX = method === "email" ? 0 : slotW;
    if (reducedMotion || !hasSegMeasuredRef.current) {
      hasSegMeasuredRef.current = true;
      segPillX.setValue(targetX);
      return;
    }
    Animated.spring(segPillX, {
      toValue: targetX,
      stiffness: 260,
      damping: 28,
      mass: 0.85,
      useNativeDriver: true,
    }).start();
  }, [method, reducedMotion, segPillX, segWidth]);

  const routeAfterAuth = () => {
    if (!consent.accepted) {
      router.replace("/consent");
    } else {
      router.replace("/(tabs)");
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
        routeAfterAuth();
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
          routeAfterAuth();
        } else {
          void triggerHaptic("warning", hapticsEnabled);
          setFeedback({ tone: "error", text: res.message ?? "Invalid OTP." });
        }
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
    routeAfterAuth();
  };

  const webGlassHeader =
    Platform.OS === "web"
      ? ({
          backdropFilter: "blur(18px) saturate(170%)",
          WebkitBackdropFilter: "blur(18px) saturate(170%)",
        } as Record<string, string>)
      : undefined;

  const webNoOutline =
    Platform.OS === "web" ? ({ outlineStyle: "none" } as Record<string, string>) : undefined;

  return (
    <View style={styles.root}>
      {/* Website-matching 72-strand warm-orange & olive-lime floating thread */}
      <FloatingThreadCanvas />

      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scroll,
          {
            paddingTop: Math.max(insets.top, 14) + spacing.sm,
            paddingBottom: Math.max(insets.bottom, 16) + spacing.xxl,
            paddingHorizontal: horizontalPadding,
          },
        ]}
      >
        <View style={[styles.container, { maxWidth: Math.min(contentMaxWidth, 460) }]}>
          {/* Minimal standalone top bar matching website /login */}
          <View style={[styles.topBar, webGlassHeader]}>
            <View style={styles.brandRow}>
              <WolfLogo size={28} strokeColor={colors.lime} />
              <Text style={styles.brandWordmark}>SENTINEL</Text>
            </View>
            <Pressable
              onPress={() => {
                void triggerHaptic("selection", hapticsEnabled);
                setMethod("email");
                setIsRegister((v) => !v);
                setFeedback(null);
              }}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.topActionBtn,
                webNoOutline,
                pressed ? styles.pressed : undefined,
              ]}
            >
              <Text style={styles.topActionText}>
                {isRegister ? "Sign In" : "Create Account"}
              </Text>
            </Pressable>
          </View>

          {/* Standalone Liquid-Glass Sign In Card */}
          <View style={styles.cardWrap}>
            <GlassCard variant="elevated" accentGlow="orange" padding="lg">
              <View style={styles.eyebrowRow}>
                <WolfLogo size={24} strokeColor={colors.lime} />
                <Text style={styles.eyebrow}>SECURE SIGN IN</Text>
              </View>

              <Text
                style={[styles.heading, { fontSize: scaleFont(26), lineHeight: scaleFont(33) }]}
                accessibilityRole="header"
              >
                {isRegister ? "Create your " : "Sign in to "}
                <Text style={styles.serifAccent}>SENTINEL</Text>
              </Text>
              <Text style={styles.subtitle}>
                Access your protected conversation scanner, timelines, and scan history.
              </Text>

              {/* Liquid-Glass Segmented Toggle (Email / Phone OTP) */}
              <View style={styles.segTrack} onLayout={handleSegLayout} accessibilityRole="tablist">
                {segWidth > 0 ? (
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      styles.segPill,
                      {
                        width: (segWidth - 8) / 2,
                        transform: [{ translateX: segPillX }],
                      },
                    ]}
                  >
                    <LinearGradient
                      colors={[
                        "rgba(255, 255, 255, 0.28)",
                        "rgba(255, 255, 255, 0.06)",
                        "rgba(255, 140, 66, 0.24)",
                      ]}
                      locations={[0, 0.5, 1]}
                      start={{ x: 0.5, y: 0 }}
                      end={{ x: 0.5, y: 1 }}
                      style={styles.fill}
                    />
                  </Animated.View>
                ) : null}

                <Pressable
                  onPress={() => {
                    void triggerHaptic("selection", hapticsEnabled);
                    setMethod("email");
                    setFeedback(null);
                  }}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: method === "email" }}
                  style={[styles.segBtn, webNoOutline]}
                >
                  <Ionicons
                    name="mail-outline"
                    size={15}
                    color={method === "email" ? colors.orange : colors.muted}
                  />
                  <Text style={[styles.segText, method === "email" ? styles.segTextActive : undefined]}>
                    Email
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    void triggerHaptic("selection", hapticsEnabled);
                    setMethod("phone");
                    setFeedback(null);
                  }}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: method === "phone" }}
                  style={[styles.segBtn, webNoOutline]}
                >
                  <Ionicons
                    name="call-outline"
                    size={15}
                    color={method === "phone" ? colors.orange : colors.muted}
                  />
                  <Text style={[styles.segText, method === "phone" ? styles.segTextActive : undefined]}>
                    Phone (+91 OTP)
                  </Text>
                </Pressable>
              </View>

              {method === "email" ? (
                <View style={styles.form}>
                  <Text style={styles.label}>Email</Text>
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    placeholder="you@example.com"
                    placeholderTextColor={colors.subtle}
                    style={[styles.input, webNoOutline]}
                    accessibilityLabel="Email address"
                  />

                  <Text style={styles.label}>Password</Text>
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry
                    placeholder="Minimum 6 characters"
                    placeholderTextColor={colors.subtle}
                    style={[styles.input, webNoOutline]}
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
                    style={styles.submitBtn}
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
                    <Text style={styles.switchAuthMuted}>
                      {isRegister ? "Already have an account? " : "New to SENTINEL? "}
                      <Text style={styles.switchAuthLime}>
                        {isRegister ? "Sign In" : "Create an account"}
                      </Text>
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.form}>
                  <Text style={styles.label}>Indian Mobile Number</Text>
                  <TextInput
                    value={phone}
                    onChangeText={setPhone}
                    keyboardType="phone-pad"
                    placeholder="+91 98765 43210"
                    placeholderTextColor={colors.subtle}
                    style={[styles.input, webNoOutline]}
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
                        style={[styles.input, webNoOutline]}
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
                    style={styles.submitBtn}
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
          </View>

          <PrimaryButton
            title="Continue in Private Local Mode"
            variant="secondary"
            icon="lock-closed-outline"
            fullWidth
            onPress={handleLocalPrivate}
            accessibilityHint="Uses encrypted on-device storage without signing into an account"
          />

          <View style={styles.footerLinks}>
            <Pressable
              onPress={() => router.push("/privacy-policy")}
              hitSlop={8}
              accessibilityRole="link"
            >
              <Text style={styles.footerText}>Privacy Policy · DPDP Act 2023</Text>
            </Pressable>
            <Text style={styles.footerDot}>•</Text>
            <Pressable
              onPress={() => router.push("/onboarding")}
              hitSlop={8}
              accessibilityRole="link"
            >
              <Text style={styles.footerText}>How SENTINEL Works</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  scroll: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "space-between",
  },
  container: {
    width: "100%",
    flexGrow: 1,
    justifyContent: "center",
    gap: spacing.lg,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: "rgba(18, 13, 11, 0.62)",
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  brandWordmark: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: 3.2,
  },
  topActionBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.24)",
    backgroundColor: "rgba(255, 255, 255, 0.08)",
  },
  topActionText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "600",
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.96 }],
  },
  cardWrap: {
    width: "100%",
  },
  eyebrowRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  eyebrow: {
    color: colors.lime,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.8,
  },
  heading: {
    color: colors.text,
    fontWeight: "700",
    marginBottom: spacing.xs,
  },
  serifAccent: {
    color: colors.orange,
    fontStyle: "italic",
    fontWeight: "700",
  },
  subtitle: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
    marginBottom: spacing.md,
  },
  segTrack: {
    flexDirection: "row",
    position: "relative",
    backgroundColor: "rgba(12, 9, 7, 0.56)",
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 4,
    marginBottom: spacing.md,
  },
  segPill: {
    position: "absolute",
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: radii.pill,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.3)",
  },
  fill: {
    flex: 1,
  },
  segBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: radii.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    zIndex: 1,
  },
  segText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "600",
  },
  segTextActive: {
    color: colors.orange,
    fontWeight: "700",
  },
  form: {
    gap: spacing.xs + 2,
  },
  label: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "600",
    marginTop: spacing.xs,
  },
  input: {
    minHeight: 46,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: "rgba(0, 0, 0, 0.42)",
    color: colors.text,
    paddingHorizontal: spacing.md,
    fontSize: 14,
    marginBottom: spacing.xs,
  },
  submitBtn: {
    marginTop: spacing.sm,
  },
  switchAuthMode: {
    alignItems: "center",
    paddingTop: spacing.sm,
  },
  switchAuthMuted: {
    color: colors.muted,
    fontSize: 12,
  },
  switchAuthLime: {
    color: colors.lime,
    fontWeight: "700",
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
  footerLinks: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  footerText: {
    color: colors.muted,
    fontSize: 12,
    textDecorationLine: "underline",
  },
  footerDot: {
    color: colors.subtle,
    fontSize: 12,
  },
});
