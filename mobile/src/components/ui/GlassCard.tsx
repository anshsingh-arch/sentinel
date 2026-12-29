import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import {
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from "react-native";
import { colors, glassGradients, radii, spacing } from "@/theme/tokens";

export interface GlassCardProps extends ViewProps {
  variant?: "default" | "elevated" | "inset";
  accentGlow?: "none" | "orange" | "lime" | "danger";
  padding?: "none" | "sm" | "md" | "lg";
  /** Enables high-gloss refractive liquid-glass reflection sheen & specular rim. */
  glossy?: boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

const PADDING_MAP = {
  none: 0,
  sm: spacing.md,
  md: spacing.lg,
  lg: spacing.xl,
} as const;

/**
 * Reusable SENTINEL liquid-glass surface with top specular highlight.
 * Uses hardware BlurView on iOS and crisp smoked translucent gradients on Android/Web.
 */
export const GlassCard = React.memo(function GlassCard({
  variant = "default",
  accentGlow = "none",
  padding = "md",
  glossy = false,
  children,
  style,
  ...rest
}: GlassCardProps) {
  const gradientColors =
    variant === "elevated"
      ? glassGradients.elevated
      : variant === "inset"
        ? glassGradients.inset
        : glassGradients.default;

  const borderColor =
    accentGlow === "danger"
      ? colors.dangerBorder
      : accentGlow === "orange"
        ? colors.orangeBorder
        : accentGlow === "lime"
          ? colors.limeBorder
          : variant === "elevated"
            ? colors.borderStrong
            : colors.border;

  const radius = variant === "inset" ? radii.md : radii.lg;

  const webGlassStyle =
    Platform.OS === "web" && variant !== "inset"
      ? ({
          backdropFilter: glossy ? "blur(22px) saturate(190%)" : "blur(20px) saturate(150%)",
          WebkitBackdropFilter: glossy ? "blur(22px) saturate(190%)" : "blur(20px) saturate(150%)",
          boxShadow: glossy
            ? "inset 0 1px 1px rgba(255, 255, 255, 0.56), inset 0 -18px 34px rgba(195, 212, 92, 0.11), 0 22px 48px rgba(0, 0, 0, 0.5)"
            : "inset 0 1px 1px rgba(255, 255, 255, 0.42), inset 0 -12px 28px rgba(195, 212, 92, 0.09), 0 20px 52px rgba(0, 0, 0, 0.45)",
        } as Record<string, string>)
      : undefined;

  return (
    <View
      style={[
        styles.outer,
        glossy ? styles.outerGlossy : undefined,
        webGlassStyle,
        { borderRadius: radius, borderColor },
        variant === "elevated" ? styles.elevatedShadow : styles.defaultShadow,
        style,
      ]}
      {...rest}
    >
      {Platform.OS === "ios" && variant !== "inset" ? (
        <BlurView
          intensity={glossy ? 46 : variant === "elevated" ? 36 : 24}
          tint="dark"
          style={styles.fillLayer}
        />
      ) : null}

      <LinearGradient
        colors={gradientColors}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.85, y: 1 }}
        style={styles.fillLayer}
      />

      {/* High-gloss refractive top sheen when glossy mode is enabled */}
      {glossy ? (
        <>
          <LinearGradient
            pointerEvents="none"
            colors={[
              "rgba(255, 255, 255, 0.22)",
              "rgba(255, 255, 255, 0.06)",
              "rgba(255, 255, 255, 0)",
            ]}
            locations={[0, 0.42, 1]}
            start={{ x: 0.15, y: 0 }}
            end={{ x: 0.85, y: 0.65 }}
            style={styles.glossSheen}
          />
          <LinearGradient
            pointerEvents="none"
            colors={[
              "rgba(195, 212, 92, 0)",
              "rgba(195, 212, 92, 0.12)",
              "rgba(255, 140, 66, 0.14)",
            ]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.glossBottomAura}
          />
        </>
      ) : null}

      {/* Top specular glass rim */}
      <View
        pointerEvents="none"
        style={[
          styles.specularRim,
          {
            backgroundColor: glossy
              ? "rgba(255, 255, 255, 0.68)"
              : variant === "elevated"
                ? "rgba(255,255,255,0.42)"
                : "rgba(255,255,255,0.28)",
          },
        ]}
      />

      <View style={{ padding: PADDING_MAP[padding] }}>{children}</View>
    </View>
  );
});

const styles = StyleSheet.create({
  outer: {
    overflow: "hidden",
    borderWidth: 1,
    backgroundColor: Platform.OS === "ios" ? "rgba(18, 15, 11, 0.24)" : "rgba(18, 16, 12, 0.52)",
  },
  outerGlossy: {
    backgroundColor: Platform.OS === "ios" ? "rgba(20, 17, 12, 0.22)" : "rgba(20, 18, 13, 0.46)",
  },
  fillLayer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  glossSheen: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: "52%",
  },
  glossBottomAura: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 36,
  },
  specularRim: {
    position: "absolute",
    top: 0,
    left: 16,
    right: 16,
    height: 1,
    opacity: 0.85,
  },
  defaultShadow: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.36,
    shadowRadius: 20,
    elevation: 6,
  },
  elevatedShadow: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.5,
    shadowRadius: 28,
    elevation: 10,
  },
});
