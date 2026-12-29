import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  type LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useApp } from "@/context/AppContext";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { colors, glassGradients, radii, type IoniconsName } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

export interface PrimaryButtonProps {
  title: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  icon?: IoniconsName;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

const SIZE_CONFIG = {
  sm: {
    minHeight: 40,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 13,
    iconSize: 15,
    gap: 6,
  },
  md: {
    minHeight: 46,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14,
    iconSize: 17,
    gap: 7,
  },
  lg: {
    minHeight: 52,
    paddingHorizontal: 20,
    paddingVertical: 12,
    fontSize: 15,
    iconSize: 19,
    gap: 8,
  },
} as const;

/**
 * SENTINEL primary action button with shining glossy liquid-glass finish,
 * animated specular sheen sweep, tactile haptics, reduced-motion awareness,
 * and uniform non-clipping padding.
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
  const shineAnim = useRef(new Animated.Value(0)).current;
  const [btnWidth, setBtnWidth] = useState(260);
  const isDisabled = disabled || loading;
  const isPrimary = variant === "primary";

  useEffect(() => {
    if (!isPrimary || isDisabled || reducedMotion) {
      shineAnim.setValue(0);
      return;
    }

    const sweep = Animated.loop(
      Animated.sequence([
        Animated.delay(1400),
        Animated.timing(shineAnim, {
          toValue: 1,
          duration: 1250,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
          useNativeDriver: true,
        }),
        Animated.timing(shineAnim, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
        Animated.delay(900),
      ]),
    );
    sweep.start();
    return () => sweep.stop();
  }, [isDisabled, isPrimary, reducedMotion, shineAnim]);

  const handleLayout = (event: LayoutChangeEvent) => {
    const w = event.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - btnWidth) > 2) {
      setBtnWidth(w);
    }
  };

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
    void triggerHaptic(isPrimary ? "medium" : "light", hapticsEnabled);
    onPress();
  };

  const textColor = isPrimary
    ? colors.orangeInk
    : variant === "danger"
      ? colors.danger
      : variant === "ghost"
        ? colors.muted
        : colors.text;

  const cfg = SIZE_CONFIG[size];
  const webNoOutline =
    Platform.OS === "web" ? ({ outlineStyle: "none" } as Record<string, string>) : undefined;

  const webPrimaryGlass =
    Platform.OS === "web" && isPrimary
      ? ({
          boxShadow:
            "inset 0 1.5px 1px rgba(255, 255, 255, 0.85), inset 0 -6px 12px rgba(172, 64, 10, 0.42), 0 10px 26px rgba(255, 140, 66, 0.38)",
        } as Record<string, string>)
      : undefined;

  const shineTranslateX = shineAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-120, btnWidth + 120],
  });

  return (
    <Animated.View
      style={[
        fullWidth ? styles.fullWidth : undefined,
        reducedMotion ? undefined : { transform: [{ scale: scaleAnim }] },
        style,
      ]}
    >
      <Pressable
        onLayout={handleLayout}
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
          webNoOutline,
          webPrimaryGlass,
          {
            minHeight: cfg.minHeight,
            paddingHorizontal: cfg.paddingHorizontal,
            paddingVertical: cfg.paddingVertical,
          },
          isPrimary ? styles.primaryFrame : undefined,
          variant === "secondary" ? styles.secondary : undefined,
          variant === "ghost" ? styles.ghost : undefined,
          variant === "danger" ? styles.danger : undefined,
          isDisabled ? styles.disabled : undefined,
        ]}
      >
        {isPrimary ? (
          <>
            <LinearGradient
              colors={glassGradients.orangeButton}
              start={{ x: 0.2, y: 0 }}
              end={{ x: 0.85, y: 1 }}
              style={styles.fillLayer}
            />
            {/* Soft curved top glass dome gloss */}
            <LinearGradient
              pointerEvents="none"
              colors={[
                "rgba(255, 255, 255, 0.48)",
                "rgba(255, 255, 255, 0.14)",
                "rgba(255, 255, 255, 0)",
              ]}
              locations={[0, 0.48, 1]}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={styles.primaryDomeGloss}
            />
            {/* Animated diagonal glass shine sweep */}
            {!reducedMotion && !isDisabled ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.shineBeam,
                  { transform: [{ translateX: shineTranslateX }, { skewX: "-22deg" }] },
                ]}
              >
                <LinearGradient
                  colors={[
                    "rgba(255, 255, 255, 0)",
                    "rgba(255, 255, 255, 0.46)",
                    "rgba(255, 246, 224, 0.62)",
                    "rgba(255, 255, 255, 0)",
                  ]}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={styles.fillLayer}
                />
              </Animated.View>
            ) : null}
            {/* Crisp specular top rim & subtle bottom bounce */}
            <View pointerEvents="none" style={styles.primaryHighlight} />
            <View pointerEvents="none" style={styles.primaryBottomGlow} />
          </>
        ) : null}

        {loading ? (
          <ActivityIndicator size="small" color={textColor} />
        ) : (
          <View style={[styles.content, { gap: cfg.gap }]}>
            {icon ? <Ionicons name={icon} size={cfg.iconSize} color={textColor} /> : null}
            <Text
              style={[
                styles.label,
                { color: textColor, fontSize: cfg.fontSize },
              ]}
              numberOfLines={1}
              ellipsizeMode="tail"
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
    alignItems: "center",
    justifyContent: "center",
  },
  primaryFrame: {
    borderWidth: 1,
    borderColor: "rgba(255, 232, 210, 0.55)",
    shadowColor: "#FF8C42",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.42,
    shadowRadius: 18,
    elevation: 8,
  },
  fillLayer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  primaryDomeGloss: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: "58%",
    borderTopLeftRadius: radii.pill,
    borderTopRightRadius: radii.pill,
  },
  shineBeam: {
    position: "absolute",
    top: -10,
    bottom: -10,
    left: 0,
    width: 78,
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    maxWidth: "100%",
    zIndex: 1,
  },
  label: {
    flexShrink: 1,
    fontWeight: "700",
    letterSpacing: 0.1,
    textAlign: "center",
  },
  primaryHighlight: {
    position: "absolute",
    top: 1,
    left: 18,
    right: 18,
    height: 1.5,
    borderRadius: 99,
    backgroundColor: "rgba(255, 255, 255, 0.85)",
  },
  primaryBottomGlow: {
    position: "absolute",
    bottom: 1,
    left: 24,
    right: 24,
    height: 2,
    borderRadius: 99,
    backgroundColor: "rgba(220, 230, 166, 0.36)",
  },
  secondary: {
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  ghost: {
    backgroundColor: "rgba(255, 255, 255, 0.03)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.1)",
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
