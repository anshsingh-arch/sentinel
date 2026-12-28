import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { EvidenceChip } from "@/components/ui/EvidenceChip";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useApp } from "@/context/AppContext";
import { ANALYSE_PRESETS } from "@/data/mockData";
import {
  runOnDeviceOcr,
  type OcrTurnDraft,
  type SelectedScreenshot,
} from "@/services/onDeviceOcr";
import { colors, radii, spacing } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export interface OcrReviewSectionProps {
  screenshot: SelectedScreenshot | null;
  turns: OcrTurnDraft[];
  ocrNotice: string | null;
  ocrEngine: "mlkit_on_device" | "manual_review" | null;
  onScreenshotChange: (
    asset: SelectedScreenshot | null,
    turns: OcrTurnDraft[],
    notice: string | null,
    engine: "mlkit_on_device" | "manual_review" | null,
  ) => void;
  onTurnsChange: (turns: OcrTurnDraft[]) => void;
}

/**
 * Screenshot picker + on-device OCR preview & turn-by-turn human review editor.
 */
export function OcrReviewSection({
  screenshot,
  turns,
  ocrNotice,
  ocrEngine,
  onScreenshotChange,
  onTurnsChange,
}: OcrReviewSectionProps) {
  const { hapticsEnabled } = useApp();
  const [picking, setPicking] = useState(false);
  const [pickerError, setPickerError] = useState<string | null>(null);

  const pickScreenshot = async () => {
    setPickerError(null);
    setPicking(true);
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setPickerError("Gallery permission is required to select a chat screenshot.");
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        quality: 0.9,
      });

      if (result.canceled || !result.assets[0]) {
        return;
      }

      const asset = result.assets[0];
      if (asset.fileSize && asset.fileSize > MAX_IMAGE_BYTES) {
        setPickerError("Screenshot exceeds 5 MB limit. Please choose a smaller image.");
        return;
      }

      const selected: SelectedScreenshot = {
        uri: asset.uri,
        width: asset.width ?? 0,
        height: asset.height ?? 0,
        mimeType: asset.mimeType ?? "image/jpeg",
        fileSize: asset.fileSize,
      };

      const ocrResult = await runOnDeviceOcr(selected);
      void triggerHaptic("success", hapticsEnabled);
      onScreenshotChange(
        selected,
        ocrResult.turns,
        ocrResult.warning ? `${ocrResult.notice} ${ocrResult.warning}` : ocrResult.notice,
        ocrResult.engine,
      );
    } catch {
      setPickerError("Could not open screenshot picker. You can paste chat lines below instead.");
    } finally {
      setPicking(false);
    }
  };

  const loadSampleOcr = () => {
    const sample = ANALYSE_PRESETS[1];
    const sampleTurns: OcrTurnDraft[] = sample.ocrLines.map((line, idx) => ({
      id: `sample-ocr-${Date.now()}-${idx}`,
      senderRole: line.sender,
      content: line.text,
    }));
    void triggerHaptic("selection", hapticsEnabled);
    onScreenshotChange(
      null,
      sampleTurns,
      "Sample extracted chat turns loaded for review. Edit wording or speakers before analysing.",
      "manual_review",
    );
  };

  const updateTurn = (id: string, patch: Partial<OcrTurnDraft>) => {
    onTurnsChange(turns.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  };

  const moveTurn = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= turns.length) return;
    const copy = [...turns];
    const [item] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, item);
    void triggerHaptic("selection", hapticsEnabled);
    onTurnsChange(copy);
  };

  const removeTurn = (id: string) => {
    void triggerHaptic("light", hapticsEnabled);
    onTurnsChange(turns.filter((t) => t.id !== id));
  };

  const addTurn = () => {
    void triggerHaptic("light", hapticsEnabled);
    onTurnsChange([
      ...turns,
      { id: `turn-${Date.now()}`, senderRole: "counterparty", content: "" },
    ]);
  };

  return (
    <View style={styles.container}>
      <View style={styles.actionRow}>
        <PrimaryButton
          title="Upload Screenshot"
          icon="image-outline"
          variant="secondary"
          loading={picking}
          onPress={() => void pickScreenshot()}
          style={styles.pickBtn}
          accessibilityHint="Selects a chat screenshot for on-device OCR extraction"
        />
        <PrimaryButton
          title="Load Sample"
          variant="ghost"
          onPress={loadSampleOcr}
          accessibilityHint="Loads sample extracted chat lines for preview"
        />
      </View>

      {pickerError ? (
        <View style={styles.errorBox} accessibilityRole="alert">
          <Ionicons name="alert-circle-outline" size={16} color={colors.danger} />
          <Text style={styles.errorText}>{pickerError}</Text>
        </View>
      ) : null}

      {screenshot ? (
        <View style={styles.previewWrap}>
          <Image
            source={{ uri: screenshot.uri }}
            style={styles.thumbnail}
            resizeMode="cover"
            accessibilityLabel="Selected chat screenshot preview"
          />
          <View style={styles.previewMeta}>
            <EvidenceChip
              label={ocrEngine === "mlkit_on_device" ? "On-Device OCR" : "Local Review"}
              tone={ocrEngine === "mlkit_on_device" ? "lime" : "orange"}
              icon="phone-portrait-outline"
            />
            <Text style={styles.previewDim}>
              {screenshot.width > 0 ? `${screenshot.width}×${screenshot.height}px` : "Image ready"} ·
              Stays on device
            </Text>
            <Pressable
              onPress={() => onScreenshotChange(null, [], null, null)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Remove screenshot"
            >
              <Text style={styles.removeText}>Remove</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {ocrNotice ? (
        <View style={styles.noticeBox}>
          <Ionicons name="scan-circle-outline" size={18} color={colors.lime} />
          <Text style={styles.noticeText}>{ocrNotice}</Text>
        </View>
      ) : null}

      {turns.length > 0 ? (
        <View style={styles.turnsList}>
          <Text style={styles.listLabel}>Review Extracted Messages (Ordered)</Text>
          {turns.map((turn, idx) => (
            <View
              key={turn.id}
              style={[
                styles.turnCard,
                turn.senderRole === "user" ? styles.turnCardUser : undefined,
              ]}
            >
              <View style={styles.turnHeader}>
                <Pressable
                  onPress={() => {
                    void triggerHaptic("selection", hapticsEnabled);
                    updateTurn(turn.id, {
                      senderRole: turn.senderRole === "user" ? "counterparty" : "user",
                    });
                  }}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={`Turn ${idx + 1} speaker: ${turn.senderRole === "user" ? "You" : "Sender"}. Tap to switch.`}
                  style={styles.speakerPill}
                >
                  <Ionicons
                    name={turn.senderRole === "user" ? "person-outline" : "chatbubble-outline"}
                    size={12}
                    color={turn.senderRole === "user" ? colors.lime : colors.orange}
                  />
                  <Text style={styles.speakerText}>
                    {turn.senderRole === "user" ? "YOU" : "SENDER"} · TURN {idx + 1}
                  </Text>
                </Pressable>

                <View style={styles.turnControls}>
                  <Pressable
                    onPress={() => moveTurn(idx, -1)}
                    disabled={idx === 0}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel={`Move turn ${idx + 1} up`}
                  >
                    <Ionicons
                      name="arrow-up"
                      size={15}
                      color={idx === 0 ? colors.subtle : colors.muted}
                    />
                  </Pressable>
                  <Pressable
                    onPress={() => moveTurn(idx, 1)}
                    disabled={idx === turns.length - 1}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel={`Move turn ${idx + 1} down`}
                  >
                    <Ionicons
                      name="arrow-down"
                      size={15}
                      color={idx === turns.length - 1 ? colors.subtle : colors.muted}
                    />
                  </Pressable>
                  <Pressable
                    onPress={() => removeTurn(turn.id)}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete turn ${idx + 1}`}
                  >
                    <Ionicons name="trash-outline" size={15} color={colors.danger} />
                  </Pressable>
                </View>
              </View>

              <TextInput
                value={turn.content}
                onChangeText={(text) => updateTurn(turn.id, { content: text })}
                multiline
                placeholder="Type or fix the visible message line..."
                placeholderTextColor={colors.subtle}
                style={styles.turnInput}
                accessibilityLabel={`Message text for turn ${idx + 1}`}
              />
            </View>
          ))}

          <PrimaryButton
            title="Add Message Turn"
            icon="add"
            variant="ghost"
            onPress={addTurn}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    flexWrap: "wrap",
  },
  pickBtn: {
    flex: 1,
    minWidth: 165,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.sm + 2,
    borderRadius: radii.md,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  errorText: {
    flex: 1,
    color: colors.danger,
    fontSize: 12,
    lineHeight: 16,
  },
  previewWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: "rgba(12, 9, 7, 0.6)",
    borderWidth: 1,
    borderColor: colors.border,
  },
  thumbnail: {
    width: 64,
    height: 82,
    borderRadius: radii.sm,
    backgroundColor: colors.bgElevated,
  },
  previewMeta: {
    flex: 1,
    gap: 5,
  },
  previewDim: {
    color: colors.muted,
    fontSize: 11,
  },
  removeText: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: "600",
  },
  noticeBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    padding: spacing.sm + 2,
    borderRadius: radii.md,
    backgroundColor: colors.limeSoft,
    borderWidth: 1,
    borderColor: colors.limeBorder,
  },
  noticeText: {
    flex: 1,
    color: colors.mint,
    fontSize: 12,
    lineHeight: 17,
  },
  turnsList: {
    gap: spacing.sm,
  },
  listLabel: {
    color: colors.mint,
    fontSize: 12,
    fontWeight: "600",
  },
  turnCard: {
    padding: spacing.sm + 2,
    borderRadius: radii.md,
    backgroundColor: "rgba(12, 9, 7, 0.62)",
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.xs + 2,
  },
  turnCardUser: {
    borderColor: colors.limeBorder,
  },
  turnHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  speakerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderWidth: 1,
    borderColor: colors.border,
  },
  speakerText: {
    color: colors.text,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  turnControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  turnInput: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
    minHeight: 36,
    paddingVertical: 4,
  },
});
