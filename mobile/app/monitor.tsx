import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AmbientBackground } from "@/components/layout/AmbientBackground";
import { EvidenceChip } from "@/components/ui/EvidenceChip";
import { GlassCard } from "@/components/ui/GlassCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { useApp } from "@/context/AppContext";
import { useMonitor } from "@/context/MonitorContext";
import { MAX_TURNS_PER_CONTACT, MONITORED_APPS } from "@/services/rollingMonitor";
import { useResponsive } from "@/theme/responsive";
import { colors, radii, spacing } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

const SAMPLE_ESCALATION = [
  "I've never trusted anyone like this before.",
  "Please keep our plan between us, don't tell your family.",
  "My card is blocked, can you send ₹20,000 tonight urgently?",
];

export default function MonitorScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { horizontalPadding, contentMaxWidth, scaleFont } = useResponsive();
  const { hapticsEnabled } = useApp();
  const {
    enabled,
    paused,
    apps,
    nativeAvailable,
    permissionGranted,
    threads,
    auditLog,
    setMasterEnabled,
    togglePaused,
    setAppEnabled,
    refreshPermission,
    openAndroidSettings,
    clearAuditLog,
    clearThread,
    simulateNotification,
  } = useMonitor();

  const [simulating, setSimulating] = useState(false);

  const isAndroid = Platform.OS === "android";
  const activeAppsCount = Object.values(apps).filter(Boolean).length;

  const statusTone = !enabled ? "neutral" : paused ? "orange" : "lime";
  const statusLabel = !enabled
    ? "Off"
    : paused
      ? "Paused"
      : `Active · ${activeAppsCount} app${activeAppsCount === 1 ? "" : "s"}`;

  const handleRunSampleSequence = async () => {
    setSimulating(true);
    try {
      for (const msg of SAMPLE_ESCALATION) {
        await simulateNotification("whatsapp", "Alex (+91 9876543210)", msg);
      }
      void triggerHaptic("warning", hapticsEnabled);
    } finally {
      setSimulating(false);
    }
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
            <EvidenceChip label={statusLabel} tone={statusTone} />
          </View>

          <View style={styles.head}>
            <Text style={styles.eyebrow}>OPT-IN TRANSPARENCY MONITOR</Text>
            <Text
              style={[styles.title, { fontSize: scaleFont(26), lineHeight: scaleFont(32) }]}
              accessibilityRole="header"
            >
              Live <Text style={styles.orangeText}>Safeguard</Text>
            </Text>
            <Text style={styles.subtitle}>
              Uses Android NotificationListenerService only for apps you explicitly toggle on.
              Zero hidden background reading, and zero screen-scraping permissions.
            </Text>
          </View>

          {/* Master Switch + Instant Pause / Turn Off */}
          <GlassCard
            variant="elevated"
            accentGlow={enabled && !paused ? "lime" : paused ? "orange" : "none"}
            padding="md"
          >
            <View style={styles.masterRow}>
              <View style={styles.masterCopy}>
                <Text style={styles.masterTitle}>Opt-In Monitoring</Text>
                <Text style={styles.masterDesc}>
                  {!enabled
                    ? "Currently off — nothing is read from notifications."
                    : paused
                      ? "Paused — notification reading is halted."
                      : "Watching selected app notifications in rolling context."}
                </Text>
              </View>
              <Switch
                value={enabled}
                onValueChange={(next) => {
                  void triggerHaptic(next ? "success" : "warning", hapticsEnabled);
                  setMasterEnabled(next);
                }}
                trackColor={{ false: "rgba(255,255,255,0.16)", true: colors.orange }}
                thumbColor={colors.text}
                accessibilityLabel="Turn opt-in notification monitoring on or off"
              />
            </View>

            {enabled ? (
              <View style={styles.quickControlRow}>
                <PrimaryButton
                  title={paused ? "Resume" : "Pause"}
                  icon={paused ? "play-outline" : "pause-outline"}
                  variant="secondary"
                  onPress={() => {
                    void triggerHaptic("selection", hapticsEnabled);
                    togglePaused();
                  }}
                  style={styles.flexBtn}
                />
                <PrimaryButton
                  title="Turn Off Now"
                  icon="power-outline"
                  variant="danger"
                  onPress={() => {
                    void triggerHaptic("warning", hapticsEnabled);
                    setMasterEnabled(false);
                  }}
                  style={styles.flexBtn}
                />
              </View>
            ) : null}
          </GlassCard>

          {/* Android 3-Step NotificationListenerService Walkthrough */}
          {Platform.OS !== "ios" ? (
            <GlassCard padding="md">
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle} accessibilityRole="header">
                  Android Permission Walkthrough
                </Text>
                <EvidenceChip
                  label={permissionGranted ? "Granted" : nativeAvailable ? "Not Granted" : "Dev Build"}
                  tone={permissionGranted ? "lime" : "orange"}
                />
              </View>

              <View style={styles.steps}>
                <View style={styles.stepRow}>
                  <Text style={styles.stepNum}>1</Text>
                  <Text style={styles.stepText}>
                    Choose only WhatsApp, Instagram, or Snapchat below (all off by default).
                  </Text>
                </View>
                <View style={styles.stepRow}>
                  <Text style={styles.stepNum}>2</Text>
                  <Text style={styles.stepText}>
                    Open Android Notification Access and switch on <Text style={styles.bold}>SENTINEL Opt-In Monitor</Text>.
                  </Text>
                </View>
                <View style={styles.stepRow}>
                  <Text style={styles.stepNum}>3</Text>
                  <Text style={styles.stepText}>
                    Return here and verify status. Turn it off or pause anytime with one tap.
                  </Text>
                </View>
              </View>

              <View style={styles.quickControlRow}>
                <PrimaryButton
                  title="Open Notification Access"
                  icon="settings-outline"
                  variant="secondary"
                  disabled={!isAndroid || !nativeAvailable}
                  onPress={() => {
                    void triggerHaptic("light", hapticsEnabled);
                    openAndroidSettings();
                  }}
                  style={styles.flexBtn}
                />
                <PrimaryButton
                  title="Verify"
                  icon="checkmark-circle-outline"
                  variant="ghost"
                  onPress={() => {
                    const ok = refreshPermission();
                    void triggerHaptic(ok ? "success" : "warning", hapticsEnabled);
                  }}
                />
              </View>

              {!nativeAvailable ? (
                <Text style={styles.devBuildNote}>
                  Native NotificationListenerService runs in an Android Expo Dev Build / APK. In
                  Expo Go or Web, use the sample button below or Share / Screenshot import.
                </Text>
              ) : null}
            </GlassCard>
          ) : null}

          {/* Per-App Toggles */}
          <GlassCard padding="md">
            <Text style={styles.cardTitle} accessibilityRole="header">
              Per-App Notification Toggles
            </Text>
            <View style={styles.appsList}>
              {MONITORED_APPS.map((app, idx) => {
                const count = auditLog.filter((entry) => entry.app === app.id).length;
                return (
                  <View key={app.id}>
                    {idx > 0 ? <View style={styles.divider} /> : null}
                    <View style={styles.appRow}>
                      <View style={styles.appIconBox}>
                        <Ionicons name={app.icon} size={20} color={apps[app.id] ? colors.lime : colors.muted} />
                      </View>
                      <View style={styles.appCopy}>
                        <Text style={styles.appTitle}>{app.label}</Text>
                        <Text style={styles.appPkg}>
                          {app.packages} · {count} read
                        </Text>
                      </View>
                      <Switch
                        value={apps[app.id]}
                        onValueChange={(next) => {
                          void triggerHaptic("selection", hapticsEnabled);
                          setAppEnabled(app.id, next);
                        }}
                        trackColor={{ false: "rgba(255,255,255,0.16)", true: colors.orange }}
                        thumbColor={colors.text}
                        accessibilityLabel={`Allow reading ${app.label} notifications`}
                      />
                    </View>
                  </View>
                );
              })}
            </View>
          </GlassCard>

          {/* Cross-Platform Share Sheet + Screenshot Import */}
          <GlassCard accentGlow="orange" padding="md">
            <Text style={styles.cardTitle} accessibilityRole="header">
              Share to Sentinel & Screenshot Import
            </Text>
            <Text style={styles.bodyText}>
              Works on both <Text style={styles.bold}>Android and iOS</Text> (including iOS where
              live notification reading is blocked by the OS sandbox). Highlight a message or take a
              screenshot inside WhatsApp, Instagram, or Snapchat → tap <Text style={styles.bold}>Share</Text> → choose <Text style={styles.bold}>Share to Sentinel</Text>.
            </Text>
            <PrimaryButton
              title="Import Screenshot Now"
              icon="image-outline"
              variant="secondary"
              fullWidth
              onPress={() => router.push({ pathname: "/(tabs)/analyse", params: { mode: "screenshot" } })}
            />
          </GlassCard>

          {/* Rolling Per-Contact Context */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle} accessibilityRole="header">
              Rolling Contact Context ({threads.length})
            </Text>
            <PrimaryButton
              title="Test Sample"
              icon="flask-outline"
              variant="ghost"
              loading={simulating}
              onPress={() => void handleRunSampleSequence()}
            />
          </View>

          {threads.length === 0 ? (
            <GlassCard padding="md">
              <Text style={styles.emptyText}>
                No rolling threads yet. Each enabled contact keeps only the last{" "}
                {MAX_TURNS_PER_CONTACT} redacted turns to detect multi-turn escalation.
              </Text>
            </GlassCard>
          ) : (
            threads.map((thread) => (
              <GlassCard key={thread.threadKey} padding="md">
                <View style={styles.cardHeader}>
                  <View style={styles.threadTitleCol}>
                    <Text style={styles.appTitle}>{thread.contactDisplay}</Text>
                    <Text style={styles.appPkg}>
                      {thread.app.toUpperCase()} · {thread.turns.length}/{MAX_TURNS_PER_CONTACT} turns
                    </Text>
                  </View>
                  <RiskBadge level={thread.latestRiskLevel} score={thread.latestRiskScore} size="sm" />
                </View>

                {thread.latestTactics.length > 0 ? (
                  <View style={styles.chipRow}>
                    {thread.latestTactics.map((t) => (
                      <EvidenceChip key={`${thread.threadKey}-${t}`} label={t} />
                    ))}
                  </View>
                ) : null}

                <Pressable
                  onPress={() => {
                    void triggerHaptic("light", hapticsEnabled);
                    clearThread(thread.threadKey);
                  }}
                  hitSlop={6}
                  style={styles.clearLink}
                  accessibilityRole="button"
                  accessibilityLabel={`Clear rolling context for ${thread.contactDisplay}`}
                >
                  <Text style={styles.clearLinkText}>Clear contact context</Text>
                </Pressable>
              </GlassCard>
            ))
          )}

          {/* Verbatim Transparency Log ("Exactly What Sentinel Read") */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle} accessibilityRole="header">
              Exactly What Was Read ({auditLog.length})
            </Text>
            {auditLog.length > 0 ? (
              <Pressable
                onPress={() => {
                  void triggerHaptic("light", hapticsEnabled);
                  clearAuditLog();
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Clear transparency read log"
              >
                <Text style={styles.clearLinkText}>Clear log</Text>
              </Pressable>
            ) : null}
          </View>

          {auditLog.length === 0 ? (
            <GlassCard padding="md">
              <Text style={styles.emptyText}>
                Nothing has been read. Every notification SENTINEL reads will appear here verbatim
                alongside the redacted text sent for analysis.
              </Text>
            </GlassCard>
          ) : (
            auditLog.map((entry) => (
              <GlassCard key={entry.id} padding="md">
                <View style={styles.cardHeader}>
                  <EvidenceChip label={entry.app.toUpperCase()} tone="neutral" />
                  <Text style={styles.appPkg}>
                    {new Date(entry.timestamp).toLocaleTimeString()}
                  </Text>
                </View>

                <Text style={styles.auditLabel}>Read from notification ({entry.contactDisplay}):</Text>
                <Text style={styles.auditRaw}>“{entry.rawText}”</Text>

                <Text style={styles.auditLabel}>Redacted text sent to backend:</Text>
                <Text style={styles.auditRedacted}>“{entry.redactedText}”</Text>

                <View style={styles.auditFooter}>
                  <Text style={styles.appPkg}>{entry.statusNote}</Text>
                  {entry.riskLevel ? (
                    <RiskBadge level={entry.riskLevel} score={entry.riskScore} size="sm" compact />
                  ) : null}
                </View>
              </GlassCard>
            ))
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
  subtitle: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
  },
  masterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  masterCopy: {
    flex: 1,
    gap: 2,
  },
  masterTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
  },
  masterDesc: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
  },
  quickControlRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  flexBtn: {
    flex: 1,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
    marginBottom: spacing.sm,
  },
  steps: {
    gap: spacing.sm,
  },
  stepRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  stepNum: {
    width: 22,
    height: 22,
    borderRadius: 99,
    textAlign: "center",
    lineHeight: 22,
    fontSize: 12,
    fontWeight: "700",
    color: colors.orangeInk,
    backgroundColor: colors.orange,
  },
  stepText: {
    flex: 1,
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
  },
  bold: {
    color: colors.text,
    fontWeight: "700",
  },
  devBuildNote: {
    color: colors.subtle,
    fontSize: 11,
    lineHeight: 16,
    marginTop: spacing.sm,
  },
  appsList: {
    gap: 2,
  },
  appRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  appIconBox: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    alignItems: "center",
    justifyContent: "center",
  },
  appCopy: {
    flex: 1,
    gap: 1,
  },
  appTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
  },
  appPkg: {
    color: colors.subtle,
    fontSize: 11,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.md,
  },
  bodyText: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: spacing.md,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: spacing.xs,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
  },
  emptyText: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
  },
  threadTitleCol: {
    flex: 1,
    gap: 1,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs + 2,
    marginBottom: spacing.sm,
  },
  clearLink: {
    alignSelf: "flex-start",
    paddingTop: 4,
  },
  clearLinkText: {
    color: colors.orange,
    fontSize: 12,
    fontWeight: "700",
  },
  auditLabel: {
    color: colors.subtle,
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginTop: spacing.xs,
  },
  auditRaw: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
  },
  auditRedacted: {
    color: colors.lime,
    fontSize: 12,
    lineHeight: 17,
  },
  auditFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
