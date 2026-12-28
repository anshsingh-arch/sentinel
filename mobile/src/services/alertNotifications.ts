import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import type { RiskLevel } from "@/theme/tokens";

const ALERT_CHANNEL_ID = "sentinel-scam-alerts";
const COOLDOWN_MS = 5 * 60 * 1000;
const SCORE_ESCALATION_BYPASS = 15;

const lastNotifiedByCase = new Map<string, { timestamp: number; score: number }>();
let handlerConfigured = false;

export function configureNotificationHandler(): void {
  if (Platform.OS === "web" || handlerConfigured) return;
  handlerConfigured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  configureNotificationHandler();

  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync(ALERT_CHANNEL_ID, {
        name: "Scam & Payment Risk Alerts",
        description: "High-priority warnings when a conversation crosses SENTINEL risk thresholds.",
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 200, 250],
        lightColor: "#FF8C42",
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
      });
    }

    const existing = await Notifications.getPermissionsAsync();
    if (existing.granted) return true;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.granted;
  } catch {
    return false;
  }
}

export interface ScamAlertNotificationInput {
  caseId: string;
  riskLevel: RiskLevel;
  riskScore: number;
  category: string;
  topReason: string;
  signalCount: number;
  hasCriticalFinancialTrap?: boolean;
  forceTest?: boolean;
}

/**
 * Fires a high-priority local notification deep-linking to `/evidence/{caseId}`
 * when a conversation crosses SENTINEL's anti-false-alarm risk threshold.
 */
export async function sendScamAlertNotification(
  input: ScamAlertNotificationInput,
): Promise<{ sent: boolean; reason?: string }> {
  const meetsThreshold =
    input.forceTest ||
    ((input.riskLevel === "HIGH" || input.riskScore >= 68) &&
      (input.signalCount >= 2 || Boolean(input.hasCriticalFinancialTrap)));

  if (!meetsThreshold) {
    return { sent: false, reason: "Below alert threshold (anti-false-alarm filter)." };
  }

  const now = Date.now();
  const prev = lastNotifiedByCase.get(input.caseId);
  if (
    !input.forceTest &&
    prev &&
    now - prev.timestamp < COOLDOWN_MS &&
    input.riskScore < prev.score + SCORE_ESCALATION_BYPASS
  ) {
    return { sent: false, reason: "Suppressed by 5-minute anti-spam cooldown." };
  }

  if (Platform.OS === "web") {
    lastNotifiedByCase.set(input.caseId, { timestamp: now, score: input.riskScore });
    return { sent: false, reason: "Native notifications are mobile-only; alert added in Alerts tab." };
  }

  try {
    configureNotificationHandler();
    const granted = await requestNotificationPermission();
    if (!granted) {
      return { sent: false, reason: "Notification permission not granted." };
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title: "This person may be attempting a scam",
        body: `High risk (${input.riskScore}/100) · ${input.topReason} Tap to view evidence.`,
        sound: true,
        priority: Notifications.AndroidNotificationPriority.MAX,
        data: {
          deepLink: `/evidence/${input.caseId}`,
          caseId: input.caseId,
          category: input.category,
        },
      },
      trigger:
        Platform.OS === "android"
          ? { channelId: ALERT_CHANNEL_ID }
          : null,
    });

    lastNotifiedByCase.set(input.caseId, { timestamp: now, score: input.riskScore });
    return { sent: true };
  } catch {
    return { sent: false, reason: "Could not schedule local notification." };
  }
}

/**
 * Listens for notification taps (both foreground/background and cold launch)
 * and forwards the `/evidence/{caseId}` deep link to Expo Router.
 */
export function subscribeToAlertNotificationTaps(
  onNavigate: (deepLink: string) => void,
): () => void {
  if (Platform.OS === "web") return () => {};

  const extractLink = (response: Notifications.NotificationResponse | null): string | null => {
    const raw = response?.notification.request.content.data;
    if (raw && typeof raw === "object" && "deepLink" in raw) {
      const val = raw.deepLink;
      if (typeof val === "string" && val.startsWith("/")) {
        return val;
      }
    }
    return null;
  };

  void Notifications.getLastNotificationResponseAsync()
    .then((response) => {
      const link = extractLink(response);
      if (link) onNavigate(link);
    })
    .catch(() => {});

  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const link = extractLink(response);
    if (link) onNavigate(link);
  });

  return () => {
    sub.remove();
  };
}
