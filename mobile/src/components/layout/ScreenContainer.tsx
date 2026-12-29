import React from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AmbientBackground } from "@/components/layout/AmbientBackground";
import { useResponsive } from "@/theme/responsive";
import { TAB_BAR_HEIGHT, spacing } from "@/theme/tokens";

export interface ScreenContainerProps {
  children: React.ReactNode;
  includeTabClearance?: boolean;
  scrollable?: boolean;
}

/**
 * Shared responsive safe-area layout wrapper for small phones, large phones, and tablets.
 */
export function ScreenContainer({
  children,
  includeTabClearance = true,
  scrollable = true,
}: ScreenContainerProps) {
  const insets = useSafeAreaInsets();
  const { horizontalPadding, contentMaxWidth } = useResponsive();

  const bottomPadding = includeTabClearance
    ? TAB_BAR_HEIGHT + Math.max(insets.bottom, 16) + spacing.xxxl
    : Math.max(insets.bottom, 20) + spacing.xxl;

  const topPadding = Math.max(insets.top, 16) + spacing.md;

  if (!scrollable) {
    return (
      <AmbientBackground>
        <View
          style={[
            styles.nonScroll,
            {
              paddingTop: topPadding,
              paddingBottom: bottomPadding,
              paddingHorizontal: horizontalPadding,
              maxWidth: contentMaxWidth,
            },
          ]}
        >
          {children}
        </View>
      </AmbientBackground>
    );
  }

  return (
    <AmbientBackground>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: topPadding,
            paddingBottom: bottomPadding,
            paddingHorizontal: horizontalPadding,
          },
        ]}
      >
        <View style={[styles.inner, { maxWidth: contentMaxWidth }]}>{children}</View>
      </ScrollView>
    </AmbientBackground>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    alignItems: "center",
  },
  inner: {
    width: "100%",
    gap: spacing.lg,
  },
  nonScroll: {
    flex: 1,
    width: "100%",
    alignSelf: "center",
  },
});
