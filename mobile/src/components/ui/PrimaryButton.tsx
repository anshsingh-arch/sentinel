import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRef } from "react";
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useApp } from "@/context/AppContext";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { colors, glassGradients, radii, spacing, type IoniconsName } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

export interface PrimaryButtonProps {
  title: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "md" | "lg";
  icon?: IoniconsName;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * SENTINEL primary action button with warm orange specular finish,
 * tactile haptics, reduced-motion awareness, and 48-54px accessible touch targets.
 */
export function PrimaryButton({
  title,
  onPress,
  variant = "primary",
  size = "md",
  icon,
  loading = false,
  disabled = false,
  fullWidth = false,
  accessibilityLabel,
  accessibilityHint,
  style,
}: PrimaryButtonProps) {
  const { hapticsEnabled } = useApp();
  const { reducedMotion } = useReducedMotion();
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const isDisabled = disabled || loading;

  const animateTo = (target: number) => {
    if (reducedMotion) {
      return;
    }
    Animated.spring(scaleAnim, {
      toValue: target,
      useNativeDriver: true,
      speed: 28,
      bounciness: 6,
    }).start();
  };

  const handlePress = () => {
    if (isDisabled) return;
    void triggerHaptic(variant === "primary" ? "medium" : "light", hapticsEnabled);
    onPress();
  };

  const textColor =
    variant === "primary"
      ? colors.orangeInk
      : variant === "danger"
        ? colors.danger
        : variant === "ghost"
          ? colors.muted
          : colors.text;

  const height = size === "lg" ? 54 : 48;

  return (
    <Animated.View
      style={[
        fullWidth ? styles.fullWidth : undefined,
        reducedMotion ? undefined : { transform: [{ scale: scaleAnim }] },
        style,
      ]}
    >
      <Pressable
        onPress={handlePress}
        onPressIn={() => animateTo(0.97)}
        onPressOut={() => animateTo(1)}
        disabled={isDisabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled: isDisabled, busy: loading }}
        style={[
          styles.base,
          { minHeight: height },
          variant === "secondary" ? styles.secondary : undefined,
          variant === "ghost" ? styles.ghost : undefined,
          variant === "danger" ? styles.danger : undefined,
          isDisabled ? styles.disabled : undefined,
        ]}
      >
        {variant === "primary" ? (
          <>
            <LinearGradient
              colors={glassGradients.orangeButton}
              start={{ x: 0.2, y: 0 }}
              end={{ x: 0.8, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <View pointerEvents="none" style={styles.primaryHighlight} />
          </>
        ) : null}

        {loading ? (
          <ActivityIndicator size="small" color={textColor} />
        ) : (
          <View style={styles.content}>
            {icon ? <Ionicons name={icon} size={size === "lg" ? 20 : 18} color={textColor} /> : null}
            <Text
              style={[
                styles.label,
                { color: textColor, fontSize: size === "lg" ? 16 : 14 },
              ]}
              numberOfLines={1}
            >
              {title}
            </Text>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fullWidth: {
    width: "100%",
  },
  base: {
    overflow: "hidden",
    borderRadius: radii.pill,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  label: {
    fontWeight: "700",
    letterSpacing: 0.1,
  },
  primaryHighlight: {
    position: "absolute",
    top: 1,
    left: 20,
    right: 20,
    height: 1.5,
    borderRadius: 99,
    backgroundColor: "rgba(255, 255, 255, 0.55)",
  },
  secondary: {
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  ghost: {
    backgroundColor: "transparent",
  },
  danger: {
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  disabled: {
    opacity: 0.52,
  },
});
