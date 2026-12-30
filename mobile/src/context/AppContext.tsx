import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type {
  AlertStatus,
  ComplaintSubmissionStatus,
  MockAlert,
  MockCase,
  SubmittedChannel,
} from "@/data/mockData";
import { PRIVACY_POLICY_VERSION } from "@/data/privacyPolicy";
import { DEFAULT_API_BASE_URL } from "@/services/analyseApi";
import { clearAnalyticsQueue, setAnalyticsEnabled, trackEvent } from "@/services/analytics";
import { clearCrashBuffer, setCrashReportingEnabled } from "@/services/crashReporting";
import { deleteBackendUserData } from "@/services/dataExport";
import { signOutSupabase } from "@/services/supabaseAuth";
import { trackMobileUsage } from "@/services/usageMetrics";
import {
  decryptLocalJson,
  destroyLocalEncryptionKey,
  encryptLocalJson,
} from "@/utils/localCrypto";

const PREFS_STORAGE_KEY = "@sentinel_mobile_prefs_v2";
const ENCRYPTED_CASES_KEY = "@sentinel_encrypted_cases_v1";
const ENCRYPTED_ALERTS_KEY = "@sentinel_encrypted_alerts_v1";
const FEEDBACK_STORAGE_KEY = "@sentinel_feedback_v1";

export type RetentionPolicy = "dont_store" | "30_days" | "until_deleted";

export interface FalseAlarmFeedback {
  id: string;
  targetId: string;
  targetType: "alert" | "case" | "analysis" | "payment_check";
  reason: string;
  category: string;
  score: number;
  createdAt: string;
}

export interface SourcePermissions {
  pasteText: boolean;
  screenshotOcr: boolean;
  liveTurn: boolean;
}

export interface DpdpConsentState {
  accepted: boolean;
  version: string;
  acceptedAt: string | null;
  permissions: SourcePermissions;
}

export interface AuthSessionState {
  mode: "none" | "supabase" | "local_private";
  userId: string | null;
  identifier: string | null;
  accessToken: string | null;
}

interface PersistedPrefs {
  hasCompletedOnboarding: boolean;
  consent: DpdpConsentState;
  retentionPolicy: RetentionPolicy;
  auth: AuthSessionState;
  hapticsEnabled: boolean;
  reduceMotionOverride: boolean;
  biometricLockEnabled: boolean;
  crashReportingEnabled: boolean;
  analyticsEnabled: boolean;
  apiBaseUrl: string;
}

const DEFAULT_CONSENT: DpdpConsentState = {
  accepted: false,
  version: PRIVACY_POLICY_VERSION,
  acceptedAt: null,
  permissions: {
    pasteText: true,
    screenshotOcr: true,
    liveTurn: true,
  },
};

const DEFAULT_AUTH: AuthSessionState = {
  mode: "none",
  userId: null,
  identifier: null,
  accessToken: null,
};

const DEFAULT_PREFS: PersistedPrefs = {
  hasCompletedOnboarding: false,
  consent: DEFAULT_CONSENT,
  retentionPolicy: "30_days",
  auth: DEFAULT_AUTH,
  hapticsEnabled: true,
  reduceMotionOverride: false,
  biometricLockEnabled: false,
  crashReportingEnabled: false,
  analyticsEnabled: false,
  apiBaseUrl: DEFAULT_API_BASE_URL,
};

