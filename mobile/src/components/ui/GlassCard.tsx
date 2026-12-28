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
export function GlassCard({
  variant = "default",
  accentGlow = "none",
  padding = "md",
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

  return (
    <View
      style={[
        styles.outer,
        { borderRadius: radius, borderColor },
        variant === "elevated" ? styles.elevatedShadow : styles.defaultShadow,
        style,
      ]}
      {...rest}
    >
      {Platform.OS === "ios" && variant !== "inset" ? (
        <BlurView
          intensity={variant === "elevated" ? 36 : 24}
          tint="dark"
          style={StyleSheet.absoluteFill}
        />
      ) : null}

      <LinearGradient
        colors={gradientColors}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.85, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Top specular glass rim */}
      <View
        pointerEvents="none"
        style={[
          styles.specularRim,
          {
            backgroundColor:
              variant === "elevated" ? "rgba(255,255,255,0.42)" : "rgba(255,255,255,0.28)",
          },
        ]}
      />

      <View style={{ padding: PADDING_MAP[padding] }}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    overflow: "hidden",
    borderWidth: 1,
    backgroundColor: Platform.OS === "ios" ? "rgba(18, 12, 10, 0.24)" : "rgba(22, 16, 13, 0.82)",
  },
  specularRim: {
    position: "absolute",
    top: 0,
    left: 16,
    right: 16,
    height: 1,
    opacity: 0.75,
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
