import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/**
 * Public Supabase project coordinates ONLY.
 * No service-role, LLM, or Hugging Face secret keys are ever bundled in mobile.
 */
const SUPABASE_URL =
  process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() || "https://xqgnkthoqpneclovzusj.supabase.co";
const SUPABASE_PUBLISHABLE_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  "sb_publishable_2DDwnMmEFWPfPdIinM-Zfg_RL1iqVy6";

const secureStorageAdapter = {
  getItem: async (key: string): Promise<string | null> => {
    try {
      if (Platform.OS !== "web") {
        return await SecureStore.getItemAsync(key);
      }
      return await AsyncStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: async (key: string, value: string): Promise<void> => {
    try {
      if (Platform.OS !== "web") {
        await SecureStore.setItemAsync(key, value, {
          keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
        });
      } else {
        await AsyncStorage.setItem(key, value);
      }
    } catch {
      // Safe fallback.
    }
  },
  removeItem: async (key: string): Promise<void> => {
    try {
      if (Platform.OS !== "web") {
        await SecureStore.deleteItemAsync(key);
      } else {
        await AsyncStorage.removeItem(key);
      }
    } catch {
      // Safe fallback.
    }
  },
};

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        storage: secureStorageAdapter,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });
  }
  return cachedClient;
}

/**
 * Normalizes Indian 10-digit phone numbers (e.g. `9876543210`) to E.164 (`+919876543210`).
 */
export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) return digits;
  const onlyDigits = digits.replace(/\D/g, "");
  if (onlyDigits.length === 10) return `+91${onlyDigits}`;
  if (onlyDigits.length === 12 && onlyDigits.startsWith("91")) return `+${onlyDigits}`;
  return `+${onlyDigits}`;
}

export interface AuthResult {
  ok: boolean;
  userId?: string;
  identifier?: string;
  accessToken?: string;
  message?: string;
}

export async function signInWithEmail(email: string, password: string): Promise<AuthResult> {
  const { data, error } = await getSupabaseClient().auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error || !data.session) {
    return { ok: false, message: error?.message ?? "Invalid email or password." };
  }
  return {
    ok: true,
    userId: data.session.user.id,
    identifier: data.session.user.email ?? email.trim().toLowerCase(),
    accessToken: data.session.access_token,
  };
}

export async function signUpWithEmail(email: string, password: string): Promise<AuthResult> {
  const { data, error } = await getSupabaseClient().auth.signUp({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) {
    return { ok: false, message: error.message };
  }
  if (!data.session) {
    return {
      ok: true,
      message: "Account created! Check your email to verify, then sign in.",
    };
  }
  return {
    ok: true,
    userId: data.session.user.id,
    identifier: data.session.user.email ?? email.trim().toLowerCase(),
    accessToken: data.session.access_token,
  };
}

export async function sendPhoneOtp(phoneInput: string): Promise<AuthResult> {
  const phone = normalizeIndianPhone(phoneInput);
  if (phone.length < 11) {
    return { ok: false, message: "Enter a valid 10-digit Indian phone number." };
  }
  const { error } = await getSupabaseClient().auth.signInWithOtp({ phone });
  if (error) {
    return {
      ok: false,
      message: `${error.message} (Enable an SMS provider such as Twilio/MSG91 in Supabase Auth for live SMS OTP.)`,
    };
  }
  return { ok: true, identifier: phone, message: `OTP sent to ${phone}.` };
}

export async function verifyPhoneOtp(phoneInput: string, token: string): Promise<AuthResult> {
  const phone = normalizeIndianPhone(phoneInput);
  const { data, error } = await getSupabaseClient().auth.verifyOtp({
    phone,
    token: token.trim(),
    type: "sms",
  });
  if (error || !data.session) {
    return { ok: false, message: error?.message ?? "Invalid or expired OTP code." };
  }
  return {
    ok: true,
    userId: data.session.user.id,
    identifier: data.session.user.phone ?? phone,
    accessToken: data.session.access_token,
  };
}

export async function signOutSupabase(scope: "local" | "global" = "local"): Promise<void> {
  try {
    await getSupabaseClient().auth.signOut({ scope });
  } catch {
    // Ignore offline sign-out failures.
  }
}