interface AppContextValue extends PersistedPrefs {
  hydrated: boolean;
  ephemeralDefault: boolean;
  retentionDays: number;
  cases: MockCase[];
  alerts: MockAlert[];
  feedbackLog: FalseAlarmFeedback[];
  mutedContacts: string[];
  unreadAlertsCount: number;
  completeOnboarding: () => void;
  resetOnboarding: () => void;
  saveConsent: (permissions: SourcePermissions, retentionPolicy: RetentionPolicy) => void;
  withdrawConsent: () => void;
  setRetentionPolicy: (policy: RetentionPolicy) => void;
  setEphemeralDefault: (value: boolean) => void;
  setAuthSession: (session: AuthSessionState) => void;
  signOut: () => Promise<void>;
  signOutAllDevices: () => Promise<void>;
  setHapticsEnabled: (value: boolean) => void;
  setReduceMotionOverride: (value: boolean) => void;
  setBiometricLockEnabled: (value: boolean) => void;
  setCrashReportingEnabledPref: (value: boolean) => void;
  setAnalyticsEnabledPref: (value: boolean) => void;
  setApiBaseUrl: (url: string) => void;
  addCase: (newCase: MockCase) => void;
  deleteCase: (caseId: string) => void;
  confirmCaseScammer: (caseId: string, confirmed: boolean) => void;
  updateCaseComplaintTracking: (
    caseId: string,
    patch: {
      complaintStatus: ComplaintSubmissionStatus;
      submittedChannels: SubmittedChannel[];
      complaintRefNo?: string;
    },
  ) => void;
  deleteAllData: () => Promise<{ backendDeleted: boolean }>;
  updateAlertStatus: (alertId: string, status: AlertStatus) => void;
  submitFalseAlarmFeedback: (
    entry: Omit<FalseAlarmFeedback, "id" | "createdAt">,
    options?: { dismissAlertId?: string; muteContactKey?: string },
  ) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [prefs, setPrefs] = useState<PersistedPrefs>(DEFAULT_PREFS);
  const [cases, setCases] = useState<MockCase[]>([]);
  const [alerts, setAlerts] = useState<MockAlert[]>([]);
  const [feedbackLog, setFeedbackLog] = useState<FalseAlarmFeedback[]>([]);
  const [mutedContacts, setMutedContacts] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const rawPrefs = await AsyncStorage.getItem(PREFS_STORAGE_KEY);
        let loadedPrefs = DEFAULT_PREFS;
        if (rawPrefs && active) {
          const parsed = JSON.parse(rawPrefs) as Partial<PersistedPrefs>;
          loadedPrefs = {
            ...DEFAULT_PREFS,
            ...parsed,
            consent: {
              ...DEFAULT_CONSENT,
              ...(parsed.consent ?? {}),
              permissions: {
                ...DEFAULT_CONSENT.permissions,
                ...(parsed.consent?.permissions ?? {}),
              },
            },
            auth: {
              ...DEFAULT_AUTH,
              ...(parsed.auth ?? {}),
              // Never persist raw Supabase JWT inside plain AsyncStorage (it lives in SecureStore).
              accessToken: null,
            },
          };
          setPrefs(loadedPrefs);
          setCrashReportingEnabled(Boolean(loadedPrefs.crashReportingEnabled));
          setAnalyticsEnabled(Boolean(loadedPrefs.analyticsEnabled));
        }

        if (loadedPrefs.retentionPolicy !== "dont_store") {
          const encCases = await AsyncStorage.getItem(ENCRYPTED_CASES_KEY);
          if (encCases && active) {
            const decrypted = await decryptLocalJson(encCases);
            if (decrypted) {
              const parsedCases = JSON.parse(decrypted) as MockCase[];
              if (Array.isArray(parsedCases)) {
                setCases(parsedCases);
              }
            }
          }
          const encAlerts = await AsyncStorage.getItem(ENCRYPTED_ALERTS_KEY);
          if (encAlerts && active) {
            const decryptedAlerts = await decryptLocalJson(encAlerts);
            if (decryptedAlerts) {
              const parsedAlerts = JSON.parse(decryptedAlerts) as MockAlert[];
              if (Array.isArray(parsedAlerts)) {
                setAlerts(parsedAlerts);
              }
            }
          }
        }

