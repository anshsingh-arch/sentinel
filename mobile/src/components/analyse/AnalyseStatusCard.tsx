import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { WolfLogo } from "@/components/brand/WolfLogo";
import { GlassCard } from "@/components/ui/GlassCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { colors, radii, spacing } from "@/theme/tokens";

export interface AnalyseStatusCardProps {
  mode: "loading" | "error" | "offline";
  title?: string;
  message?: string;
  onRetry?: () => void;
  onCancel?: () => void;
  onOfflineFallback?: () => void;
  checkingNetwork?: boolean;
}

/**
 * Accessible status cards for the Analyse flow's Loading, Error, and Offline states.
 */
export function AnalyseStatusCard({
  mode,
  title,
  message,
  onRetry,
  onCancel,
  onOfflineFallback,
  checkingNetwork = false,
}: AnalyseStatusCardProps) {
  const { reducedMotion } = useReducedMotion();
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (mode !== "loading") {
      setElapsedSec(0);
      return;
    }
    const started = Date.now();
    const timer = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [mode]);

  if (mode === "loading") {
    const stageCopy =
      elapsedSec >= 5
        ? "Waking up cloud server — free tier cold start can take up to 50s…"
        : elapsedSec >= 2
          ? "Checking tactics, quoting evidence & building timeline…"
          : "Redacting sensitive info & running threat checks…";

    return (
      <GlassCard variant="elevated" accentGlow="lime" padding="lg">
        <View
          style={styles.center}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`Analysing conversation. ${stageCopy}`}
          accessibilityLiveRegion="polite"
        >
          <View style={styles.logoCircle}>
            <WolfLogo size={38} />
          </View>
          {reducedMotion ? null : <ActivityIndicator size="small" color={colors.orange} />}
          <Text style={styles.title}>Analysing Conversation…</Text>
          <Text style={styles.body}>{stageCopy}</Text>
          {onCancel ? (
            <PrimaryButton
              title="Cancel"
              variant="ghost"
              onPress={onCancel}
              style={styles.btnSpacing}
            />
          ) : null}
        </View>
      </GlassCard>
    );
  }

  if (mode === "offline") {
    return (
      <GlassCard variant="elevated" accentGlow="orange" padding="lg">
        <View style={styles.center} accessible accessibilityRole="alert">
          <View style={[styles.iconCircle, { backgroundColor: colors.orangeSoft, borderColor: colors.orangeBorder }]}>
            <Ionicons name="cloud-offline-outline" size={26} color={colors.orange} />
          </View>
          <Text style={styles.title}>{title ?? "You’re Offline"}</Text>
          <Text style={styles.body}>
            {message ??
              "No internet connection detected. Connect to run full backend AI & evidence analysis, or use a quick local preview below."}
          </Text>
          <View style={styles.actionRow}>
            {onRetry ? (
              <PrimaryButton
                title="Check Connection"
                icon="refresh"
                variant="secondary"
                loading={checkingNetwork}
                onPress={onRetry}
                style={styles.flexBtn}
              />
            ) : null}
            {onOfflineFallback ? (
              <PrimaryButton
                title="Offline Preview"
                icon="flash-outline"
                onPress={onOfflineFallback}
                style={styles.flexBtn}
              />
            ) : null}
          </View>
        </View>
      </GlassCard>
    );
  }

  return (
    <GlassCard variant="elevated" accentGlow="danger" padding="lg">
      <View style={styles.center} accessible accessibilityRole="alert">
        <View style={[styles.iconCircle, { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder }]}>
          <Ionicons name="warning-outline" size={26} color={colors.danger} />
        </View>
        <Text style={styles.title}>{title ?? "Analysis Unavailable"}</Text>
        <Text style={styles.body}>
          {message ?? "Could not complete the backend check right now. Please retry."}
        </Text>
        <View style={styles.actionRow}>
          {onRetry ? (
            <PrimaryButton
              title="Retry"
              icon="refresh"
              onPress={onRetry}
              style={styles.flexBtn}
            />
          ) : null}
          {onOfflineFallback ? (
            <PrimaryButton
              title="Offline Preview"
              variant="secondary"
              onPress={onOfflineFallback}
              style={styles.flexBtn}
            />
          ) : null}
        </View>
      </View>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  center: {
    alignItems: "center",
    gap: spacing.sm,
  },
  logoCircle: {
    width: 68,
    height: 68,
    borderRadius: radii.pill,
    backgroundColor: colors.limeSoft,
    borderWidth: 1,
    borderColor: colors.limeBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: radii.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  title: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "700",
    textAlign: "center",
  },
  body: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    maxWidth: 320,
  },
  actionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    width: "100%",
    marginTop: spacing.sm,
  },
  flexBtn: {
    flex: 1,
    minWidth: 135,
  },
  btnSpacing: {
    marginTop: spacing.xs,
  },
});
