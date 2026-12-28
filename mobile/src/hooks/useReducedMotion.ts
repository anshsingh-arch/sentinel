import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";
import { useApp } from "@/context/AppContext";

/**
 * Combines OS-level Reduce Motion preference with the user's in-app override.
 */
export function useReducedMotion(): { reducedMotion: boolean; osReducedMotion: boolean } {
  const { reduceMotionOverride } = useApp();
  const [osReducedMotion, setOsReducedMotion] = useState(false);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setOsReducedMotion(enabled);
      })
      .catch(() => {
        // Ignore on platforms where query is unsupported.
      });

    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (enabled) => {
        setOsReducedMotion(enabled);
      },
    );

    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return {
    reducedMotion: osReducedMotion || reduceMotionOverride,
    osReducedMotion,
  };
}
