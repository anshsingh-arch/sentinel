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
 * Siri / Apple Intelligence–inspired glowing light ribbons flowing around all four
 * edges of the screen using SENTINEL's palette (warm orange, olive-lime, soft mint).
 * GPU-composited (`transform` + `opacity`) and respects Reduce Motion.
 */
export function SiriEdgeGlow({ active }: SiriEdgeGlowProps) {
  const { reducedMotion } = useReducedMotion();
  const { width, height } = useWindowDimensions();

  const phaseA = useRef(new Animated.Value(0)).current;
  const phaseB = useRef(new Animated.Value(0)).current;
  const breathe = useRef(new Animated.Value(0.78)).current;

  useEffect(() => {
    if (!active || reducedMotion) {
      phaseA.setValue(0);
      phaseB.setValue(0);
      breathe.setValue(0.85);
      return;
    }

    const loopA = Animated.loop(
      Animated.timing(phaseA, {
        toValue: 1,
        duration: 3200,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }),
    );

    const loopB = Animated.loop(
      Animated.timing(phaseB, {
        toValue: 1,
        duration: 4200,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }),
    );

    const breatheLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(breathe, {
          toValue: 0.68,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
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
  }, [active, breathe, phaseA, phaseB, reducedMotion]);

  if (!active) {
    return null;
  }

  const travelX = Math.max(180, width * 0.65);
  const travelY = Math.max(240, height * 0.65);

  const topOrbX = phaseA.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [-travelX * 0.45, travelX * 0.45, -travelX * 0.45],
  });
  const bottomOrbX = phaseA.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [travelX * 0.45, -travelX * 0.45, travelX * 0.45],
  });
  const leftOrbY = phaseB.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [-travelY * 0.42, travelY * 0.42, -travelY * 0.42],
  });
  const rightOrbY = phaseB.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [travelY * 0.42, -travelY * 0.42, travelY * 0.42],
  });

  const webBlurGlow =
    Platform.OS === "web"
      ? ({ filter: "blur(22px)" } as Record<string, string>)
      : undefined;

  const webInsetFrame =
    Platform.OS === "web"
      ? ({
          boxShadow:
            "inset 0 0 28px rgba(255, 140, 66, 0.58), inset 0 0 56px rgba(195, 212, 92, 0.34), inset 0 0 10px rgba(220, 230, 166, 0.5)",
        } as Record<string, string>)
      : undefined;

  return (
    <Animated.View
      pointerEvents="none"
      aria-hidden
      style={[styles.container, { opacity: breathe }]}
    >
      {/* Web inset luminous Siri border halo */}
      {Platform.OS === "web" ? <View style={[styles.webHalo, webInsetFrame]} /> : null}

      {/* Top Edge Ribbon */}
      <LinearGradient
        colors={[
          "rgba(255, 140, 66, 0.55)",
          "rgba(195, 212, 92, 0.24)",
          "rgba(12, 9, 7, 0)",
        ]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.edgeTop}
      />

      {/* Bottom Edge Ribbon */}
      <LinearGradient
        colors={[
          "rgba(12, 9, 7, 0)",
          "rgba(255, 140, 66, 0.22)",
          "rgba(195, 212, 92, 0.58)",
        ]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.edgeBottom}
      />

      {/* Left Edge Ribbon */}
      <LinearGradient
        colors={[
          "rgba(195, 212, 92, 0.52)",
          "rgba(255, 140, 66, 0.22)",
          "rgba(12, 9, 7, 0)",
        ]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={styles.edgeLeft}
      />

      {/* Right Edge Ribbon */}
      <LinearGradient
        colors={[
          "rgba(12, 9, 7, 0)",
          "rgba(195, 212, 92, 0.22)",
          "rgba(255, 140, 66, 0.55)",
        ]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={styles.edgeRight}
      />

      {/* Flowing Siri-style luminous light pulses gliding along each edge */}
      <Animated.View
        style={[
          styles.orbHorizontal,
          styles.orbTop,
          webBlurGlow,
          reducedMotion ? undefined : { transform: [{ translateX: topOrbX }] },
        ]}
      >
        <LinearGradient
          colors={["rgba(255, 140, 66, 0)", colors.orange, colors.mint, colors.lime, "rgba(195, 212, 92, 0)"]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.fill}
        />
      </Animated.View>

      <Animated.View
        style={[
          styles.orbHorizontal,
          styles.orbBottom,
          webBlurGlow,
          reducedMotion ? undefined : { transform: [{ translateX: bottomOrbX }] },
        ]}
      >
        <LinearGradient
          colors={["rgba(195, 212, 92, 0)", colors.lime, colors.mint, colors.orange, "rgba(255, 140, 66, 0)"]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.fill}
        />
      </Animated.View>

      <Animated.View
        style={[
          styles.orbVertical,
          styles.orbLeft,
          webBlurGlow,
          reducedMotion ? undefined : { transform: [{ translateY: leftOrbY }] },
        ]}
      >
        <LinearGradient
          colors={["rgba(195, 212, 92, 0)", colors.lime, colors.orange, colors.mint, "rgba(255, 140, 66, 0)"]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={styles.fill}
        />
      </Animated.View>

      <Animated.View
        style={[
          styles.orbVertical,
          styles.orbRight,
          webBlurGlow,
          reducedMotion ? undefined : { transform: [{ translateY: rightOrbY }] },
        ]}
      >
        <LinearGradient
          colors={["rgba(255, 140, 66, 0)", colors.orange, colors.mint, colors.lime, "rgba(195, 212, 92, 0)"]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={styles.fill}
        />
      </Animated.View>

      {/* Crisp hairline luminous rim framing the viewport */}
      <View style={styles.innerRim} />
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
  },
  webHalo: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  edgeTop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 44,
  },
  edgeBottom: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 44,
  },
  edgeLeft: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    width: 34,
  },
  edgeRight: {
    position: "absolute",
    top: 0,
    bottom: 0,
    right: 0,
    width: 34,
  },
  orbHorizontal: {
    position: "absolute",
    left: "12%",
    right: "12%",
    height: 22,
    borderRadius: 99,
    overflow: "hidden",
  },
  orbTop: {
    top: -6,
  },
  orbBottom: {
    bottom: -6,
  },
  orbVertical: {
    position: "absolute",
    top: "14%",
    bottom: "14%",
    width: 22,
    borderRadius: 99,
    overflow: "hidden",
  },
  orbLeft: {
    left: -6,
  },
  orbRight: {
    right: -6,
  },
  fill: {
    flex: 1,
  },
  innerRim: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderWidth: 2,
    borderColor: "rgba(255, 140, 66, 0.45)",
  },
});