        const rawFeedback = await AsyncStorage.getItem(FEEDBACK_STORAGE_KEY);
        if (rawFeedback && active) {
          const parsedFb = JSON.parse(rawFeedback) as {
            feedbackLog?: FalseAlarmFeedback[];
            mutedContacts?: string[];
          };
          if (Array.isArray(parsedFb.feedbackLog)) setFeedbackLog(parsedFb.feedbackLog);
          if (Array.isArray(parsedFb.mutedContacts)) setMutedContacts(parsedFb.mutedContacts);
        }
      } catch {
        // Fallback safely to defaults if storage unavailable.
      } finally {
        if (active) setHydrated(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const hasTrackedVisitRef = useRef(false);

  // Track anonymous mobile app visit once per app launch after hydration
  useEffect(() => {
    if (!hydrated || hasTrackedVisitRef.current) return;
    hasTrackedVisitRef.current = true;
    void trackMobileUsage(prefs.apiBaseUrl, "visit");
  }, [hydrated, prefs.apiBaseUrl]);

  const persistPrefs = useCallback((next: PersistedPrefs) => {
    const safeForDisk: PersistedPrefs = {
      ...next,
      auth: { ...next.auth, accessToken: null },
    };
    void AsyncStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(safeForDisk)).catch(() => {
      // Ignore restricted environment storage errors.
    });
  }, []);

  const persistEncryptedCases = useCallback(
    (nextCases: MockCase[], policy: RetentionPolicy) => {
      if (policy === "dont_store") {
        void AsyncStorage.removeItem(ENCRYPTED_CASES_KEY).catch(() => {});
        return;
      }
      void encryptLocalJson(JSON.stringify(nextCases))
        .then((envelope) => AsyncStorage.setItem(ENCRYPTED_CASES_KEY, envelope))
        .catch(() => {
          // Ignore storage write error.
        });
    },
    [],
  );

  const updatePrefs = useCallback(
    (patch: Partial<PersistedPrefs>) => {
      setPrefs((prev) => {
        const next = { ...prev, ...patch };
        persistPrefs(next);
        return next;
      });
    },
    [persistPrefs],
  );

  const completeOnboarding = useCallback(() => {
    updatePrefs({ hasCompletedOnboarding: true });
  }, [updatePrefs]);

  const resetOnboarding = useCallback(() => {
    updatePrefs({ hasCompletedOnboarding: false });
  }, [updatePrefs]);

  const saveConsent = useCallback(
    (permissions: SourcePermissions, retentionPolicy: RetentionPolicy) => {
      const nextConsent: DpdpConsentState = {
        accepted: true,
        version: PRIVACY_POLICY_VERSION,
        acceptedAt: new Date().toISOString(),
        permissions,
      };
      updatePrefs({ consent: nextConsent, retentionPolicy });
      trackEvent("consent_saved", { retention_policy: retentionPolicy });
      if (retentionPolicy === "dont_store") {
        void AsyncStorage.removeItem(ENCRYPTED_CASES_KEY).catch(() => {});
        void AsyncStorage.removeItem(ENCRYPTED_ALERTS_KEY).catch(() => {});
      } else {
        persistEncryptedCases(cases, retentionPolicy);
      }
    },
    [cases, persistEncryptedCases, updatePrefs],
  );

  const withdrawConsent = useCallback(() => {
    updatePrefs({
      consent: {
        ...DEFAULT_CONSENT,
        accepted: false,
        acceptedAt: null,
        permissions: { pasteText: false, screenshotOcr: false, liveTurn: false },
      },
      retentionPolicy: "dont_store",
    });
    void AsyncStorage.removeItem(ENCRYPTED_CASES_KEY).catch(() => {});
    void AsyncStorage.removeItem(ENCRYPTED_ALERTS_KEY).catch(() => {});
  }, [updatePrefs]);

  const setRetentionPolicy = useCallback(
    (retentionPolicy: RetentionPolicy) => {
      updatePrefs({ retentionPolicy });
      persistEncryptedCases(cases, retentionPolicy);
    },
    [cases, persistEncryptedCases, updatePrefs],
  );

  const setEphemeralDefault = useCallback(
    (value: boolean) => {
      setRetentionPolicy(value ? "dont_store" : "30_days");
    },
    [setRetentionPolicy],
  );

  const setAuthSession = useCallback(
    (auth: AuthSessionState) => {
      updatePrefs({ auth });
      if (auth.mode !== "none") {
        void trackMobileUsage(prefs.apiBaseUrl, "signup", auth.userId ?? auth.identifier);
      }
    },
    [prefs.apiBaseUrl, updatePrefs],
  );

  const signOut = useCallback(async () => {
    if (prefs.auth.accessToken) {
      await fetch(`${prefs.apiBaseUrl.replace(/\/+$/, "")}/api/v1/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${prefs.auth.accessToken}` },
      }).catch(() => {});
    }
    if (prefs.auth.mode === "supabase") {
      await signOutSupabase("local");
    }
    updatePrefs({ auth: DEFAULT_AUTH });
  }, [prefs.apiBaseUrl, prefs.auth.accessToken, prefs.auth.mode, updatePrefs]);

  const signOutAllDevices = useCallback(async () => {
    if (prefs.auth.accessToken) {
      await fetch(`${prefs.apiBaseUrl.replace(/\/+$/, "")}/api/v1/auth/logout-all`, {
        method: "POST",
        headers: { Authorization: `Bearer ${prefs.auth.accessToken}` },
      }).catch(() => {});
    }
    if (prefs.auth.mode === "supabase") {
      await signOutSupabase("global");
    }
    updatePrefs({ auth: DEFAULT_AUTH });
  }, [prefs.apiBaseUrl, prefs.auth.accessToken, prefs.auth.mode, updatePrefs]);

  const setHapticsEnabled = useCallback(
    (hapticsEnabled: boolean) => updatePrefs({ hapticsEnabled }),
    [updatePrefs],
  );

  const setReduceMotionOverride = useCallback(
    (reduceMotionOverride: boolean) => updatePrefs({ reduceMotionOverride }),
    [updatePrefs],
  );

  const setBiometricLockEnabled = useCallback(
    (biometricLockEnabled: boolean) => updatePrefs({ biometricLockEnabled }),
    [updatePrefs],
  );

  const setCrashReportingEnabledPref = useCallback(
    (crashReportingEnabled: boolean) => {
      setCrashReportingEnabled(crashReportingEnabled);
      updatePrefs({ crashReportingEnabled });
    },
    [updatePrefs],
  );

  const setAnalyticsEnabledPref = useCallback(
    (analyticsEnabled: boolean) => {
      setAnalyticsEnabled(analyticsEnabled);
      updatePrefs({ analyticsEnabled });
    },
    [updatePrefs],
  );

  const setApiBaseUrl = useCallback(
    (apiBaseUrl: string) =>
      updatePrefs({ apiBaseUrl: apiBaseUrl.trim() || DEFAULT_API_BASE_URL }),
    [updatePrefs],
  );

  const addCase = useCallback(
    (newCase: MockCase) => {
      if (prefs.retentionPolicy === "dont_store") {
        return;
      }
      setCases((prev) => {
        const next = [newCase, ...prev];
        persistEncryptedCases(next, prefs.retentionPolicy);
        return next;
      });
      if (newCase.riskLevel !== "LOW") {
        const alert: MockAlert = {
          id: `alert-local-${Date.now()}`,
          caseId: newCase.id,
          title: `${newCase.category} flagged in scan`,
          category: newCase.category,
          riskLevel: newCase.riskLevel,
          riskScore: newCase.riskScore,
          status: "open",
          flaggedQuote: newCase.evidence[0]?.quote ?? newCase.summary,
          tactics: newCase.tactics.slice(0, 3),
          timestamp: "Just now",
        };
        setAlerts((prev) => [alert, ...prev]);
      }
    },
    [persistEncryptedCases, prefs.retentionPolicy],
  );

  const deleteCase = useCallback(
    (caseId: string) => {
      setCases((prev) => {
        const next = prev.filter((item) => item.id !== caseId);
        persistEncryptedCases(next, prefs.retentionPolicy);
        return next;
      });
      setAlerts((prev) => prev.filter((item) => item.caseId !== caseId));
    },
    [persistEncryptedCases, prefs.retentionPolicy],
  );

  const confirmCaseScammer = useCallback(
    (caseId: string, confirmed: boolean) => {
      setCases((prev) => {
        const next = prev.map((item) =>
          item.id === caseId
            ? {
                ...item,
                userConfirmedScammer: confirmed,
                complaintStatus: confirmed
                  ? item.complaintStatus && item.complaintStatus !== "not_started"
                    ? item.complaintStatus
                    : ("packet_ready" as ComplaintSubmissionStatus)
                  : ("not_started" as ComplaintSubmissionStatus),
                complaintUpdatedAt: new Date().toLocaleString(),
              }
            : item,
        );
        persistEncryptedCases(next, prefs.retentionPolicy);
        return next;
      });
    },
    [persistEncryptedCases, prefs.retentionPolicy],
  );

  const updateCaseComplaintTracking = useCallback(
    (
      caseId: string,
      patch: {
        complaintStatus: ComplaintSubmissionStatus;
        submittedChannels: SubmittedChannel[];
        complaintRefNo?: string;
      },
    ) => {
      setCases((prev) => {
        const next = prev.map((item) =>
          item.id === caseId
            ? {
                ...item,
                complaintStatus: patch.complaintStatus,
                submittedChannels: patch.submittedChannels,
                complaintRefNo: patch.complaintRefNo?.trim() || undefined,
                complaintUpdatedAt: new Date().toLocaleString(),
              }
            : item,
        );
        persistEncryptedCases(next, prefs.retentionPolicy);
        return next;
      });
    },
    [persistEncryptedCases, prefs.retentionPolicy],
  );

  const persistEncryptedAlerts = useCallback(
    (nextAlerts: MockAlert[], policy: RetentionPolicy) => {
      if (policy === "dont_store") {
        void AsyncStorage.removeItem(ENCRYPTED_ALERTS_KEY).catch(() => {});
        return;
      }
      void encryptLocalJson(JSON.stringify(nextAlerts))
        .then((envelope) => AsyncStorage.setItem(ENCRYPTED_ALERTS_KEY, envelope))
        .catch(() => {});
    },
    [],
  );

  const deleteAllData = useCallback(async (): Promise<{ backendDeleted: boolean }> => {
    const backendDeleted = await deleteBackendUserData(prefs.apiBaseUrl, prefs.auth.accessToken);
    setCases([]);
    setAlerts([]);
    setFeedbackLog([]);
    setMutedContacts([]);
    await AsyncStorage.removeItem(ENCRYPTED_CASES_KEY).catch(() => {});
    await AsyncStorage.removeItem(ENCRYPTED_ALERTS_KEY).catch(() => {});
    await AsyncStorage.removeItem(FEEDBACK_STORAGE_KEY).catch(() => {});
    await destroyLocalEncryptionKey();
    clearCrashBuffer();
    clearAnalyticsQueue();
    trackEvent("data_deleted", { screen: "settings" });
    return { backendDeleted };
  }, [prefs.apiBaseUrl, prefs.auth.accessToken]);

  const submitFalseAlarmFeedback = useCallback(
    (
      entry: Omit<FalseAlarmFeedback, "id" | "createdAt">,
      options?: { dismissAlertId?: string; muteContactKey?: string },
    ) => {
      const record: FalseAlarmFeedback = {
        ...entry,
        id: `fb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
      };
      setFeedbackLog((prev) => {
        const nextLog = [record, ...prev].slice(0, 100);
        setMutedContacts((prevMuted) => {
          const nextMuted =
            options?.muteContactKey && !prevMuted.includes(options.muteContactKey)
              ? [...prevMuted, options.muteContactKey]
              : prevMuted;
          void AsyncStorage.setItem(
            FEEDBACK_STORAGE_KEY,
            JSON.stringify({ feedbackLog: nextLog, mutedContacts: nextMuted }),
          ).catch(() => {});
          return nextMuted;
        });
        return nextLog;
      });
      if (options?.dismissAlertId) {
        setAlerts((prev) =>
          prev.map((item) =>
            item.id === options.dismissAlertId ? { ...item, status: "dismissed" } : item,
          ),
        );
      }
    },
    [],
  );

  const updateAlertStatus = useCallback(
    (alertId: string, status: AlertStatus) => {
      setAlerts((prev) => {
        const next = prev.map((item) => (item.id === alertId ? { ...item, status } : item));
        persistEncryptedAlerts(next, prefs.retentionPolicy);
        return next;
      });
    },
    [persistEncryptedAlerts, prefs.retentionPolicy],
  );

  const unreadAlertsCount = useMemo(
    () => alerts.filter((a) => a.status === "open").length,
    [alerts],
  );

  const ephemeralDefault = prefs.retentionPolicy === "dont_store";
  const retentionDays = prefs.retentionPolicy === "dont_store" ? 0 : prefs.retentionPolicy === "30_days" ? 30 : 365;

  const value = useMemo<AppContextValue>(
    () => ({
      ...prefs,
      hydrated,
      ephemeralDefault,
      retentionDays,
      cases,
      alerts,
      feedbackLog,
      mutedContacts,
      unreadAlertsCount,
      completeOnboarding,
      resetOnboarding,
      saveConsent,
      withdrawConsent,
      setRetentionPolicy,
      setEphemeralDefault,
      setAuthSession,
      signOut,
      signOutAllDevices,
      setHapticsEnabled,
      setReduceMotionOverride,
      setBiometricLockEnabled,
      setCrashReportingEnabledPref,
      setAnalyticsEnabledPref,
      setApiBaseUrl,
      addCase,
      deleteCase,
      confirmCaseScammer,
      updateCaseComplaintTracking,
      deleteAllData,
      updateAlertStatus,
      submitFalseAlarmFeedback,
    }),
    [
      prefs,
      hydrated,
      ephemeralDefault,
      retentionDays,
      cases,
      alerts,
      feedbackLog,
      mutedContacts,
      unreadAlertsCount,
      completeOnboarding,
      resetOnboarding,
      saveConsent,
      withdrawConsent,
      setRetentionPolicy,
      setEphemeralDefault,
      setAuthSession,
      signOut,
      signOutAllDevices,
      setHapticsEnabled,
      setReduceMotionOverride,
      setBiometricLockEnabled,
      setCrashReportingEnabledPref,
      setAnalyticsEnabledPref,
      setApiBaseUrl,
      addCase,
      deleteCase,
      confirmCaseScammer,
      updateCaseComplaintTracking,
      deleteAllData,
      updateAlertStatus,
      submitFalseAlarmFeedback,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside <AppProvider />");
  }
  return ctx;
}
