import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import { useApp } from "@/context/AppContext";
import { sendScamAlertNotification } from "@/services/alertNotifications";
import { analyseConversationApi, mapApiResponseToCase } from "@/services/analyseApi";
import { analyzeFinancialText } from "@/services/financialRisk";
import {
  appendTurnToThread,
  buildRedactedRollingPayload,
  buildThreadKey,
  isDuplicateNotification,
  MAX_AUDIT_LOG,
  type ContactRollingThread,
  type MonitorAppId,
  type ReadAuditEntry,
} from "@/services/rollingMonitor";
import {
  drainNativeBufferedEvents,
  isNativeNotificationMonitorAvailable,
  isNotificationPermissionGranted,
  openNotificationSettings,
  subscribeToNotificationMessages,
  syncNativeMonitorConfig,
  type NotificationMessageEvent,
} from "../../modules/sentinel-notification-monitor";

const MONITOR_CFG_KEY = "@sentinel_monitor_cfg_v1";

interface PersistedMonitorConfig {
  enabled: boolean;
  paused: boolean;
  apps: Record<MonitorAppId, boolean>;
}

const DEFAULT_CFG: PersistedMonitorConfig = {
  enabled: false,
  paused: false,
  apps: {
    whatsapp: false,
    instagram: false,
    snapchat: false,
  },
};

interface MonitorContextValue extends PersistedMonitorConfig {
  nativeAvailable: boolean;
  permissionGranted: boolean;
  threads: ContactRollingThread[];
  auditLog: ReadAuditEntry[];
  setMasterEnabled: (enabled: boolean) => void;
  togglePaused: () => void;
  setAppEnabled: (app: MonitorAppId, enabled: boolean) => void;
  refreshPermission: () => boolean;
  openAndroidSettings: () => boolean;
  clearAuditLog: () => void;
  clearThread: (threadKey: string) => void;
  clearAllMonitorData: () => void;
  simulateNotification: (app: MonitorAppId, contact: string, text: string) => Promise<void>;
}

const MonitorContext = createContext<MonitorContextValue | null>(null);

