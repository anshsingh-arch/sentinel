import * as LocalAuthentication from "expo-local-authentication";
import { Platform } from "react-native";

export interface BiometricCapability {
  available: boolean;
  enrolled: boolean;
  hasFingerprint: boolean;
  label: string;
}

export interface BiometricAuthResult {
  success: boolean;
  error?: string;
}

/**
 * Checks device biometric hardware & enrollment status, prioritizing Fingerprint
 * on Android devices that support a hardware fingerprint sensor.
 */
export async function checkBiometricCapability(): Promise<BiometricCapability> {
  if (Platform.OS === "web") {
    return {
      available: false,
      enrolled: false,
      hasFingerprint: false,
      label: "Fingerprint (Mobile only)",
    };
  }

  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const enrolled = hasHardware ? await LocalAuthentication.isEnrolledAsync() : false;
    const types = hasHardware
      ? await LocalAuthentication.supportedAuthenticationTypesAsync()
      : [];

    const hasFingerprint = types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT);
    const hasFace = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);

    let label = "Fingerprint Unlock";
    if (Platform.OS === "android") {
      if (hasFingerprint) {
        label = "Fingerprint";
      } else if (hasFace) {
        label = "Face Unlock";
      } else {
        label = "Biometric Lock";
      }
    } else if (hasFace) {
      label = "Face ID";
    } else if (hasFingerprint) {
      label = "Touch ID";
    }

    return { available: hasHardware, enrolled, hasFingerprint, label };
  } catch {
    return {
      available: false,
      enrolled: false,
      hasFingerprint: false,
      label: "Fingerprint Unlock",
    };
  }
}

/**
 * Prompts the user to unlock SENTINEL using Fingerprint / Face ID or device PIN fallback.
 */
export async function authenticateBiometric(
  promptMessage = "Touch the fingerprint sensor to unlock SENTINEL",
): Promise<BiometricAuthResult> {
  if (Platform.OS === "web") {
    return {
      success: false,
      error: "Fingerprint unlock is supported on Android and iOS devices.",
    };
  }

  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: "Cancel",
      fallbackLabel: "Use Device PIN",
      disableDeviceFallback: false,
      biometricsSecurityLevel: "weak",
    });
    if (result.success) {
      return { success: true };
    }
    return {
      success: false,
      error:
        result.error === "user_cancel" || result.error === "system_cancel"
          ? "Unlock cancelled. Tap below to try Fingerprint again."
          : "Fingerprint not recognized. Please try again.",
    };
  } catch {
    return { success: false, error: "Fingerprint prompt unavailable on this device." };
  }
}
