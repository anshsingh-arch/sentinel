import { useWindowDimensions } from "react-native";

export interface ResponsiveMetrics {
  width: number;
  height: number;
  isSmallPhone: boolean;
  isLargePhone: boolean;
  isTablet: boolean;
  horizontalPadding: number;
  contentMaxWidth: number;
  cardPadding: number;
  scaleFont: (baseSize: number) => number;
}

/**
 * Responsive layout breakpoints tuned for compact Android/iPhone SE (360x640 / 375x667),
 * standard phones (390-411), large phones (412-440+), and tablets (768+).
 */
export function useResponsive(): ResponsiveMetrics {
  const { width, height } = useWindowDimensions();

  const isSmallPhone = width <= 365 || height <= 680;
  const isLargePhone = width >= 412;
  const isTablet = width >= 768;

  const horizontalPadding = isSmallPhone ? 14 : isTablet ? 32 : 20;
  const contentMaxWidth = isTablet ? 680 : 520;
  const cardPadding = isSmallPhone ? 14 : 18;

  const scaleFactor = isSmallPhone ? 0.93 : isLargePhone ? 1.03 : 1;

  const scaleFont = (baseSize: number): number => {
    const scaled = Math.round(baseSize * scaleFactor);
    return Math.max(11, Math.min(scaled, baseSize + 3));
  };

  return {
    width,
    height,
    isSmallPhone,
    isLargePhone,
    isTablet,
    horizontalPadding,
    contentMaxWidth,
    cardPadding,
    scaleFont,
  };
}
