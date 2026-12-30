import AsyncStorage from "@react-native-async-storage/async-storage";

const VISITOR_STORAGE_KEY = "@sentinel_mobile_visitor_id_v1";

async function getOrCreateMobileVisitorId(): Promise<string> {
  try {
    const existing = await AsyncStorage.getItem(VISITOR_STORAGE_KEY);
    if (existing && existing.length >= 6) return existing;
    const created = `mob-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    await AsyncStorage.setItem(VISITOR_STORAGE_KEY, created);
    return created;
  } catch {
    return `mob-ephemeral-${Date.now().toString(36)}`;
  }
}

/**
 * Fire-and-forget privacy-safe usage metric ping (`visit` or `signup`) from the mobile app.
 */
export async function trackMobileUsage(
  apiBaseUrl: string,
  event: "visit" | "signup",
  userId?: string | null,
): Promise<void> {
  try {
    const visitorId = await getOrCreateMobileVisitorId();
    const base = apiBaseUrl.replace(/\/+$/, "");
    await fetch(`${base}/api/v1/metrics/track`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        visitor_id: visitorId,
        platform: "mobile",
        event,
        user_id: userId ?? null,
      }),
    });
  } catch {
    // Silent fire-and-forget.
  }
}
