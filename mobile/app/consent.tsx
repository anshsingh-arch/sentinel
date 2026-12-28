import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WolfLogo } from "@/components/brand/WolfLogo";
import { AmbientBackground } from "@/components/layout/AmbientBackground";
import { EvidenceChip } from "@/components/ui/EvidenceChip";
import { GlassCard } from "@/components/ui/GlassCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useApp, type RetentionPolicy, type SourcePermissions } from "@/context/AppContext";
import { PRIVACY_POLICY_VERSION } from "@/data/privacyPolicy";
import { useResponsive } from "@/theme/responsive";
import { colors, radii, spacing } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

const RETENTION_OPTIONS: {
  id: RetentionPolicy;
  title: string;
  desc: string;
  badge: string;
}[] = [
  {
    id: "dont_store",
    title: "Don't store (Ephemeral)",
    desc: "Processed in memory only. Nothing saved on device or cloud.",
    badge: "Most Private",
  },
  {
    id: "30_days",
    title: "Store for 30 days",
    desc: "Saved encrypted for 30 days, then purged automatically.",
    badge: "Recommended",
  },
  {
    id: "until_deleted",
    title: "Store until I delete",
    desc: "Kept encrypted until you remove cases or tap Delete All.",
    badge: "Full History",
  },
];

export default function ConsentScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string }>();
  const isManageMode = params.mode === "manage";
  const insets = useSafeAreaInsets();
  const { horizontalPadding, contentMaxWidth, scaleFont } = useResponsive();
  const {
    consent,
    retentionPolicy,
    auth,
    saveConsent,
    withdrawConsent,
    hapticsEnabled,
  } = useApp();

  const [permissions, setPermissions] = useState<SourcePermissions>(consent.permissions);
  const [selectedRetention, setSelectedRetention] = useState<RetentionPolicy>(retentionPolicy);
  const [acknowledged, setAcknowledged] = useState<boolean>(consent.accepted);

  const handleSave = () => {
    if (!acknowledged) return;
    void triggerHaptic("success", hapticsEnabled);
    saveConsent(permissions, selectedRetention);
    if (isManageMode) {
      router.back();
    } else if (auth.mode === "none") {
      router.replace("/auth");
    } else {
      router.replace("/(tabs)");
    }
  };

  const handleWithdraw = () => {
    void triggerHaptic("warning", hapticsEnabled);
    withdrawConsent();
    setPermissions({ pasteText: false, screenshotOcr: false, liveTurn: false });
    setSelectedRetention("dont_store");
    setAcknowledged(false);
  };

  return (
    <AmbientBackground>
      <ScrollView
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
          <View style={styles.topRow}>
            <View style={styles.brandRow}>
              <WolfLogo size={26} />
              <Text style={styles.brandText}>DPDP ACT 2023</Text>
            </View>
            {isManageMode ? (
              <Pressable
                onPress={() => router.back()}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Close consent settings"
              >
                <Ionicons name="close" size={24} color={colors.muted} />
              </Pressable>
            ) : (
              <EvidenceChip label={`v${PRIVACY_POLICY_VERSION}`} tone="lime" />
            )}
          </View>

          <View style={styles.headingBlock}>
            <Text
              style={[styles.title, { fontSize: scaleFont(26), lineHeight: scaleFont(32) }]}
              accessibilityRole="header"
            >
              Your data, <Text style={styles.orangeText}>your consent.</Text>
            </Text>
            <Text style={styles.subtitle}>
              Notice under Section 5 of India’s Digital Personal Data Protection Act, 2023. Choose
              exactly what SENTINEL may process and how long it is kept.
            </Text>
          </View>

          {/* Clear Purpose */}
          <GlassCard padding="md">
            <Text style={styles.sectionTitle} accessibilityRole="header">
              Clear Purpose of Processing
            </Text>
            <Text style={styles.bodyText}>
              We process only the messages or screenshots you explicitly submit to detect
              potential financial fraud, romance honey-traps, sextortion, impersonation, and
              manipulation tactics — never for ads, data resale, or covert monitoring of WhatsApp,
              Instagram, or Snapchat.
            </Text>
            <View style={styles.guaranteeRow}>
              <EvidenceChip label="Names & Phones Redacted" tone="lime" icon="eye-off-outline" />
              <EvidenceChip label="Encrypted Storage" tone="neutral" icon="lock-closed-outline" />
              <EvidenceChip label="Keys Server-Side Only" tone="orange" icon="server-outline" />
            </View>
          </GlassCard>

          {/* Per-Source Permissions */}
          <GlassCard padding="md">
            <Text style={styles.sectionTitle} accessibilityRole="header">
              Per-Source Permissions
            </Text>

            <View style={styles.permRow}>
              <View style={styles.permText}>
                <Text style={styles.permTitle}>Pasted & Shared Text</Text>
                <Text style={styles.permDesc}>Clipboard or Share Sheet messages you submit.</Text>
              </View>
              <Switch
                value={permissions.pasteText}
                onValueChange={(pasteText) => {
                  void triggerHaptic("selection", hapticsEnabled);
                  setPermissions((p) => ({ ...p, pasteText }));
                }}
                trackColor={{ false: "rgba(255,255,255,0.16)", true: colors.orange }}
                thumbColor={colors.text}
                accessibilityLabel="Allow analysing pasted and shared text"
              />
            </View>

            <View style={styles.divider} />

            <View style={styles.permRow}>
              <View style={styles.permText}>
                <Text style={styles.permTitle}>Screenshot OCR</Text>
                <Text style={styles.permDesc}>
                  Gallery screenshots read on-device first where supported.
                </Text>
              </View>
              <Switch
                value={permissions.screenshotOcr}
                onValueChange={(screenshotOcr) => {
                  void triggerHaptic("selection", hapticsEnabled);
                  setPermissions((p) => ({ ...p, screenshotOcr }));
                }}
                trackColor={{ false: "rgba(255,255,255,0.16)", true: colors.orange }}
                thumbColor={colors.text}
                accessibilityLabel="Allow screenshot upload and OCR"
              />
            </View>

            <View style={styles.divider} />

            <View style={styles.permRow}>
              <View style={styles.permText}>
                <Text style={styles.permTitle}>Live Turn Analysis</Text>
                <Text style={styles.permDesc}>
                  Individual replies submitted during an active conversation.
                </Text>
              </View>
              <Switch
                value={permissions.liveTurn}
                onValueChange={(liveTurn) => {
                  void triggerHaptic("selection", hapticsEnabled);
                  setPermissions((p) => ({ ...p, liveTurn }));
                }}
                trackColor={{ false: "rgba(255,255,255,0.16)", true: colors.orange }}
                thumbColor={colors.text}
                accessibilityLabel="Allow live turn analysis"
              />
            </View>
          </GlassCard>

          {/* Retention Choice */}
          <GlassCard padding="md">
            <Text style={styles.sectionTitle} accessibilityRole="header">
              Data Retention Choice
            </Text>
            <View style={styles.radioList}>
              {RETENTION_OPTIONS.map((opt) => {
                const selected = selectedRetention === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => {
                      void triggerHaptic("selection", hapticsEnabled);
                      setSelectedRetention(opt.id);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    accessibilityLabel={`${opt.title}. ${opt.desc}`}
                    style={[styles.radioCard, selected ? styles.radioCardActive : undefined]}
                  >
                    <Ionicons
                      name={selected ? "radio-button-on" : "radio-button-off"}
                      size={20}
                      color={selected ? colors.orange : colors.muted}
                    />
                    <View style={styles.radioText}>
                      <View style={styles.radioTitleRow}>
                        <Text style={styles.radioTitle}>{opt.title}</Text>
                        <Text style={styles.radioBadge}>{opt.badge}</Text>
                      </View>
                      <Text style={styles.radioDesc}>{opt.desc}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </GlassCard>

          {/* Privacy Policy Link + Explicit Checkbox */}
          <Pressable
            onPress={() => router.push("/privacy-policy")}
            accessibilityRole="link"
            accessibilityLabel="Read the full DPDP Act 2023 Privacy Policy"
            style={styles.policyLink}
          >
            <Ionicons name="document-text-outline" size={18} color={colors.lime} />
            <Text style={styles.policyLinkText}>Read Full Privacy Policy (DPDP Act 2023)</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.muted} />
          </Pressable>

          <Pressable
            onPress={() => {
              void triggerHaptic("selection", hapticsEnabled);
              setAcknowledged((v) => !v);
            }}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: acknowledged }}
            accessibilityLabel="I understand the purpose, redaction limits, and agree to the Privacy Policy"
            style={styles.checkboxRow}
          >
            <Ionicons
              name={acknowledged ? "checkbox" : "square-outline"}
              size={22}
              color={acknowledged ? colors.orange : colors.muted}
            />
            <Text style={styles.checkboxText}>
              I give free, informed consent under the DPDP Act, 2023 for the permissions selected
              above and acknowledge that SENTINEL is an early-warning tool, not proof of crime.
            </Text>
          </Pressable>

          <PrimaryButton
            title={isManageMode ? "Save Consent Choices" : "Agree & Continue"}
            icon="shield-checkmark"
            size="lg"
            fullWidth
            disabled={!acknowledged}
            onPress={handleSave}
          />

          {isManageMode ? (
            <PrimaryButton
              title="Withdraw Consent & Stop Storage"
              variant="danger"
              icon="hand-left-outline"
              fullWidth
              onPress={handleWithdraw}
            />
          ) : null}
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
    gap: spacing.lg,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  brandText: {
    color: colors.lime,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 2,
  },
  headingBlock: {
    gap: spacing.xs,
  },
  title: {
    color: colors.text,
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  orangeText: {
    color: colors.orange,
  },
  subtitle: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
    marginBottom: spacing.sm,
  },
  bodyText: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: spacing.md,
  },
  guaranteeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs + 2,
  },
  permRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  permText: {
    flex: 1,
    gap: 2,
  },
  permTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
  },
  permDesc: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 16,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.md,
  },
  radioList: {
    gap: spacing.sm,
  },
  radioCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "rgba(12, 9, 7, 0.55)",
  },
  radioCardActive: {
    borderColor: colors.orangeBorder,
    backgroundColor: colors.orangeSoft,
  },
  radioText: {
    flex: 1,
    gap: 2,
  },
  radioTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  radioTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
  },
  radioBadge: {
    color: colors.lime,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
  radioDesc: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 16,
  },
  policyLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.limeBorder,
    backgroundColor: colors.limeSoft,
  },
  policyLinkText: {
    flex: 1,
    color: colors.lime,
    fontSize: 13,
    fontWeight: "700",
  },
  checkboxRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
    paddingHorizontal: spacing.xs,
  },
  checkboxText: {
    flex: 1,
    color: colors.text,
    fontSize: 12,
    lineHeight: 18,
  },
});
