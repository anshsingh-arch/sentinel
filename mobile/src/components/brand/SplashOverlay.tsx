import { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, RadialGradient, Stop } from "react-native-svg";
import { WolfLogo } from "@/components/brand/WolfLogo";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { colors, spacing } from "@/theme/tokens";

const MIN_VISIBLE_MS = 1350;
const FADE_OUT_MS = 520;

// 9 stacked thick-glass wolf layers (exact match to website's SentinelLoader.tsx)
const GLASS_LAYERS = [-4, -3, -2, -1, 0, 1, 2, 3, 4] as const;

export interface SplashOverlayProps {
  ready: boolean;
}

/**
 * Branded full-screen splash overlay reproducing the exact website SentinelLoader:
 * - 9 stacked 3D glass copies of the 96px olive-lime (#C3D45C) wolf head rotating 360deg
 *   around the Y axis every 2.6s with an ease-in-out curve & -14deg X tilt
 * - Dashed warm-orange orbital ring tilted at 75deg on the X axis
 * - True iOS Siri flowing perimeter edge glow
 */
export function SplashOverlay({ ready }: SplashOverlayProps) {
  const { reducedMotion } = useReducedMotion();
  const [rendered, setRendered] = useState(true);
  const mountTimeRef = useRef<number>(Date.now());
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const spinYAnim = useRef(new Animated.Value(0)).current;
  const orbitSpinAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reducedMotion) {
      spinYAnim.setValue(0);
      orbitSpinAnim.setValue(0);
      return;
    }

    // Exact 2.6s ease-in-out 360deg Y-axis spin matching website SentinelLoader
    const wolfSpin = Animated.loop(
      Animated.timing(spinYAnim, {
        toValue: 1,
        duration: 2600,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
    );

    const orbitSpin = Animated.loop(
      Animated.timing(orbitSpinAnim, {
        toValue: 1,
        duration: 4200,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );

    wolfSpin.start();
    orbitSpin.start();

    return () => {
      wolfSpin.stop();
      orbitSpin.stop();
    };
  }, [orbitSpinAnim, reducedMotion, spinYAnim]);

  useEffect(() => {
    if (!ready) return;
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

  const rotateY = spinYAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  const orbitRotateZ = orbitSpinAnim.interpolate({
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
      <View style={styles.emblemWrap}>
        {/* Soft warm-orange + lime ambient drop-shadow bloom behind emblem */}
        <Svg width={240} height={240} style={styles.glowSvg}>
          <Defs>
            <RadialGradient id="splashGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor={colors.orange} stopOpacity="0.38" />
              <Stop offset="48%" stopColor={colors.lime} stopOpacity="0.12" />
              <Stop offset="100%" stopColor={colors.bg} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx="120" cy="120" r="120" fill="url(#splashGlow)" />
        </Svg>

        {/* Flat dashed warm-orange orbital ring tilted to 75deg on X axis */}
        <Animated.View
          style={[
            styles.orbitWrap,
            {
              transform: [
                { perspective: 600 },
                { rotateX: "75deg" },
                ...(reducedMotion ? [] : [{ rotateZ: orbitRotateZ }]),
              ],
            },
          ]}
        >
          <Svg width={180} height={180}>
            <Circle
              cx="90"
              cy="90"
              r="84"
              fill="none"
              stroke={colors.orange}
              strokeWidth="2.2"
              strokeDasharray="10 8"
              strokeOpacity="0.92"
            />
          </Svg>
        </Animated.View>

        {/* 9 stacked thick-glass 96px olive-lime wolf layers rotating 360deg around Y axis */}
        <Animated.View
          style={[
            styles.wolfStack,
            {
              transform: [
                { perspective: 600 },
                { rotateX: "-14deg" },
                ...(reducedMotion ? [] : [{ rotateY }]),
              ],
            },
          ]}
        >
          {GLASS_LAYERS.map((layer) => {
            const isCenter = layer === 0;
            return (
              <View
                key={layer}
                style={[
                  styles.wolfLayer,
                  {
                    opacity: isCenter ? 1 : 0.35,
                    transform: [
                      { translateX: layer * 0.9 },
                      { translateY: layer * 0.55 },
                    ],
                  },
                ]}
              >
                <WolfLogo
                  size={96}
                  strokeColor={colors.lime}
                  strokeWidth={isCenter ? 1.85 : 1.15}
                />
              </View>
            );
          })}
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
    width: 180,
    height: 180,
    alignItems: "center",
    justifyContent: "center",
  },
  wolfStack: {
    width: 96,
    height: 96,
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
