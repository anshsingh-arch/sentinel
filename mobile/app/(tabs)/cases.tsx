import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { ScreenContainer } from "@/components/layout/ScreenContainer";
import { EvidenceChip } from "@/components/ui/EvidenceChip";
import { GlassCard } from "@/components/ui/GlassCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { useApp } from "@/context/AppContext";
import type { ComplaintSubmissionStatus, ThreatCategory } from "@/data/mockData";

const COMPLAINT_STATUS_LABELS: Record<ComplaintSubmissionStatus, string> = {
  not_started: "Not reported",
  packet_ready: "Packet Ready",
  submitted: "Submitted",
  reported_1930: "Called 1930",
  bank_disputed: "Bank Disputed",
  platform_reported: "Platform Reported",
};
import { useResponsive } from "@/theme/responsive";
import { colors, radii, spacing } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

type CategoryFilter = "ALL" | ThreatCategory;

const CATEGORY_FILTERS: { id: CategoryFilter; label: string }[] = [
  { id: "ALL", label: "All" },
  { id: "Financial Fraud", label: "Financial" },
  { id: "Romance Scam", label: "Romance" },
  { id: "Sextortion", label: "Sextortion" },
  { id: "Impersonation", label: "Impersonation" },
];

export default function CasesScreen() {
  const router = useRouter();
  const { cases, deleteCase, hapticsEnabled } = useApp();
  const { scaleFont } = useResponsive();

  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("ALL");
  const [expandedId, setExpandedId] = useState<string | null>(cases[0]?.id ?? null);

  const filteredCases = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cases.filter((item) => {
      if (categoryFilter !== "ALL" && item.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.tactics.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [cases, categoryFilter, query]);

  const confirmDelete = (id: string, title: string) => {
    void triggerHaptic("warning", hapticsEnabled);
    Alert.alert("Delete Case?", `Remove “${title}” and its alerts from this preview?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          deleteCase(id);
          if (expandedId === id) setExpandedId(null);
        },
      },
    ]);
  };

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>EVIDENCE ARCHIVE</Text>
        <Text
          style={[styles.title, { fontSize: scaleFont(26), lineHeight: scaleFont(32) }]}
          accessibilityRole="header"
        >
          Saved <Text style={styles.limeText}>Cases</Text>
        </Text>
        <Text style={styles.subtitle}>
          Tap any case to inspect turn-by-turn highlights, evidence quotes, and actions.
        </Text>
      </View>

      {/* Search Bar */}
      <View style={styles.searchWrap}>
        <Ionicons name="search" size={18} color={colors.subtle} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search cases or tactics..."
          placeholderTextColor={colors.subtle}
          style={styles.searchInput}
          accessibilityLabel="Search saved cases"
        />
        {query ? (
          <Pressable
            onPress={() => setQuery("")}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
          >
            <Ionicons name="close-circle" size={18} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>

      {/* Category Filter Row */}
      <View style={styles.filterRow}>
        {CATEGORY_FILTERS.map((item) => (
          <EvidenceChip
            key={item.id}
            label={item.label}
            selected={categoryFilter === item.id}
            onPress={() => setCategoryFilter(item.id)}
          />
        ))}
      </View>

      {filteredCases.length === 0 ? (
        <GlassCard padding="lg">
          <View style={styles.emptyState}>
            <Ionicons name="folder-open-outline" size={34} color={colors.muted} />
            <Text style={styles.emptyTitle}>No matching cases</Text>
            <Text style={styles.emptyBody}>
              Try clearing your search or run a new scan in the Analyse tab.
            </Text>
          </View>
        </GlassCard>
      ) : (
        <View style={styles.list}>
          {filteredCases.map((item) => {
            const expanded = expandedId === item.id;
            return (
              <GlassCard
                key={item.id}
                variant={expanded ? "elevated" : "default"}
                accentGlow={
                  expanded && item.riskLevel === "HIGH"
                    ? "danger"
                    : expanded && item.riskLevel === "MEDIUM"
                      ? "orange"
                      : "none"
                }
                padding="md"
              >
                <Pressable
                  onPress={() => {
                    void triggerHaptic("selection", hapticsEnabled);
                    setExpandedId(expanded ? null : item.id);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  accessibilityLabel={`${item.title}, ${item.riskLevel} risk score ${item.riskScore}`}
                  accessibilityHint={expanded ? "Collapses case details" : "Expands transcript and evidence"}
                >
                  <View style={styles.cardTop}>
                    <RiskBadge level={item.riskLevel} score={item.riskScore} size="sm" />
                    <View style={styles.rightTop}>
                      <Text style={styles.timeText}>{item.createdAt}</Text>
                      <Ionicons
                        name={expanded ? "chevron-up" : "chevron-down"}
                        size={16}
                        color={colors.muted}
                      />
                    </View>
                  </View>

                  <Text style={styles.cardTitle}>{item.title}</Text>
                  <Text style={styles.cardMeta}>
                    {item.category} · {item.sourceChannel} · {item.stage}
                  </Text>

                  <View style={styles.chipRow}>
                    {item.tactics.map((tactic) => (
                      <EvidenceChip key={tactic} label={tactic} />
                    ))}
                    {item.complaintStatus && item.complaintStatus !== "not_started" ? (
                      <EvidenceChip
                        label={COMPLAINT_STATUS_LABELS[item.complaintStatus]}
                        tone="lime"
                        icon="document-text-outline"
                      />
                    ) : null}
                  </View>
                </Pressable>

                {expanded ? (
                  <View style={styles.detailWrap}>
                    <Text style={styles.summaryText}>{item.summary}</Text>

                    <Text style={styles.detailHead}>Conversation Timeline</Text>
                    <View style={styles.timeline}>
                      {item.messages.map((msg) => (
                        <View
                          key={msg.id}
                          style={[
                            styles.msgBubble,
                            msg.sender === "user" ? styles.msgUser : undefined,
                            msg.flagged ? styles.msgFlagged : undefined,
                          ]}
                        >
                          <Text style={styles.msgText}>{msg.text}</Text>
                          <Text
                            style={[
                              styles.msgMeta,
                              msg.flagged ? { color: colors.orange } : undefined,
                            ]}
                          >
                            {msg.sender === "user" ? "You" : "Sender"} · {msg.time}
                            {msg.tactic ? ` · ${msg.tactic}` : ""}
                          </Text>
                        </View>
                      ))}
                    </View>

                    <Text style={styles.detailHead}>Recommended Actions</Text>
                    {item.safetyActions.map((act, idx) => (
                      <View key={idx} style={styles.actionRow}>
                        <Ionicons name="shield-outline" size={14} color={colors.lime} />
                        <Text style={styles.actionText}>{act}</Text>
                      </View>
                    ))}

                    {item.complaintRefNo ? (
                      <Text style={styles.actionText}>
                        Complaint Ref #: {item.complaintRefNo}
                      </Text>
                    ) : null}

                    {item.userConfirmedScammer ? (
                      <PrimaryButton
                        title="Open Complaint Packet & Status"
                        icon="document-text-outline"
                        variant="secondary"
                        onPress={() => router.push(`/complaint/${item.id}` as "/complaint/[id]")}
                        style={styles.deleteBtn}
                      />
                    ) : item.riskLevel === "HIGH" ? (
                      <PrimaryButton
                        title="Review Evidence & Confirm Scam"
                        icon="shield-checkmark-outline"
                        variant="secondary"
                        onPress={() => router.push(`/evidence/${item.id}` as "/evidence/[id]")}
                        style={styles.deleteBtn}
                      />
                    ) : null}

                    <PrimaryButton
                      title="Delete Case"
                      variant="danger"
                      icon="trash-outline"
                      onPress={() => confirmDelete(item.id, item.title)}
                      style={styles.deleteBtn}
                    />
                  </View>
                ) : null}
              </GlassCard>
            );
          })}
        </View>
      )}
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
  limeText: {
    color: colors.lime,
  },
  subtitle: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    minHeight: 46,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: "rgba(255, 255, 255, 0.04)",
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    paddingVertical: spacing.sm,
  },
  filterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs + 2,
  },
  list: {
    gap: spacing.md,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  rightTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  timeText: {
    color: colors.subtle,
    fontSize: 11,
    fontWeight: "600",
  },
  cardTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
  },
  cardMeta: {
    color: colors.muted,
    fontSize: 12,
    marginTop: 2,
    marginBottom: spacing.sm,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs + 2,
  },
  detailWrap: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.sm,
  },
  summaryText: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
  },
  detailHead: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "700",
    marginTop: spacing.xs,
  },
  timeline: {
    gap: spacing.sm,
  },
  msgBubble: {
    padding: spacing.sm + 2,
    borderRadius: radii.md,
    backgroundColor: "rgba(12, 9, 7, 0.58)",
    borderWidth: 1,
    borderColor: colors.border,
    maxWidth: "92%",
    gap: 3,
  },
  msgUser: {
    alignSelf: "flex-end",
  },
  msgFlagged: {
    borderColor: colors.orangeBorder,
    backgroundColor: "rgba(255, 140, 66, 0.1)",
  },
  msgText: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
  },
  msgMeta: {
    color: colors.subtle,
    fontSize: 10,
    fontWeight: "600",
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  actionText: {
    flex: 1,
    color: colors.text,
    fontSize: 12,
    lineHeight: 17,
  },
  deleteBtn: {
    marginTop: spacing.sm,
  },
  emptyState: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
  },
  emptyBody: {
    color: colors.muted,
    fontSize: 13,
    textAlign: "center",
  },
});
