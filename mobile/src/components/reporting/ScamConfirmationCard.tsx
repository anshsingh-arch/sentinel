import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Linking, StyleSheet, Text, View } from "react-native";
import { EvidenceChip } from "@/components/ui/EvidenceChip";
import { GlassCard } from "@/components/ui/GlassCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useApp } from "@/context/AppContext";
import type { ComplaintSubmissionStatus, MockCase } from "@/data/mockData";
import { SEXTORTION_SUPPORT_RESOURCES } from "@/services/complaintPacket";
import { colors, radii, spacing } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

const STATUS_LABELS: Record<ComplaintSubmissionStatus, string> = {
  not_started: "Not started",
  packet_ready: "Packet Ready",
  submitted: "Submitted",
  reported_1930: "Called 1930",
  bank_disputed: "Bank Disputed",
  platform_reported: "Platform Reported",
};

export interface ScamConfirmationCardProps {
  caseItem: MockCase;
}

/**
 * Explicit confirmation gate shown ONLY on HIGH alerts/cases.
 * Never builds or submits any complaint packet unless the user taps Yes.
 */
export function ScamConfirmationCard({ caseItem }: ScamConfirmationCardProps) {
  const router = useRouter();
  const { confirmCaseScammer, hapticsEnabled } = useApp();
  const isSextortion = caseItem.category === "Sextortion";

  if (caseItem.riskLevel !== "HIGH") {
    return null;
  }

  const handleConfirmYes = () => {
    void triggerHaptic("warning", hapticsEnabled);
    confirmCaseScammer(caseItem.id, true);
    router.push(`/complaint/${caseItem.id}` as "/complaint/[id]");
  };

  const handleConfirmNo = () => {
    void triggerHaptic("light", hapticsEnabled);
    confirmCaseScammer(caseItem.id, false);
  };

  const openSupport = (href: string) => {
    void triggerHaptic("selection", hapticsEnabled);
    void Linking.openURL(href).catch(() => {});
  };

  return (
    <GlassCard
      variant="elevated"
      accentGlow={isSextortion ? "orange" : "danger"}
      padding="md"
    >
      {isSextortion ? (
        <View style={styles.supportBox}>
          <View style={styles.supportHeader}>
            <Ionicons name="heart-outline" size={18} color={colors.lime} />
            <Text style={styles.supportTitle}>You are not alone — private support</Text>
          </View>
          <Text style={styles.supportBody}>
            Never pay and never keep sharing intimate images or videos. Any complaint packet uses
            threat messages and payment handles only — intimate media is excluded.
          </Text>
          <View style={styles.supportActions}>
            <PrimaryButton
              title="StopNCII.org"
              variant="secondary"
              size="sm"
              icon="shield-checkmark-outline"
              onPress={() => openSupport(SEXTORTION_SUPPORT_RESOURCES[0].href)}
              style={styles.flexBtn}
            />
            <PrimaryButton
              title="Tele-MANAS 14416"
              variant="secondary"
              size="sm"
              icon="call-outline"
              onPress={() => openSupport(SEXTORTION_SUPPORT_RESOURCES[1].href)}
              style={styles.flexBtn}
            />
          </View>
        </View>
      ) : null}

      {caseItem.userConfirmedScammer === true ? (
        <View style={styles.confirmedWrap}>
          <View style={styles.confirmedRow}>
            <EvidenceChip
              label={STATUS_LABELS[caseItem.complaintStatus ?? "packet_ready"]}
              tone="lime"
              icon="document-text-outline"
            />
            {caseItem.complaintRefNo ? (
              <Text style={styles.refText}>Ref: {caseItem.complaintRefNo}</Text>
            ) : null}
          </View>
          <Text style={styles.question}>Complaint packet ready for your review</Text>
          <Text style={styles.helper}>
            SENTINEL never files automatically. Review details, export PDF, and submit manually.
          </Text>
          <PrimaryButton
            title="Review Complaint Packet"
            icon="document-text-outline"
            fullWidth
            onPress={() => router.push(`/complaint/${caseItem.id}` as "/complaint/[id]")}
          />
        </View>
      ) : (
        <View style={styles.promptWrap}>
          <Text style={styles.eyebrow}>EXPLICIT CONFIRMATION REQUIRED</Text>
          <Text style={styles.question} accessibilityRole="header">
            Do you confirm this person is a scammer?
          </Text>
          <Text style={styles.helper}>
            Only on Yes will SENTINEL prepare a reviewable complaint packet (PDF + India reporting
            guidance). Nothing is ever filed automatically.
          </Text>

          {caseItem.userConfirmedScammer === false ? (
            <View style={styles.declinedNote}>
              <Ionicons name="checkmark-circle-outline" size={15} color={colors.lime} />
              <Text style={styles.declinedText}>
                No complaint packet created. You can change your mind anytime.
              </Text>
            </View>
          ) : null}

          <View style={styles.buttonRow}>
            <PrimaryButton
              title="Yes — Build Packet"
              variant="danger"
              size="sm"
              icon="document-text-outline"
              onPress={handleConfirmYes}
              style={styles.flexBtn}
              accessibilityHint="Confirms and opens your reviewable PDF complaint packet"
            />
            <PrimaryButton
              title="No / Not sure"
              variant="secondary"
              size="sm"
              onPress={handleConfirmNo}
              style={styles.flexBtn}
            />
          </View>
        </View>
      )}
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  supportBox: {
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.limeSoft,
    borderWidth: 1,
    borderColor: colors.limeBorder,
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  supportHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs + 2,
  },
  supportTitle: {
    color: colors.lime,
    fontSize: 13,
    fontWeight: "700",
  },
  supportBody: {
    color: colors.text,
    fontSize: 12,
    lineHeight: 17,
  },
  supportActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  promptWrap: {
    gap: spacing.sm,
  },
  confirmedWrap: {
    gap: spacing.sm,
  },
  confirmedRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  refText: {
    color: colors.mint,
    fontSize: 11,
    fontWeight: "600",
  },
  eyebrow: {
    color: colors.orange,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
  },
  question: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "700",
  },
  helper: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
  },
  declinedNote: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 4,
  },
  declinedText: {
    flex: 1,
    color: colors.mint,
    fontSize: 12,
  },
  buttonRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  flexBtn: {
    flex: 1,
    minWidth: 140,
  },
});
