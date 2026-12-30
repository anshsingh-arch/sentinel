import { Stack, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SplashOverlay } from "@/components/brand/SplashOverlay";
import { AppErrorBoundary } from "@/components/security/AppErrorBoundary";
import { BiometricLockOverlay } from "@/components/security/BiometricLockOverlay";
import { AppProvider, useApp } from "@/context/AppContext";
import { MonitorProvider } from "@/context/MonitorContext";
import {
  configureNotificationHandler,
  requestNotificationPermission,
  subscribeToAlertNotificationTaps,
} from "@/services/alertNotifications";
import { colors } from "@/theme/tokens";

void SplashScreen.preventAutoHideAsync().catch(() => {
  // Ignore if splash screen is already prevented.
});
configureNotificationHandler();

function RootNavigator() {
  const { hydrated, consent, auth, hasCompletedOnboarding } = useApp();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!hydrated) return;
    void SplashScreen.hideAsync().catch(() => {
      // Ignore if native splash already hid.
    });

    const top = segments[0];
    if (
      top === "privacy-policy" ||
      top === "onboarding" ||
      top === "consent" ||
      top === "monitor" ||
      top === "check-pay" ||
      top === "evidence" ||
      top === "complaint"
    ) {
      return;
    }

    // First-time launch goes directly to the website-matched Sign In page (/auth).
    if (auth.mode === "none") {
      if (top !== "auth") router.replace("/auth");
      return;
    }
    if (!consent.accepted) {
      router.replace("/consent");
      return;
    }
    if (!hasCompletedOnboarding) {
      router.replace("/onboarding");
      return;
    }
    if (top === "auth") {
      router.replace("/(tabs)");
    }
  }, [auth.mode, consent.accepted, hasCompletedOnboarding, hydrated, router, segments]);

  useEffect(() => {
    if (!hydrated || !consent.accepted) return;
    void requestNotificationPermission();
    return subscribeToAlertNotificationTaps((deepLink) => {
      router.push(deepLink as "/evidence/[id]");
    });
  }, [consent.accepted, hydrated, router]);

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
          animation: "fade",
        }}
      >
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="consent" />
        <Stack.Screen name="auth" />
        <Stack.Screen name="privacy-policy" />
        <Stack.Screen name="monitor" />
        <Stack.Screen name="check-pay" />
        <Stack.Screen name="evidence/[id]" />
        <Stack.Screen name="complaint/[id]" />
        <Stack.Screen name="(tabs)" />
      </Stack>
      <BiometricLockOverlay />
      <SplashOverlay ready={hydrated} />
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppErrorBoundary>
        <AppProvider>
          <MonitorProvider>
            <RootNavigator />
          </MonitorProvider>
        </AppProvider>
      </AppErrorBoundary>
    </SafeAreaProvider>
  );
}
