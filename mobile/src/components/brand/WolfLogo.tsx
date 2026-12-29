import React from "react";
import { Platform, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { colors } from "@/theme/tokens";

export const WOLF_LOGO_PATH =
  "M4 3l8 7h8l8-7-2 14-10 13L6 17zM6 17l7-1 3 7 3-7 7 1M12 10l4 6 4-6M14 26h4";

export interface WolfLogoProps {
  size?: number;
  strokeColor?: string;
  strokeWidth?: number;
  opacity?: number;
  accessibilityLabel?: string;
  decorative?: boolean;
}

/**
 * Exact geometric SENTINEL wolf-head emblem matching the web platform.
 */
export const WolfLogo = React.memo(function WolfLogo({
  size = 32,
  strokeColor = colors.lime,
  strokeWidth = 1.6,
  opacity = 1,
  accessibilityLabel = "SENTINEL wolf emblem",
  decorative = true,
}: WolfLogoProps) {
  return (
    <View
      accessible={!decorative}
      accessibilityRole={decorative ? undefined : "image"}
      accessibilityLabel={decorative ? undefined : accessibilityLabel}
      aria-hidden={decorative}
      importantForAccessibility={
        Platform.OS === "android" ? (decorative ? "no-hide-descendants" : "yes") : undefined
      }
      style={{ width: size, height: size }}
    >
      <Svg width={size} height={size} viewBox="0 0 32 32" opacity={opacity}>
        <Path
          d={WOLF_LOGO_PATH}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
});
