import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

export type HapticKind = "light" | "medium" | "selection" | "success" | "warning";

/**
 * Safe cross-platform haptic feedback helper.
 * Respects user preference, skips web, and never throws unhandled rejections.
 */
export async function triggerHaptic(kind: HapticKind, enabled: boolean): Promise<void> {
  if (!enabled || Platform.OS === "web") {
    return;
  }

  try {
    switch (kind) {
      case "light":
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
      case "medium":
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        break;
      case "selection":
        await Haptics.selectionAsync();
        break;
      case "success":
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        break;
      case "warning":
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        break;
    }
  } catch {
    // Device may not support haptic engine (e.g., simulator or battery saver mode).
  }
}
