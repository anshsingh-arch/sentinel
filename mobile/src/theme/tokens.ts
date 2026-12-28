import type { Ionicons } from "@expo/vector-icons";

export type IoniconsName = React.ComponentProps<typeof Ionicons>["name"];

/**
 * SENTINEL Design Tokens — matched verbatim to the website's warm dark liquid-glass identity.
 * Deep espresso-obsidian canvas (#0C0907), olive-lime wolf accent (#C3D45C), warm orange CTA (#FF8C42).
 */
export const colors = {
  bg: "#0C0907",
  bgElevated: "#19120E",
  bgSurface: "#1E1611",
  forest: "#4C5422",
  lime: "#C3D45C",
  mint: "#DCE6A6",
  orange: "#FF8C42",
  orangeSoft: "rgba(255, 140, 66, 0.16)",
  orangeBorder: "rgba(255, 140, 66, 0.38)",
  orangeInk: "#1C0C02",
  limeSoft: "rgba(195, 212, 92, 0.14)",
  limeBorder: "rgba(195, 212, 92, 0.36)",
  danger: "#FF5A5F",
  dangerSoft: "rgba(255, 90, 95, 0.16)",
  dangerBorder: "rgba(255, 90, 95, 0.42)",
  text: "#FBF7F2",
  muted: "#B8AA9D",
  subtle: "#8F8277",
  border: "rgba(248, 226, 204, 0.14)",
  borderStrong: "rgba(255, 255, 255, 0.24)",
  specular: "rgba(255, 255, 255, 0.34)",
  glassOverlay: "rgba(255, 255, 255, 0.06)",
  tabBarBg: "rgba(16, 11, 9, 0.86)",
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radii = {
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
} as const;

export const typography = {
  hero: { fontSize: 30, lineHeight: 36, fontWeight: "700" as const, letterSpacing: -0.6 },
  title: { fontSize: 24, lineHeight: 30, fontWeight: "700" as const, letterSpacing: -0.4 },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: "700" as const, letterSpacing: -0.2 },
  subheading: { fontSize: 15, lineHeight: 21, fontWeight: "600" as const, letterSpacing: 0 },
  body: { fontSize: 14, lineHeight: 20, fontWeight: "400" as const, letterSpacing: 0 },
  bodyMedium: { fontSize: 14, lineHeight: 20, fontWeight: "500" as const, letterSpacing: 0 },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: "500" as const, letterSpacing: 0.1 },
  micro: { fontSize: 11, lineHeight: 14, fontWeight: "600" as const, letterSpacing: 0.4 },
} as const;

export const glassGradients = {
  default: [
    "rgba(255, 255, 255, 0.12)",
    "rgba(255, 255, 255, 0.03)",
    "rgba(76, 84, 34, 0.22)",
  ] as const,
  elevated: [
    "rgba(255, 255, 255, 0.16)",
    "rgba(24, 16, 12, 0.72)",
    "rgba(255, 140, 66, 0.14)",
  ] as const,
  inset: [
    "rgba(255, 255, 255, 0.08)",
    "rgba(14, 10, 12, 0.56)",
  ] as const,
  orangeButton: ["#FFA05C", "#FF8C42", "#E8722B"] as const,
} as const;

export type RiskLevel = "LOW" | "MEDIUM" | "HIGH";

export interface RiskTokenConfig {
  label: string;
  shortLabel: string;
  color: string;
  bg: string;
  border: string;
  icon: IoniconsName;
}

export const riskTokens: Record<RiskLevel, RiskTokenConfig> = {
  LOW: {
    label: "Low Risk",
    shortLabel: "Low",
    color: colors.lime,
    bg: colors.limeSoft,
    border: colors.limeBorder,
    icon: "shield-checkmark",
  },
  MEDIUM: {
    label: "Medium Risk",
    shortLabel: "Medium",
    color: colors.orange,
    bg: colors.orangeSoft,
    border: colors.orangeBorder,
    icon: "alert-circle",
  },
  HIGH: {
    label: "High Risk",
    shortLabel: "High",
    color: colors.danger,
    bg: colors.dangerSoft,
    border: colors.dangerBorder,
    icon: "warning",
  },
};

export const TAB_BAR_HEIGHT = 64;
