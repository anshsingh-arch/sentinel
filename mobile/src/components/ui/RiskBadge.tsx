import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import { radii, riskTokens, spacing, type RiskLevel } from "@/theme/tokens";

export interface RiskBadgeProps {
  level: RiskLevel;
  score?: number;
  size?: "sm" | "md" | "lg";
  compact?: boolean;
}

/**
 * Semantic risk indicator combining icon + label + optional 0-100 score.
 * Color is never the sole indicator; icons and text ensure WCAG accessibility.
 */
export function RiskBadge({
  level,
  score,
  size = "md",
  compact = false,
}: RiskBadgeProps) {
  const token = riskTokens[level];
  const iconSize = size === "sm" ? 13 : size === "lg" ? 18 : 15;
  const fontSize = size === "sm" ? 11 : size === "lg" ? 14 : 12;
  const textLabel = compact ? token.shortLabel : token.label;
  const a11yLabel =
    score !== undefined ? `${token.label}, score ${score} out of 100` : token.label;

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={a11yLabel}
      style={[
        styles.badge,
        size === "sm" ? styles.padSm : size === "lg" ? styles.padLg : styles.padMd,
        {
          backgroundColor: token.bg,
          borderColor: token.border,
        },
      ]}
    >
      <Ionicons name={token.icon} size={iconSize} color={token.color} />
      <Text style={[styles.label, { color: token.color, fontSize }]} numberOfLines={1}>
        {textLabel}
      </Text>
      {score !== undefined ? (
        <Text
          style={[styles.score, { color: token.color, fontSize }]}
          numberOfLines={1}
        >
          · {score}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    borderWidth: 1,
    borderRadius: radii.pill,
  },
  padSm: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  padMd: {
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  padLg: {
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  label: {
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  score: {
    fontWeight: "600",
    opacity: 0.92,
  },
});
