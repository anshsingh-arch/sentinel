import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { AppState, Platform, StyleSheet, Text, View } from "react-native";
import { WolfLogo } from "@/components/brand/WolfLogo";
import { GlassCard } from "@/components/ui/GlassCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useApp } from "@/context/AppContext";
import { authenticateBiometric, checkBiometricCapability } from "@/services/biometrics";
import { colors, radii, spacing } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

/**
 * Full-screen biometric app lock overlay protecting stored cases & reports
 * on launch and whenever the app resumes from background.
 */
export function BiometricLockOverlay() {
  const { biometricLockEnabled, hapticsEnabled } = useApp();
  const [locked, setLocked] = useState<boolean>(
    Platform.OS !== "web" && biometricLockEnabled,
  );
  const [label, setLabel] = useState<string>("Biometric Lock");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [prompting, setPrompting] = useState<boolean>(false);
  const appStateRef = useRef<string | null | undefined>(AppState.currentState);

  useEffect(() => {
    if (!biometricLockEnabled || Platform.OS === "web") {
      setLocked(false);
      return;
    }
    void checkBiometricCapability().then((cap) => {
      setLabel(cap.label);
    });
  }, [biometricLockEnabled]);

  useEffect(() => {
    if (!biometricLockEnabled || Platform.OS === "web") {
      return;
    }
    const sub = AppState.addEventListener("change", (nextState) => {
      if (
        (appStateRef.current === "background" || appStateRef.current === "inactive") &&
        nextState === "active"
      ) {
        setLocked(true);
        setErrorMsg(null);
      }
      appStateRef.current = nextState;
    });
    return () => sub.remove();
  }, [biometricLockEnabled]);

  const handleUnlock = async () => {
    setPrompting(true);
    setErrorMsg(null);
    const res = await authenticateBiometric(`Unlock SENTINEL with ${label}`);
    setPrompting(false);
    if (res.success) {
      void triggerHaptic("success", hapticsEnabled);
      setLocked(false);
    } else {
      void triggerHaptic("warning", hapticsEnabled);
      setErrorMsg(res.error ?? "Authentication failed.");
    }
  };

  if (!locked) {
    return null;
  }

  return (
    <View style={styles.overlay} accessible accessibilityRole="alert">
      <GlassCard variant="elevated" accentGlow="orange" padding="lg" style={styles.card}>
        <View style={styles.content}>
          <View style={styles.iconRing}>
            <WolfLogo size={48} />
          </View>
          <Text style={styles.title}>SENTINEL is Locked</Text>
          <Text style={styles.subtitle}>
            Verify with {label} to access your encrypted threat reports and alerts.
          </Text>
          {errorMsg ? (
            <View style={styles.errorRow}>
              <Ionicons name="alert-circle-outline" size={15} color={colors.danger} />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}
          <PrimaryButton
            title={`Unlock with ${label}`}
            icon="finger-print-outline"
            size="lg"
            fullWidth
            loading={prompting}
            onPress={() => void handleUnlock()}
          />
        </View>
      </GlassCard>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 998,
    backgroundColor: "rgba(12, 9, 7, 0.96)",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  card: {
    width: "100%",
    maxWidth: 380,
  },
  content: {
    alignItems: "center",
    gap: spacing.md,
  },
  iconRing: {
    width: 84,
    height: 84,
    borderRadius: radii.pill,
    backgroundColor: colors.limeSoft,
    borderWidth: 1,
    borderColor: colors.limeBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    color: colors.text,
    fontSize: 21,
    fontWeight: "700",
  },
  subtitle: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
  },
  errorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  errorText: {
    color: colors.danger,
    fontSize: 12,
  },
});