export function MonitorProvider({ children }: { children: React.ReactNode }) {
  const { apiBaseUrl, retentionPolicy, mutedContacts, addCase } = useApp();
  const [cfg, setCfg] = useState<PersistedMonitorConfig>(DEFAULT_CFG);
  const [permissionGranted, setPermissionGranted] = useState<boolean>(false);
  const [threads, setThreads] = useState<ContactRollingThread[]>([]);
  const [auditLog, setAuditLog] = useState<ReadAuditEntry[]>([]);

  const threadsRef = useRef<ContactRollingThread[]>(threads);
  const cfgRef = useRef<PersistedMonitorConfig>(cfg);
  threadsRef.current = threads;
  cfgRef.current = cfg;

  const nativeAvailable = isNativeNotificationMonitorAvailable();

  const persistAndSync = useCallback((next: PersistedMonitorConfig) => {
    setCfg(next);
    cfgRef.current = next;
    void AsyncStorage.setItem(MONITOR_CFG_KEY, JSON.stringify(next)).catch(() => {});
    syncNativeMonitorConfig({
      enabled: next.enabled,
      paused: next.paused,
      whatsapp: next.apps.whatsapp,
      instagram: next.apps.instagram,
      snapchat: next.apps.snapchat,
    });
  }, []);

  const refreshPermission = useCallback((): boolean => {
    const granted = isNotificationPermissionGranted();
    setPermissionGranted(granted);
    return granted;
  }, []);

  const processEvent = useCallback(
    async (event: NotificationMessageEvent, allowWhenDisabled = false) => {
      const current = cfgRef.current;
      if (!allowWhenDisabled && (!current.enabled || current.paused || !current.apps[event.app])) {
        return;
      }

      const key = buildThreadKey(event.app, event.contact);
      const existing = threadsRef.current.find((t) => t.threadKey === key);
      if (isDuplicateNotification(existing, event.text, event.timestamp)) {
        return;
      }

      const { thread, redactedText } = appendTurnToThread(
        existing,
        event.app,
        event.contact,
        event.text,
        event.timestamp,
        event.id,
      );

      setThreads((prev) => {
        const rest = prev.filter((item) => item.threadKey !== thread.threadKey);
        return [thread, ...rest];
      });

      let sentToBackend = false;
      let statusNote = "Kept local — offline or server unreachable";
      let riskLevel = thread.latestRiskLevel;
      let riskScore = thread.latestRiskScore;
      let tactics = thread.latestTactics;

      const finRisk = analyzeFinancialText(thread.turns.map((t) => t.rawText).join("\n"));

      try {
        const payload = buildRedactedRollingPayload(thread);
        const res = await analyseConversationApi(apiBaseUrl, payload, { timeoutMs: 25_000 });
        sentToBackend = true;
        riskLevel = finRisk.score > res.risk_score ? finRisk.riskLevel : res.risk_level;
        riskScore = Math.max(res.risk_score, finRisk.score);
        tactics = Array.from(
          new Set([
            ...res.manipulation_tactics,
            ...finRisk.reasons.map((r) => r.label),
          ]),
        ).slice(0, 4);
        statusNote = `Analysed ${thread.turns.length}-turn rolling window`;

        if (riskLevel !== "LOW" && retentionPolicy !== "dont_store") {
          const savedCase = mapApiResponseToCase(
            { ...res, risk_level: riskLevel, risk_score: riskScore },
            payload.messages ?? [],
          );
          addCase(savedCase);

          if (!mutedContacts.includes(thread.threadKey)) {
            void sendScamAlertNotification({
              caseId: savedCase.id,
              riskLevel,
              riskScore,
              category: savedCase.category,
              topReason:
                finRisk.reasons[0]?.label ??
                res.message_evidence[0]?.trigger_label ??
                savedCase.category,
              signalCount: tactics.length,
              hasCriticalFinancialTrap: finRisk.shouldPauseInterstitial,
            });
          }
        }
      } catch {
        if (finRisk.shouldPauseInterstitial) {
          riskLevel = finRisk.riskLevel;
          riskScore = finRisk.score;
          tactics = finRisk.reasons.map((r) => r.label).slice(0, 4);
          statusNote = "Offline financial trap check triggered";
        }
      }

      setThreads((prev) =>
        prev.map((item) =>
          item.threadKey === thread.threadKey
            ? {
                ...item,
                latestRiskLevel: riskLevel,
                latestRiskScore: riskScore,
                latestTactics: tactics,
              }
            : item,
        ),
      );

      const entry: ReadAuditEntry = {
        id: event.id,
        timestamp: event.timestamp,
        app: event.app,
        contactDisplay: event.contact,
        rawText: event.text,
        redactedText,
        sentToBackend,
        statusNote,
        riskLevel,
        riskScore,
        tactics,
      };

      setAuditLog((prev) => [entry, ...prev].slice(0, MAX_AUDIT_LOG));
    },
    [addCase, apiBaseUrl, mutedContacts, retentionPolicy],
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const raw = await AsyncStorage.getItem(MONITOR_CFG_KEY);
        if (raw && active) {
          const parsed = JSON.parse(raw) as Partial<PersistedMonitorConfig>;
          const merged: PersistedMonitorConfig = {
            enabled: Boolean(parsed.enabled),
            paused: Boolean(parsed.paused),
            apps: {
              whatsapp: Boolean(parsed.apps?.whatsapp),
              instagram: Boolean(parsed.apps?.instagram),
              snapchat: Boolean(parsed.apps?.snapchat),
            },
          };
          setCfg(merged);
          cfgRef.current = merged;
          syncNativeMonitorConfig({
            enabled: merged.enabled,
            paused: merged.paused,
            whatsapp: merged.apps.whatsapp,
            instagram: merged.apps.instagram,
            snapchat: merged.apps.snapchat,
          });
        }
      } catch {
        // Safe fallback to opt-in defaults.
      }
      if (active) {
        refreshPermission();
        const buffered = drainNativeBufferedEvents();
        for (const evt of buffered) {
          await processEvent(evt);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [processEvent, refreshPermission]);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const unsubscribe = subscribeToNotificationMessages((evt) => {
      void processEvent(evt);
    });
    const appSub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        refreshPermission();
        const buffered = drainNativeBufferedEvents();
        for (const evt of buffered) {
          void processEvent(evt);
        }
      }
    });
    return () => {
      unsubscribe();
      appSub.remove();
    };
  }, [processEvent, refreshPermission]);

  const setMasterEnabled = useCallback(
    (enabled: boolean) => {
      persistAndSync({ ...cfgRef.current, enabled, paused: enabled ? false : cfgRef.current.paused });
    },
    [persistAndSync],
  );

  const togglePaused = useCallback(() => {
    persistAndSync({ ...cfgRef.current, paused: !cfgRef.current.paused });
  }, [persistAndSync]);

  const setAppEnabled = useCallback(
    (app: MonitorAppId, enabled: boolean) => {
      persistAndSync({
        ...cfgRef.current,
        apps: { ...cfgRef.current.apps, [app]: enabled },
      });
    },
    [persistAndSync],
  );

  const clearAuditLog = useCallback(() => {
    setAuditLog([]);
  }, []);

  const clearThread = useCallback((threadKey: string) => {
    setThreads((prev) => prev.filter((item) => item.threadKey !== threadKey));
  }, []);

  const clearAllMonitorData = useCallback(() => {
    persistAndSync(DEFAULT_CFG);
    setThreads([]);
    setAuditLog([]);
  }, [persistAndSync]);

  const simulateNotification = useCallback(
    async (app: MonitorAppId, contact: string, text: string) => {
      const evt: NotificationMessageEvent = {
        id: `sim-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        app,
        packageName:
          app === "whatsapp"
            ? "com.whatsapp"
            : app === "instagram"
              ? "com.instagram.android"
              : "com.snapchat.android",
        contact,
        text,
        timestamp: Date.now(),
      };
      await processEvent(evt, true);
    },
    [processEvent],
  );

  const value = useMemo<MonitorContextValue>(
    () => ({
      ...cfg,
      nativeAvailable,
      permissionGranted,
      threads,
      auditLog,
      setMasterEnabled,
      togglePaused,
      setAppEnabled,
      refreshPermission,
      openAndroidSettings: openNotificationSettings,
      clearAuditLog,
      clearThread,
      clearAllMonitorData,
      simulateNotification,
    }),
    [
      cfg,
      nativeAvailable,
      permissionGranted,
      threads,
      auditLog,
      setMasterEnabled,
      togglePaused,
      setAppEnabled,
      refreshPermission,
      clearAuditLog,
      clearThread,
      clearAllMonitorData,
      simulateNotification,
    ],
  );

  return <MonitorContext.Provider value={value}>{children}</MonitorContext.Provider>;
}

export function useMonitor(): MonitorContextValue {
  const ctx = useContext(MonitorContext);
  if (!ctx) {
    throw new Error("useMonitor must be used inside <MonitorProvider />");
  }
  return ctx;
}
