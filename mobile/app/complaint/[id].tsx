import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AmbientBackground } from "@/components/layout/AmbientBackground";
import { ScamConfirmationCard } from "@/components/reporting/ScamConfirmationCard";
import { EvidenceChip } from "@/components/ui/EvidenceChip";
import { GlassCard } from "@/components/ui/GlassCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { useApp } from "@/context/AppContext";
import type { ComplaintSubmissionStatus, SubmittedChannel } from "@/data/mockData";
import {
  buildComplaintPacket,
  exportComplaintPacketPdf,
  extractAmountsAndDates,
  extractSuspectIdentifiers,
} from "@/services/complaintPacket";
import { useResponsive } from "@/theme/responsive";
import { colors, radii, spacing } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

const CHANNEL_OPTIONS: { id: SubmittedChannel; label: string; status: ComplaintSubmissionStatus }[] = [
  { id: "cybercrime_portal", label: "Submitted on cybercrime.gov.in", status: "submitted" },
  { id: "helpline_1930", label: "Called 1930", status: "reported_1930" },
  { id: "bank_dispute", label: "Sent Bank/UPI Dispute", status: "bank_disputed" },
  { id: "platform_report", label: "Reported on Platform", status: "platform_reported" },
];

export default function ComplaintPacketScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const insets = useSafeAreaInsets();
  const { horizontalPadding, contentMaxWidth, scaleFont } = useResponsive();
  const { cases, updateCaseComplaintTracking, hapticsEnabled } = useApp();

  const item = useMemo(() => cases.find((c) => c.id === id) ?? null, [cases, id]);
  const extractedIds = useMemo(
    () => (item ? extractSuspectIdentifiers(item) : null),
    [item],
  );
  const extractedFinancials = useMemo(
    () => (item ? extractAmountsAndDates(item) : null),
    [item],
  );

  const [phoneInput, setPhoneInput] = useState(extractedIds?.phones.join(", ") ?? "");
  const [handleInput, setHandleInput] = useState(extractedIds?.handles.join(", ") ?? "");
  const [upiInput, setUpiInput] = useState(extractedIds?.upiIds.join(", ") ?? "");
  const [amountInput, setAmountInput] = useState(extractedFinancials?.amounts.join(", ") ?? "");
  const [moneyLost, setMoneyLost] = useState<boolean>(
    Boolean(extractedFinancials?.amounts.length && item?.category !== "Sextortion"),
  );
  const [officialUseAttested, setOfficialUseAttested] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedChannels, setSelectedChannels] = useState<SubmittedChannel[]>(
    item?.submittedChannels ?? [],
  );
  const [refNo, setRefNo] = useState<string>(item?.complaintRefNo ?? "");

  const packet = useMemo(() => {
    if (!item || item.userConfirmedScammer !== true) return null;
    const splitList = (raw: string) =>
      raw
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);
    return buildComplaintPacket(item, {
      confirmed: true,
      moneyLost,
      suspectOverrides: {
        phones: splitList(phoneInput),
        handles: splitList(handleInput),
        upiIds: splitList(upiInput),
      },
      customAmounts: splitList(amountInput),
    });
  }, [amountInput, handleInput, item, moneyLost, phoneInput, upiInput]);

  const copyText = async (label: string, text: string) => {
    try {
      await Clipboard.setStringAsync(text);
      void triggerHaptic("success", hapticsEnabled);
      setNotice(`${label} copied to clipboard.`);
    } catch {
      setNotice(`Could not copy ${label.toLowerCase()}.`);
    }
  };

  const openExternal = (href: string) => {
    void triggerHaptic("warning", hapticsEnabled);
    void Linking.openURL(href).catch(() => {});
  };

  const handleExportPdf = async () => {
    if (!packet) return;
    setExporting(true);
    const res = await exportComplaintPacketPdf(packet);
    setExporting(false);
    setNotice(res.message);
    void triggerHaptic(res.ok ? "success" : "warning", hapticsEnabled);
  };

  const toggleChannel = (channel: SubmittedChannel) => {
    setSelectedChannels((prev) =>
      prev.includes(channel) ? prev.filter((c) => c !== channel) : [...prev, channel],
    );
  };

  const handleSaveTracking = () => {
    if (!item) return;
    let derivedStatus: ComplaintSubmissionStatus = "packet_ready";
    if (selectedChannels.includes("cybercrime_portal")) {
      derivedStatus = "submitted";
    } else if (selectedChannels.includes("helpline_1930")) {
      derivedStatus = "reported_1930";
    } else if (selectedChannels.includes("bank_dispute")) {
      derivedStatus = "bank_disputed";
    } else if (selectedChannels.includes("platform_report")) {
      derivedStatus = "platform_reported";
    }

    updateCaseComplaintTracking(item.id, {
      complaintStatus: derivedStatus,
      submittedChannels: selectedChannels,
      complaintRefNo: refNo,
    });
    void triggerHaptic("success", hapticsEnabled);
    setNotice("Submission status saved to Cases tab.");
  };

  return (
    <AmbientBackground>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scroll,
          {
            paddingTop: Math.max(insets.top, 12) + spacing.md,
            paddingBottom: Math.max(insets.bottom, 16) + spacing.xxl,
            paddingHorizontal: horizontalPadding,
          },
        ]}
      >
        <View style={[styles.container, { maxWidth: contentMaxWidth }]}>
          <View style={styles.topBar}>
            <Pressable
              onPress={() => router.back()}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              style={styles.backRow}
            >
              <Ionicons name="arrow-back" size={20} color={colors.text} />
              <Text style={styles.backLabel}>Back</Text>
            </Pressable>
            <EvidenceChip label="User Reviews & Files" tone="lime" icon="shield-checkmark-outline" />
          </View>

          <View style={styles.head}>
            <Text style={styles.eyebrow}>COMPLAINT PACKET</Text>
            <Text
              style={[styles.title, { fontSize: scaleFont(25), lineHeight: scaleFont(31) }]}
              accessibilityRole="header"
            >
              Review & <Text style={styles.orangeText}>Report</Text>
            </Text>
          </View>

          {!item ? (
            <GlassCard padding="lg">
              <Text style={styles.bodyText}>Case not found or deleted.</Text>
            </GlassCard>
          ) : item.userConfirmedScammer !== true || !packet ? (
            <ScamConfirmationCard caseItem={item} />
          ) : (
            <>
              {notice ? (
                <View style={styles.noticeBox} accessibilityRole="alert">
                  <Ionicons name="checkmark-circle-outline" size={16} color={colors.lime} />
                  <Text style={styles.noticeText}>{notice}</Text>
                </View>
              ) : null}

              {/* Extra Care for Sextortion */}
              {packet.isSextortion ? (
                <GlassCard variant="elevated" accentGlow="lime" padding="md">
                  <Text style={styles.cardTitle} accessibilityRole="header">
                    Sextortion Care & Confidential Support
                  </Text>
                  <Text style={styles.bodyText}>{packet.excludeMediaNotice}</Text>
                  <View style={styles.stack}>
                    {packet.sextortionSupportResources.map((res) => (
                      <Pressable
                        key={res.title}
                        onPress={() => openExternal(res.href)}
                        style={styles.supportRow}
                        accessibilityRole="link"
                        accessibilityLabel={`${res.title}: ${res.value}`}
                      >
                        <View style={styles.supportCopy}>
                          <Text style={styles.supportName}>
                            {res.title} · {res.value}
                          </Text>
                          <Text style={styles.supportDesc}>{res.description}</Text>
                        </View>
                        <Ionicons name="open-outline" size={16} color={colors.lime} />
                      </Pressable>
                    ))}
                  </View>
                </GlassCard>
              ) : null}

              {/* Suspect Identifiers & Export PDF */}
              <GlassCard variant="elevated" accentGlow="orange" padding="md">
                <View style={styles.cardTopRow}>
                  <RiskBadge level="HIGH" score={packet.riskScore} size="sm" />
                  <Text style={styles.packetId}>{packet.packetId}</Text>
                </View>
                <Text style={styles.cardTitle}>Suspect Identifiers & Amounts</Text>
                <Text style={styles.bodyText}>
                  Verify or edit extracted details before exporting your PDF.
                </Text>

                <Text style={styles.label}>Phone Number(s)</Text>
                <TextInput
                  value={phoneInput}
                  onChangeText={setPhoneInput}
                  placeholder="e.g. +91 9876543210"
                  placeholderTextColor={colors.subtle}
                  style={styles.input}
                />

                <Text style={styles.label}>Social Handle(s)</Text>
                <TextInput
                  value={handleInput}
                  onChangeText={setHandleInput}
                  autoCapitalize="none"
                  placeholder="e.g. @unknown_cam99"
                  placeholderTextColor={colors.subtle}
                  style={styles.input}
                />

                <Text style={styles.label}>UPI ID(s)</Text>
                <TextInput
                  value={upiInput}
                  onChangeText={setUpiInput}
                  autoCapitalize="none"
                  placeholder="e.g. alert.pay@ybl"
                  placeholderTextColor={colors.subtle}
                  style={styles.input}
                />

                <Text style={styles.label}>Amount(s)</Text>
                <TextInput
                  value={amountInput}
                  onChangeText={setAmountInput}
                  placeholder="e.g. ₹15,000"
                  placeholderTextColor={colors.subtle}
                  style={styles.input}
                />

                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>Was money actually transferred / lost?</Text>
                  <Switch
                    value={moneyLost}
                    onValueChange={setMoneyLost}
                    trackColor={{ false: "rgba(255,255,255,0.16)", true: colors.danger }}
                    thumbColor={colors.text}
                    accessibilityLabel="Was money lost"
                  />
                </View>

                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>
                    I confirm this report is strictly for official authorities (1930,
                    cybercrime.gov.in, my bank, or the platform) — not for public shaming,
                    doxxing, or harassing any individual.
                  </Text>
                  <Switch
                    value={officialUseAttested}
                    onValueChange={setOfficialUseAttested}
                    trackColor={{ false: "rgba(255,255,255,0.16)", true: colors.lime }}
                    thumbColor={colors.text}
                    accessibilityLabel="Confirm official reporting use only"
                  />
                </View>

                <PrimaryButton
                  title="Export Complaint Packet as PDF"
                  icon="download-outline"
                  size="lg"
                  fullWidth
                  disabled={!officialUseAttested}
                  loading={exporting}
                  onPress={() => void handleExportPdf()}
                />
              </GlassCard>

              {/* (2) One-Tap Call to 1930 */}
              <GlassCard accentGlow={moneyLost ? "danger" : "none"} padding="md">
                <Text style={styles.cardTitle}>1. One-Tap Call to 1930 (If Money Was Lost)</Text>
                <Text style={styles.bodyText}>{packet.helpline1930Note}</Text>
                <PrimaryButton
                  title="Call 1930 Helpline Now"
                  icon="call"
                  variant={moneyLost ? "danger" : "secondary"}
                  fullWidth
                  onPress={() => openExternal("tel:1930")}
                />
              </GlassCard>

              {/* (1) cybercrime.gov.in Guidance */}
              <GlassCard padding="md">
                <Text style={styles.cardTitle}>2. Pre-Filled cybercrime.gov.in Guidance</Text>
                <Text style={styles.metaLine}>
                  Category: <Text style={styles.bold}>{packet.cybercrimeGuidance.category}</Text>
                </Text>
                <Text style={styles.metaLine}>
                  Sub-Category: <Text style={styles.bold}>{packet.cybercrimeGuidance.subCategory}</Text>
                </Text>
                <View style={styles.draftBox}>
                  <Text style={styles.draftText}>{packet.cybercrimeGuidance.narrativeText}</Text>
                </View>
                <View style={styles.rowBtns}>
                  <PrimaryButton
                    title="Copy Narrative"
                    icon="copy-outline"
                    variant="secondary"
                    size="sm"
                    onPress={() => void copyText("Portal narrative", packet.cybercrimeGuidance.narrativeText)}
                    style={styles.flexBtn}
                  />
                  <PrimaryButton
                    title="Open Portal"
                    icon="open-outline"
                    variant="secondary"
                    size="sm"
                    onPress={() => openExternal(packet.cybercrimeGuidance.portalUrl)}
                    style={styles.flexBtn}
                  />
                </View>
              </GlassCard>

              {/* (3) Bank / UPI-App Dispute Text */}
              <GlassCard padding="md">
                <Text style={styles.cardTitle}>3. Bank / UPI-App Dispute Text</Text>
                <View style={styles.draftBox}>
                  <Text style={styles.draftText}>{packet.bankDisputeText}</Text>
                </View>
                <PrimaryButton
                  title="Copy Dispute Text"
                  icon="copy-outline"
                  variant="secondary"
                  fullWidth
                  onPress={() => void copyText("Bank dispute text", packet.bankDisputeText)}
                />
              </GlassCard>

              {/* (4) Platform Reporting Steps */}
              <GlassCard padding="md">
                <Text style={styles.cardTitle}>4. Platform Reporting Steps</Text>
                <View style={styles.stack}>
                  {packet.platformSteps.map((guide) => (
                    <View key={guide.platform} style={styles.platformBox}>
                      <Text style={styles.platformName}>{guide.platform}</Text>
                      {guide.steps.map((step, i) => (
                        <Text key={i} style={styles.stepText}>
                          {i + 1}. {step}
                        </Text>
                      ))}
                    </View>
                  ))}
                </View>
              </GlassCard>

              {/* Submission Status Tracker -> Cases Tab */}
              <GlassCard variant="elevated" accentGlow="lime" padding="md">
                <Text style={styles.cardTitle} accessibilityRole="header">
                  Log Submission Status (Saved to Cases)
                </Text>
                <Text style={styles.bodyText}>
                  After you submit manually, check the channels you completed so you can track
                  follow-ups inside the Cases tab.
                </Text>
                <View style={styles.chipRow}>
                  {CHANNEL_OPTIONS.map((ch) => (
                    <EvidenceChip
                      key={ch.id}
                      label={ch.label}
                      selected={selectedChannels.includes(ch.id)}
                      onPress={() => toggleChannel(ch.id)}
                    />
                  ))}
                </View>

                <Text style={styles.label}>Acknowledgement / Ticket Ref # (optional)</Text>
                <TextInput
                  value={refNo}
                  onChangeText={setRefNo}
                  placeholder="e.g. NCRP-2026-001234"
                  placeholderTextColor={colors.subtle}
                  style={styles.input}
                />

                <PrimaryButton
                  title="Save Submission Status to Cases"
                  icon="checkmark-circle-outline"
                  fullWidth
                  onPress={handleSaveTracking}
                />
              </GlassCard>
            </>
          )}
        </View>
      </ScrollView>
    </AmbientBackground>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 1,
    alignItems: "center",
  },
  container: {
    width: "100%",
    gap: spacing.md,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  backLabel: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  head: {
    gap: spacing.xs,
  },
  eyebrow: {
    color: colors.lime,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.1,
  },
  title: {
    color: colors.text,
    fontWeight: "700",
  },
  orangeText: {
    color: colors.orange,
  },
  noticeBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.limeSoft,
    borderWidth: 1,
    borderColor: colors.limeBorder,
  },
  noticeText: {
    flex: 1,
    color: colors.mint,
    fontSize: 12,
    lineHeight: 16,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.sm,
  },
  packetId: {
    color: colors.subtle,
    fontSize: 11,
    fontWeight: "700",
  },
  cardTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
    marginBottom: spacing.xs,
  },
  bodyText: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
    marginBottom: spacing.sm,
  },
  stack: {
    gap: spacing.sm,
  },
  supportRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.sm + 2,
    borderRadius: radii.md,
    backgroundColor: "rgba(12, 9, 7, 0.56)",
    borderWidth: 1,
    borderColor: colors.limeBorder,
  },
  supportCopy: {
    flex: 1,
    gap: 2,
  },
  supportName: {
    color: colors.lime,
    fontSize: 13,
    fontWeight: "700",
  },
  supportDesc: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 15,
  },
  label: {
    color: colors.mint,
    fontSize: 11,
    fontWeight: "600",
    marginTop: spacing.xs,
  },
  input: {
    minHeight: 42,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: "rgba(12, 9, 7, 0.65)",
    color: colors.text,
    paddingHorizontal: spacing.md,
    fontSize: 13,
    marginBottom: spacing.xs,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    marginVertical: spacing.sm,
  },
  switchLabel: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  metaLine: {
    color: colors.muted,
    fontSize: 12,
    marginBottom: 4,
  },
  bold: {
    color: colors.text,
    fontWeight: "700",
  },
  draftBox: {
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "rgba(12, 9, 7, 0.68)",
    marginVertical: spacing.sm,
  },
  draftText: {
    color: colors.text,
    fontSize: 12,
    lineHeight: 18,
  },
  rowBtns: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  flexBtn: {
    flex: 1,
    minWidth: 132,
  },
  platformBox: {
    padding: spacing.sm + 2,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "rgba(12, 9, 7, 0.54)",
    gap: 3,
  },
  platformName: {
    color: colors.orange,
    fontSize: 13,
    fontWeight: "700",
  },
  stepText: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs + 2,
    marginBottom: spacing.sm,
  },
});
