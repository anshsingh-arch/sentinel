import * as LocalAuthentication from "expo-local-authentication";
import { Platform } from "react-native";

export interface BiometricCapability {
  available: boolean;
  enrolled: boolean;
  label: string;
}

export interface BiometricAuthResult {
  success: boolean;
  error?: string;
}

/**
 * Checks device biometric hardware & enrollment status (Face ID / Touch ID / Fingerprint).
 */
export async function checkBiometricCapability(): Promise<BiometricCapability> {
  if (Platform.OS === "web") {
    return { available: false, enrolled: false, label: "Biometrics (Mobile only)" };
  }

  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const enrolled = hasHardware ? await LocalAuthentication.isEnrolledAsync() : false;
    const types = hasHardware
      ? await LocalAuthentication.supportedAuthenticationTypesAsync()
      : [];

    let label = "Biometric Lock";
    if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
      label = Platform.OS === "ios" ? "Face ID" : "Face Unlock";
    } else if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
      label = Platform.OS === "ios" ? "Touch ID" : "Fingerprint";
    }

    return { available: hasHardware, enrolled, label };
  } catch {
    return { available: false, enrolled: false, label: "Biometric Lock" };
  }
}

/**
 * Prompts the user to unlock SENTINEL using device biometrics or OS passcode fallback.
 */
export async function authenticateBiometric(
  promptMessage = "Unlock SENTINEL to view protected scans",
): Promise<BiometricAuthResult> {
  if (Platform.OS === "web") {
    return {
      success: false,
      error: "Biometric unlock is supported on iOS and Android devices.",
    };
  }

  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: "Cancel",
      fallbackLabel: "Use Passcode",
      disableDeviceFallback: false,
    });
    if (result.success) {
      return { success: true };
    }
    return {
      success: false,
      error:
        result.error === "user_cancel"
          ? "Unlock cancelled."
          : "Authentication failed. Please try again.",
    };
  } catch {
    return { success: false, error: "Biometric prompt unavailable on this device." };
  }
}
