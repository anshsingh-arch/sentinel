import * as Network from "expo-network";
import { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";

export interface NetworkStatus {
  isOnline: boolean;
  isChecking: boolean;
  refresh: () => Promise<boolean>;
}

function readWebOnline(): boolean {
  if (typeof navigator !== "undefined" && typeof navigator.onLine === "boolean") {
    return navigator.onLine;
  }
  return true;
}

/**
 * Tracks device connectivity across iOS, Android, and Web via expo-network.
 */
export function useNetworkStatus(): NetworkStatus {
  const [isOnline, setIsOnline] = useState<boolean>(
    Platform.OS === "web" ? readWebOnline() : true,
  );
  const [isChecking, setIsChecking] = useState<boolean>(false);

  const refresh = useCallback(async (): Promise<boolean> => {
    setIsChecking(true);
    try {
      if (Platform.OS === "web") {
        const online = readWebOnline();
        setIsOnline(online);
        return online;
      }
      const state = await Network.getNetworkStateAsync();
      const connected = Boolean(state.isConnected) && state.isInternetReachable !== false;
      setIsOnline(connected);
      return connected;
    } catch {
      // Avoid falsely locking users offline if query is unsupported.
      setIsOnline(true);
      return true;
    } finally {
      setIsChecking(false);
    }
  }, []);

  useEffect(() => {
    void refresh();

    if (Platform.OS === "web" && typeof window !== "undefined") {
      const onOnline = () => setIsOnline(true);
      const onOffline = () => setIsOnline(false);
      window.addEventListener("online", onOnline);
      window.addEventListener("offline", onOffline);
      return () => {
        window.removeEventListener("online", onOnline);
        window.removeEventListener("offline", onOffline);
      };
    }

    const sub = Network.addNetworkStateListener((state) => {
      const connected = Boolean(state.isConnected) && state.isInternetReachable !== false;
      setIsOnline(connected);
    });
    return () => {
      sub.remove();
    };
  }, [refresh]);

  return { isOnline, isChecking, refresh };
}
