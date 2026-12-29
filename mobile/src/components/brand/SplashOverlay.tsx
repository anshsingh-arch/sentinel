import { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, RadialGradient, Stop } from "react-native-svg";
import { SiriEdgeGlow } from "@/components/brand/SiriEdgeGlow";
import { WolfLogo } from "@/components/brand/WolfLogo";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { colors, spacing } from "@/theme/tokens";

const MIN_VISIBLE_MS = 1450;
const FADE_OUT_MS = 460;

export interface SplashOverlayProps {
  ready: boolean;
}

/**
 * Branded full-screen splash overlay featuring the geometric lime wolf emblem
 * and rotating dashed warm-orange orbital ring. Respects OS & in-app Reduce Motion.
 */
export function SplashOverlay({ ready }: SplashOverlayProps) {
  const { reducedMotion } = useReducedMotion();
  const [rendered, setRendered] = useState(true);
  const mountTimeRef = useRef<number>(Date.now());
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const spinAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reducedMotion) {
      spinAnim.setValue(0);
      pulseAnim.setValue(1);
      return;
    }

    const spinLoop = Animated.loop(
      Animated.timing(spinAnim, {
        toValue: 1,
        duration: 3600,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.06,
          duration: 950,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 950,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );

    spinLoop.start();
    pulseLoop.start();

    return () => {
      spinLoop.stop();
      pulseLoop.stop();
    };
  }, [pulseAnim, reducedMotion, spinAnim]);

  useEffect(() => {
    if (!ready) {
      return;
    }
    const elapsed = Date.now() - mountTimeRef.current;
    const waitMs = Math.max(0, MIN_VISIBLE_MS - elapsed);

    const timer = setTimeout(() => {
      if (reducedMotion) {
        setRendered(false);
        return;
      }
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: FADE_OUT_MS,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setRendered(false);
      });
    }, waitMs);

    return () => clearTimeout(timer);
  }, [fadeAnim, ready, reducedMotion]);

  if (!rendered) {
    return null;
  }

  const rotate = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  return (
    <Animated.View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading Sentinel"
      accessibilityLiveRegion="polite"
      style={[styles.overlay, { opacity: fadeAnim }]}
      pointerEvents={ready ? "none" : "auto"}
    >
      {/* Siri-style glowing SENTINEL edge lights around all four screen edges */}
      <SiriEdgeGlow active={rendered} />

      <View style={styles.emblemWrap}>
        {/* Ambient radial warm orange + lime glow */}
        <Svg width={240} height={240} style={styles.glowSvg}>
          <Defs>
            <RadialGradient id="splashGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor={colors.orange} stopOpacity="0.32" />
              <Stop offset="55%" stopColor={colors.lime} stopOpacity="0.1" />
              <Stop offset="100%" stopColor={colors.bg} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx="120" cy="120" r="120" fill="url(#splashGlow)" />
        </Svg>

        {/* Dashed warm orange orbit ring */}
        <Animated.View
          style={[
            styles.orbitWrap,
            reducedMotion ? undefined : { transform: [{ rotate }] },
          ]}
        >
          <Svg width={164} height={164}>
            <Circle
              cx="82"
              cy="82"
              r="76"
              fill="none"
              stroke={colors.orange}
              strokeWidth="2"
              strokeDasharray="10 8"
              strokeOpacity="0.88"
            />
          </Svg>
        </Animated.View>

        {/* Subtle layered lime wolf emblem */}
        <Animated.View
          style={[
            styles.wolfStack,
            reducedMotion ? undefined : { transform: [{ scale: pulseAnim }] },
          ]}
        >
          <View style={[styles.wolfLayer, { transform: [{ translateY: -3 }] }]}>
            <WolfLogo size={92} strokeColor={colors.lime} strokeWidth={1.1} opacity={0.28} />
          </View>
          <View style={[styles.wolfLayer, { transform: [{ translateY: 3 }] }]}>
            <WolfLogo size={92} strokeColor={colors.lime} strokeWidth={1.1} opacity={0.28} />
          </View>
          <WolfLogo size={92} strokeColor={colors.lime} strokeWidth={1.7} />
        </Animated.View>
      </View>

      <Text style={styles.wordmark}>SENTINEL</Text>
      <Text style={styles.tagline}>Stay alert. Stay protected.</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 999,
    backgroundColor: colors.bg,
    alignItems: "center",
    justifyContent: "center",
  },
  emblemWrap: {
    width: 240,
    height: 240,
    alignItems: "center",
    justifyContent: "center",
  },
  glowSvg: {
    position: "absolute",
  },
  orbitWrap: {
    position: "absolute",
    width: 164,
    height: 164,
    alignItems: "center",
    justifyContent: "center",
  },
  wolfStack: {
    width: 92,
    height: 92,
    alignItems: "center",
    justifyContent: "center",
  },
  wolfLayer: {
    position: "absolute",
  },
  wordmark: {
    marginTop: spacing.sm,
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: 6,
    color: colors.text,
  },
  tagline: {
    marginTop: spacing.sm,
    fontSize: 13,
    fontWeight: "500",
    color: colors.muted,
    letterSpacing: 0.3,
  },
});
