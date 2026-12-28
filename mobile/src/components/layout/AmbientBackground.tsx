import React from "react";
import { Platform, StyleSheet, View } from "react-native";
import Svg, { Defs, Ellipse, RadialGradient, Stop } from "react-native-svg";
import { colors } from "@/theme/tokens";

export interface AmbientBackgroundProps {
  children: React.ReactNode;
}

/**
 * Full-bleed SENTINEL warm obsidian backdrop with ambient orange & olive-lime radial glows.
 */
export function AmbientBackground({ children }: AmbientBackgroundProps) {
  return (
    <View style={styles.root}>
      <View
        style={styles.backdrop}
        pointerEvents="none"
        aria-hidden
        importantForAccessibility={Platform.OS === "android" ? "no-hide-descendants" : undefined}
      >
        <Svg width="100%" height="100%" viewBox="0 0 400 840" preserveAspectRatio="xMidYMid slice">
          <Defs>
            <RadialGradient id="orangeOrb" cx="0%" cy="18%" r="72%">
              <Stop offset="0%" stopColor={colors.orange} stopOpacity="0.22" />
              <Stop offset="65%" stopColor={colors.orange} stopOpacity="0.04" />
              <Stop offset="100%" stopColor={colors.bg} stopOpacity="0" />
            </RadialGradient>
            <RadialGradient id="limeOrb" cx="100%" cy="56%" r="68%">
              <Stop offset="0%" stopColor={colors.lime} stopOpacity="0.18" />
              <Stop offset="65%" stopColor={colors.forest} stopOpacity="0.08" />
              <Stop offset="100%" stopColor={colors.bg} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Ellipse cx="30" cy="140" rx="280" ry="260" fill="url(#orangeOrb)" />
          <Ellipse cx="390" cy="480" rx="280" ry="270" fill="url(#limeOrb)" />
        </Svg>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  backdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
});
