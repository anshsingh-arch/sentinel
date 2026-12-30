import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef } from "react";
import { Animated, Easing, Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { colors } from "@/theme/tokens";

export interface SiriEdgeGlowProps {
  /** Controls visibility of the glowing edge light frame. */
  active: boolean;
}

/**
 * True iOS 18 Siri / Apple Intelligence–style continuous perimeter glow:
 * A large multi-stop luminous ribbon rotates smoothly around the full rounded
 * screen perimeter behind an obsidian inner mask, creating an uninterrupted
 * flowing light halo around all 4 edges & corners at 60fps on the GPU compositor.
 */
export function SiriEdgeGlow({ active }: SiriEdgeGlowProps) {
  const { reducedMotion } = useReducedMotion();
  const { width, height } = useWindowDimensions();

  const spinA = useRef(new Animated.Value(0)).current;
  const spinB = useRef(new Animated.Value(0)).current;
  const breathe = useRef(new Animated.Value(0.84)).current;

  useEffect(() => {
    if (!active || reducedMotion) {
      spinA.setValue(0);
      spinB.setValue(0);
      breathe.setValue(0.88);
      return;
    }

    const loopA = Animated.loop(
      Animated.timing(spinA, {
        toValue: 1,
        duration: 3200,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );

    const loopB = Animated.loop(
      Animated.timing(spinB, {
        toValue: 1,
        duration: 4600,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );

    const breatheLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, {
          toValue: 1,
          duration: 1200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breathe, {
          toValue: 0.72,
          duration: 1200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );

    loopA.start();
    loopB.start();
    breatheLoop.start();

    return () => {
      loopA.stop();
      loopB.stop();
      breatheLoop.stop();
    };
  }, [active, breathe, reducedMotion, spinA, spinB]);

  if (!active) {
    return null;
  }

  // Diagonal square large enough to fully cover all 4 corners while rotating 360deg
  const diag = Math.ceil(Math.hypot(width, height) * 1.15);

  const rotA = spinA.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });
  const rotB = spinB.interpolate({
    inputRange: [0, 1],
    outputRange: ["360deg", "0deg"],
  });

  const webInsetHalo =
    Platform.OS === "web"
      ? ({
          boxShadow:
            "inset 0 0 28px rgba(255, 140, 66, 0.72), inset 0 0 58px rgba(195, 212, 92, 0.42), inset 0 0 12px rgba(220, 230, 166, 0.65)",
        } as Record<string, string>)
      : undefined;

  return (
    <Animated.View
      pointerEvents="none"
      aria-hidden
      style={[styles.container, { opacity: breathe }]}
    >
      {/* Rotating multi-stop Siri aura layer 1 (clockwise) */}
      <Animated.View
        style={[
          styles.spinner,
          {
            width: diag,
            height: diag,
            transform: reducedMotion ? undefined : [{ rotate: rotA }],
          },
        ]}
      >
        <LinearGradient
          colors={[
            colors.orange,
            colors.mint,
            colors.lime,
            "#FF6B2B",
            colors.orange,
            colors.lime,
          ]}
          locations={[0, 0.2, 0.4, 0.6, 0.8, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.fill}
        />
      </Animated.View>

      {/* Counter-rotating iridescent shimmer layer 2 */}
      <Animated.View
        style={[
          styles.spinner,
          {
            width: diag,
            height: diag,
            opacity: 0.55,
            transform: reducedMotion ? undefined : [{ rotate: rotB }],
          },
        ]}
      >
        <LinearGradient
          colors={[
            "rgba(220, 230, 166, 0.9)",
            "rgba(255, 140, 66, 0.2)",
            "rgba(195, 212, 92, 0.9)",
            "rgba(255, 140, 66, 0.95)",
          ]}
          start={{ x: 1, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={styles.fill}
        />
      </Animated.View>

      {/* Soft translucent inner diffusion border (creates the Siri glass bloom inward) */}
      <View style={styles.bloomMaskOuter} />
      <View style={styles.bloomMaskMid} />

      {/* Center obsidian mask leaving ONLY the luminous iOS Siri edge ribbon visible */}
      <View style={[styles.innerMask, webInsetHalo]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  spinner: {
    position: "absolute",
  },
  fill: {
    flex: 1,
  },
  bloomMaskOuter: {
    position: "absolute",
    top: 4,
    left: 4,
    right: 4,
    bottom: 4,
    borderRadius: 34,
    backgroundColor: "rgba(12, 9, 7, 0.42)",
  },
  bloomMaskMid: {
    position: "absolute",
    top: 10,
    left: 10,
    right: 10,
    bottom: 10,
    borderRadius: 30,
    backgroundColor: "rgba(12, 9, 7, 0.68)",
  },
  innerMask: {
    position: "absolute",
    top: 18,
    left: 18,
    right: 18,
    bottom: 18,
    borderRadius: 24,
    backgroundColor: colors.bg,
    shadowColor: colors.orange,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.65,
    shadowRadius: 22,
  },
});
