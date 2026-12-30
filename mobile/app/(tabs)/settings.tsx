import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Linking, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { WolfLogo } from "@/components/brand/WolfLogo";
import { ScreenContainer } from "@/components/layout/ScreenContainer";
import { EvidenceChip } from "@/components/ui/EvidenceChip";
import { GlassCard } from "@/components/ui/GlassCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useApp, type RetentionPolicy } from "@/context/AppContext";
import { useMonitor } from "@/context/MonitorContext";
import { INDIA_EMERGENCY_RESOURCES } from "@/data/mockData";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { authenticateBiometric, checkBiometricCapability } from "@/services/biometrics";
import { trackEvent } from "@/services/analytics";
import { exportUserDataPdf } from "@/services/dataExport";
import { useResponsive } from "@/theme/responsive";
import { colors, radii, spacing } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

const RETENTION_CHOICES: { id: RetentionPolicy; label: string }[] = [
  { id: "dont_store", label: "Don't Store" },
  { id: "30_days", label: "30 Days" },
  { id: "until_deleted", label: "Until Deleted" },
];

export default function SettingsScreen() {
  const router = useRouter();
  const { scaleFont } = useResponsive();
  const { osReducedMotion } = useReducedMotion();
  const {
    auth,
    consent,
    cases,
    alerts,
    retentionPolicy,
    setRetentionPolicy,
    hapticsEnabled,
    setHapticsEnabled,
    reduceMotionOverride,
    setReduceMotionOverride,
    biometricLockEnabled,
    setBiometricLockEnabled,
    apiBaseUrl,
    signOut,
    signOutAllDevices,
    deleteAllData,
  } = useApp();
  const { clearAllMonitorData } = useMonitor();

  const [bioLabel, setBioLabel] = useState("Fingerprint Unlock");
  const [bioEnrolled, setBioEnrolled] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busyExport, setBusyExport] = useState(false);
  const [busyDelete, setBusyDelete] = useState(false);

  useEffect(() => {
    void checkBiometricCapability().then((cap) => {
      setBioLabel(cap.label);
      setBioEnrolled(cap.available && cap.enrolled);
    });
  }, []);

  const handleToggleBiometrics = async (next: boolean) => {
    if (!next) {
      setBiometricLockEnabled(false);
      void triggerHaptic("light", hapticsEnabled);
      return;
    }
    const cap = await checkBiometricCapability();
    if (!cap.available || !cap.enrolled) {
      setStatusMsg(
        cap.available
          ? `Enroll ${cap.label} in your device settings first.`
          : "Biometric hardware is unavailable on this device/browser.",
      );
      return;
    }
    const verify = await authenticateBiometric(
      cap.hasFingerprint
        ? "Touch your fingerprint sensor to enable SENTINEL lock"
        : `Confirm ${cap.label} to enable app lock`,
    );
    if (verify.success) {
      setBiometricLockEnabled(true);
      setStatusMsg(`${cap.label} app lock enabled.`);
      void triggerHaptic("success", hapticsEnabled);
    } else {
      setStatusMsg(verify.error ?? "Biometric verification cancelled.");
    }
  };

  const handleExport = async () => {
    setBusyExport(true);
    setStatusMsg(null);
    const res = await exportUserDataPdf(
      {
        exportedAt: new Date().toISOString(),
        actReference: "Digital Personal Data Protection Act, 2023 (India) — Section 11",
        account: { mode: auth.mode, identifier: auth.identifier },
        retentionPolicy,
        consent,
        localCases: cases,
        localAlerts: alerts,
      },
      apiBaseUrl,
      auth.accessToken,
    );
    setBusyExport(false);
    setStatusMsg(res.message);
    if (res.ok) {
      trackEvent("data_exported", { screen: "settings" });
    }
    void triggerHaptic(res.ok ? "success" : "warning", hapticsEnabled);
  };

  const handleDeleteAll = () => {
    void triggerHaptic("warning", hapticsEnabled);
    Alert.alert(
      "Delete All Data?",
      "Permanently erase all encrypted local cases, keys, alerts, and synced backend records?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete Everything",
          style: "destructive",
          onPress: () => {
            setBusyDelete(true);
            clearAllMonitorData();
            void deleteAllData()
              .then(({ backendDeleted }) => {
                setStatusMsg(
                  backendDeleted
                    ? "All local encrypted data and synced account records were deleted."
                    : "Local data wiped. Server deletion could not be reached right now.",
                );
              })
              .finally(() => setBusyDelete(false));
          },
        },
      ],
    );
  };

  const handleSignOut = async () => {
    await signOut();
    router.replace("/auth");
  };

  const openResource = (href: string) => {
    void triggerHaptic("light", hapticsEnabled);
    void Linking.openURL(href).catch(() => {});
  };

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>PRIVACY & ACCOUNT</Text>
        <Text
          style={[styles.title, { fontSize: scaleFont(26), lineHeight: scaleFont(32) }]}
          accessibilityRole="header"
        >
          App <Text style={styles.orangeText}>Settings</Text>
        </Text>
      </View>

      {/* Account Card */}
      <GlassCard variant="elevated" accentGlow="lime" padding="md">
        <View style={styles.profileRow}>
          <View style={styles.avatarRing}>
            <WolfLogo size={28} />
          </View>
          <View style={styles.profileText}>
            <Text style={styles.profileName}>
              {auth.identifier ?? "Not signed in"}
            </Text>
            <Text style={styles.profileSub}>
              {auth.mode === "supabase"
                ? "Verified Supabase account"
                : "Encrypted local-only mode"}
            </Text>
          </View>
          <EvidenceChip
            label={auth.mode === "supabase" ? "Signed In" : "Local"}
            tone={auth.mode === "supabase" ? "lime" : "orange"}
          />
        </View>
        <View style={styles.profileActions}>
          <PrimaryButton
            title={auth.mode === "supabase" ? "Sign Out" : "Sign In with Phone / Email"}
            variant="secondary"
            icon={auth.mode === "supabase" ? "log-out-outline" : "log-in-outline"}
            fullWidth
            onPress={() => void handleSignOut()}
          />
          {auth.mode === "supabase" ? (
            <PrimaryButton
              title="Sign Out All Devices"
              variant="ghost"
              icon="lock-closed-outline"
              size="sm"
              fullWidth
              onPress={() => {
                void signOutAllDevices().then(() => router.replace("/auth"));
              }}
            />
          ) : null}
        </View>
      </GlassCard>

      {statusMsg ? (
        <View style={styles.statusBanner} accessibilityRole="alert">
          <Ionicons name="information-circle-outline" size={16} color={colors.lime} />
          <Text style={styles.statusBannerText}>{statusMsg}</Text>
        </View>
      ) : null}

      {/* DPDP Privacy, Retention, Export & Delete */}
      <Text style={styles.sectionLabel} accessibilityRole="header">
        DPDP Act 2023 · Data Controls
      </Text>
      <GlassCard padding="md">
        <View style={styles.retentionBlock}>
          <Text style={styles.settingTitle}>Data Retention Choice</Text>
          <Text style={styles.settingDesc}>
            Stored conversations are encrypted at rest with a per-device key (and AES-256-GCM on
            server).
          </Text>
          <View style={styles.chipRow}>
            {RETENTION_CHOICES.map((opt) => (
              <EvidenceChip
                key={opt.id}
                label={opt.label}
                selected={retentionPolicy === opt.id}
                onPress={() => setRetentionPolicy(opt.id)}
              />
            ))}
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.settingRow}>
          <View style={styles.settingText}>
            <Text style={styles.settingTitle}>{bioLabel}</Text>
            <Text style={styles.settingDesc}>
              {bioEnrolled
                ? `Requires ${bioLabel} on app launch and when returning from background.`
                : "Enroll Fingerprint or Face ID in phone settings to enable."}
            </Text>
          </View>
          <Switch
            value={biometricLockEnabled}
            onValueChange={(v) => void handleToggleBiometrics(v)}
            trackColor={{ false: "rgba(255,255,255,0.16)", true: colors.orange }}
            thumbColor={colors.text}
            accessibilityLabel={`Toggle ${bioLabel}`}
          />
        </View>

        <View style={styles.divider} />

        <View style={styles.btnStack}>
          <PrimaryButton
            title="Check Before You Pay (UPI / Link)"
            variant="secondary"
            icon="cash-outline"
            fullWidth
            onPress={() => router.push("/check-pay")}
          />
          <PrimaryButton
            title="Read Privacy Policy"
            variant="secondary"
            icon="document-text-outline"
            fullWidth
            onPress={() => router.push("/privacy-policy")}
          />
          <PrimaryButton
            title="Export My Data (PDF)"
            variant="secondary"
            icon="document-outline"
            loading={busyExport}
            fullWidth
            onPress={() => void handleExport()}
          />
          <PrimaryButton
            title="Delete All My Data"
            variant="danger"
            icon="trash-outline"
            loading={busyDelete}
            fullWidth
            onPress={handleDeleteAll}
          />
        </View>
      </GlassCard>

      {/* Accessibility & Motion */}
      <Text style={styles.sectionLabel} accessibilityRole="header">
        Experience
      </Text>
      <GlassCard padding="md">
        <View style={styles.settingRow}>
          <View style={styles.settingText}>
            <Text style={styles.settingTitle}>Haptic Feedback</Text>
            <Text style={styles.settingDesc}>
              Subtle tactile taps on scans, swipes, and alerts.
            </Text>
          </View>
          <Switch
            value={hapticsEnabled}
            onValueChange={(value) => {
              setHapticsEnabled(value);
              if (value) void triggerHaptic("light", true);
            }}
            trackColor={{ false: "rgba(255,255,255,0.16)", true: colors.orange }}
            thumbColor={colors.text}
            accessibilityLabel="Enable haptic feedback"
          />
        </View>

        <View style={styles.divider} />

        <View style={styles.settingRow}>
          <View style={styles.settingText}>
            <Text style={styles.settingTitle}>Reduce Motion</Text>
            <Text style={styles.settingDesc}>
              {osReducedMotion
                ? "OS Reduce Motion is active — animations paused."
                : "Pause 3D rotation & spring animations."}
            </Text>
          </View>
          <Switch
            value={reduceMotionOverride || osReducedMotion}
            disabled={osReducedMotion}
            onValueChange={(value) => {
              void triggerHaptic("selection", hapticsEnabled);
              setReduceMotionOverride(value);
            }}
            trackColor={{ false: "rgba(255,255,255,0.16)", true: colors.orange }}
            thumbColor={colors.text}
            accessibilityLabel="Reduce motion"
          />
        </View>
      </GlassCard>

      {/* India Cybercrime Safety Directory */}
      <Text style={styles.sectionLabel} accessibilityRole="header">
        India Safety Directory
      </Text>
      <View style={styles.resourceList}>
        {INDIA_EMERGENCY_RESOURCES.map((res) => (
          <Pressable
            key={res.id}
            onPress={() => openResource(res.href)}
            accessibilityRole="link"
            accessibilityLabel={`${res.title}, ${res.value}`}
            style={({ pressed }) => (pressed ? styles.pressed : undefined)}
          >
            <GlassCard padding="md">
              <View style={styles.resourceRow}>
                <View style={styles.resourceIcon}>
                  <Ionicons
                    name={res.actionType === "tel" ? "call-outline" : "globe-outline"}
                    size={18}
                    color={res.id === "helpline-1930" ? colors.danger : colors.orange}
                  />
                </View>
                <View style={styles.resourceText}>
                  <Text style={styles.resourceTitle}>{res.title}</Text>
                  <Text style={styles.resourceValue}>{res.value}</Text>
                  <Text style={styles.resourceDesc}>{res.description}</Text>
                </View>
                <Ionicons name="open-outline" size={16} color={colors.subtle} />
              </View>
            </GlassCard>
          </Pressable>
        ))}
      </View>

      <PrimaryButton
        title="Replay Interactive Tutorial"
        variant="secondary"
        icon="sparkles-outline"
        fullWidth
        onPress={() => {
          void triggerHaptic("light", hapticsEnabled);
          router.push("/onboarding");
        }}
      />

      <Text style={styles.disclaimer}>
        SENTINEL is an early-warning support tool — not law enforcement or legal advice. For
        active fraud or extortion in India, call 1930 or report at cybercrime.gov.in.
      </Text>

      <Text style={styles.footerCredit}>
        © 2026 SENTINEL · Built by <Text style={styles.footerAuthor}>Ansh Singh</Text>
      </Text>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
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
    letterSpacing: -0.4,
  },
  orangeText: {
    color: colors.orange,
  },
  profileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  profileActions: {
    marginTop: spacing.md,
  },
  avatarRing: {
    width: 48,
    height: 48,
    borderRadius: radii.pill,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.limeBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  profileText: {
    flex: 1,
    gap: 2,
  },
  profileName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
  },
  profileSub: {
    color: colors.muted,
    fontSize: 12,
  },
  statusBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.limeSoft,
    borderWidth: 1,
    borderColor: colors.limeBorder,
  },
  statusBannerText: {
    flex: 1,
    color: colors.mint,
    fontSize: 12,
    lineHeight: 17,
  },
  sectionLabel: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginTop: spacing.xs,
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  settingText: {
    flex: 1,
    gap: 2,
  },
  settingTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
  },
  settingDesc: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 16,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.md,
  },
  retentionBlock: {
    gap: spacing.xs + 2,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs + 2,
    marginTop: spacing.xs,
  },
  btnStack: {
    gap: spacing.sm,
  },
  resourceList: {
    gap: spacing.sm,
  },
  resourceRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
  },
  resourceIcon: {
    width: 36,
    height: 36,
    borderRadius: radii.md,
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    alignItems: "center",
    justifyContent: "center",
  },
  resourceText: {
    flex: 1,
    gap: 2,
  },
  resourceTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
  },
  resourceValue: {
    color: colors.orange,
    fontSize: 12,
    fontWeight: "700",
  },
  resourceDesc: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 16,
  },
  pressed: {
    opacity: 0.78,
  },
  apiBlock: {
    gap: spacing.sm,
  },
  apiInput: {
    minHeight: 44,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: "rgba(12, 9, 7, 0.65)",
    color: colors.text,
    paddingHorizontal: spacing.md,
    fontSize: 13,
  },
  disclaimer: {
    color: colors.subtle,
    fontSize: 11,
    lineHeight: 16,
    textAlign: "center",
    marginTop: spacing.xs,
  },
  footerCredit: {
    color: colors.subtle,
    fontSize: 11,
    textAlign: "center",
    marginTop: spacing.xs,
  },
  footerAuthor: {
    color: colors.lime,
    fontWeight: "600",
  },
});
