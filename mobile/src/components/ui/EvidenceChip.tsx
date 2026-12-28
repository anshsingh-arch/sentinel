import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useApp } from "@/context/AppContext";
import { colors, radii, spacing, type IoniconsName } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

export type EvidenceChipTone = "neutral" | "lime" | "orange" | "danger";

export interface EvidenceChipProps {
  label: string;
  tone?: EvidenceChipTone;
  icon?: IoniconsName;
  selected?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

const TONE_STYLES: Record<EvidenceChipTone, { text: string; bg: string; border: string }> = {
  neutral: {
    text: colors.mint,
    bg: "rgba(255, 255, 255, 0.04)",
    border: colors.border,
  },
  lime: {
    text: colors.lime,
    bg: colors.limeSoft,
    border: colors.limeBorder,
  },
  orange: {
    text: colors.orange,
    bg: colors.orangeSoft,
    border: colors.orangeBorder,
  },
  danger: {
    text: colors.danger,
    bg: colors.dangerSoft,
    border: colors.dangerBorder,
  },
};

/**
 * Pill tag for displaying detected manipulation tactics, evidence categories,
 * or acting as an accessible filter chip when `onPress` is provided.
 */
export function EvidenceChip({
  label,
  tone = "neutral",
  icon,
  selected = false,
  onPress,
  accessibilityLabel,
  accessibilityHint,
}: EvidenceChipProps) {
  const { hapticsEnabled } = useApp();
  const resolvedTone = selected ? "orange" : tone;
  const palette = TONE_STYLES[resolvedTone];

  const inner = (
    <View
      style={[
        styles.chip,
        {
          backgroundColor: palette.bg,
          borderColor: selected ? colors.orange : palette.border,
        },
      ]}
    >
      {icon ? <Ionicons name={icon} size={13} color={palette.text} /> : null}
      <Text style={[styles.label, { color: palette.text }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );

  if (!onPress) {
    return (
      <View
        accessible
        accessibilityRole="text"
        accessibilityLabel={accessibilityLabel ?? label}
      >
        {inner}
      </View>
    );
  }

  return (
    <Pressable
      onPress={() => {
        void triggerHaptic("selection", hapticsEnabled);
        onPress();
      }}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected }}
      style={({ pressed }) => [pressed ? styles.pressed : undefined]}
    >
      {inner}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
    minHeight: 30,
  },
  label: {
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.1,
  },
  pressed: {
    opacity: 0.78,
  },
});
