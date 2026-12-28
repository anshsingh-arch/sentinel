import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { EvidenceChip } from "@/components/ui/EvidenceChip";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useApp } from "@/context/AppContext";
import { colors, radii, spacing } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

const REASONS = [
  "Known friend / family",
  "Legitimate payment",
  "Joke / sarcasm",
  "Not suspicious",
] as const;

export interface FalseAlarmFeedbackBarProps {
  targetId: string;
  targetType: "alert" | "case" | "analysis" | "payment_check";
  category: string;
  score: number;
  dismissAlertId?: string;
  muteContactKey?: string;
}

/**
 * Compact "This was wrong" feedback control that records false-alarm tuning signals
 * and optionally dismisses the linked alert or mutes future repeats for a contact.
 */
export function FalseAlarmFeedbackBar({
  targetId,
  targetType,
  category,
  score,
  dismissAlertId,
  muteContactKey,
}: FalseAlarmFeedbackBarProps) {
  const { submitFalseAlarmFeedback, hapticsEnabled } = useApp();
  const [expanded, setExpanded] = useState(false);
  const [selectedReason, setSelectedReason] = useState<string>(REASONS[0]);
  const [submitted, setSubmitted] = useState(false);

  if (submitted) {
    return (
      <View style={styles.confirmBox} accessible accessibilityRole="text">
        <Ionicons name="checkmark-circle-outline" size={16} color={colors.lime} />
        <Text style={styles.confirmText}>
          Feedback recorded — SENTINEL will reduce similar false alarms.
        </Text>
      </View>
    );
  }

  if (!expanded) {
    return (
      <Pressable
        onPress={() => {
          void triggerHaptic("selection", hapticsEnabled);
          setExpanded(true);
        }}
        hitSlop={6}
        style={styles.triggerBtn}
        accessibilityRole="button"
        accessibilityLabel="Report that this warning was wrong"
        accessibilityHint="Opens quick feedback options to help tune false alarms"
      >
        <Ionicons name="thumbs-down-outline" size={14} color={colors.muted} />
        <Text style={styles.triggerText}>This was wrong</Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.expandedCard}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Why was this alert wrong?</Text>
        <Pressable
          onPress={() => setExpanded(false)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Cancel feedback"
        >
          <Ionicons name="close" size={16} color={colors.muted} />
        </Pressable>
      </View>

      <View style={styles.chipRow}>
        {REASONS.map((reason) => (
          <EvidenceChip
            key={reason}
            label={reason}
            selected={selectedReason === reason}
            onPress={() => setSelectedReason(reason)}
          />
        ))}
      </View>

      <PrimaryButton
        title="Submit Feedback"
        variant="secondary"
        icon="checkmark"
        onPress={() => {
          submitFalseAlarmFeedback(
            {
              targetId,
              targetType,
              reason: selectedReason,
              category,
              score,
            },
            { dismissAlertId, muteContactKey },
          );
          void triggerHaptic("success", hapticsEnabled);
          setSubmitted(true);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  triggerBtn: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "rgba(255, 255, 255, 0.03)",
  },
  triggerText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "600",
  },
  expandedCard: {
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: "rgba(12, 9, 7, 0.72)",
    gap: spacing.sm,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "700",
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs + 2,
  },
  confirmBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.sm + 2,
    borderRadius: radii.md,
    backgroundColor: colors.limeSoft,
    borderWidth: 1,
    borderColor: colors.limeBorder,
  },
  confirmText: {
    flex: 1,
    color: colors.mint,
    fontSize: 12,
    lineHeight: 16,
  },
});
