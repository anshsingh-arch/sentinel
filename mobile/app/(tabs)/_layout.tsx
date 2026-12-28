import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { Tabs } from "expo-router";
import type { ComponentProps } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "@/context/AppContext";
import { useResponsive } from "@/theme/responsive";
import { TAB_BAR_HEIGHT, colors, radii, spacing, type IoniconsName } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

interface TabMeta {
  label: string;
  icon: IoniconsName;
  iconFocused: IoniconsName;
}

const TAB_META: Record<string, TabMeta> = {
  index: { label: "Home", icon: "home-outline", iconFocused: "home" },
  analyse: { label: "Analyse", icon: "scan-outline", iconFocused: "scan" },
  alerts: { label: "Alerts", icon: "notifications-outline", iconFocused: "notifications" },
  cases: { label: "Cases", icon: "folder-open-outline", iconFocused: "folder-open" },
  settings: { label: "Settings", icon: "settings-outline", iconFocused: "settings" },
};

type SentinelTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];

function SentinelTabBar({ state, emitter, navigateToTab }: SentinelTabBarProps) {
  const insets = useSafeAreaInsets();
  const { unreadAlertsCount, hapticsEnabled } = useApp();
  const { isSmallPhone, contentMaxWidth } = useResponsive();

  const bottomOffset = Math.max(insets.bottom, 10);

  return (
    <View style={[styles.tabBarAnchor, { bottom: bottomOffset }]} pointerEvents="box-none">
      <View style={[styles.tabBarFrame, { maxWidth: contentMaxWidth }]}>
        {Platform.OS === "ios" ? (
          <BlurView intensity={38} tint="dark" style={StyleSheet.absoluteFill} />
        ) : null}
        <View style={styles.tabBarTint} pointerEvents="none" />
        <View style={styles.tabBarRim} pointerEvents="none" />

        <View style={styles.tabRow}>
          {state.routes.map((route, index) => {
            const meta = TAB_META[route.name] ?? {
              label: route.name,
              icon: "ellipse-outline" as IoniconsName,
              iconFocused: "ellipse" as IoniconsName,
            };
            const isFocused = state.index === index;
            const showBadge = route.name === "alerts" && unreadAlertsCount > 0;

            const onPress = () => {
              const event = emitter.emit({
                type: "tabPress",
                target: route.key,
                canPreventDefault: true,
              });
              if (!isFocused && !event.defaultPrevented) {
                void triggerHaptic("selection", hapticsEnabled);
                navigateToTab(route.key);
              }
            };

            const a11yLabel = showBadge
              ? `${meta.label}, ${unreadAlertsCount} open alerts`
              : meta.label;

            return (
              <Pressable
                key={route.key}
                onPress={onPress}
                accessibilityRole="tab"
                accessibilityState={{ selected: isFocused }}
                accessibilityLabel={a11yLabel}
                style={({ pressed }) => [
                  styles.tabButton,
                  isFocused ? styles.tabButtonActive : undefined,
                  pressed ? styles.tabPressed : undefined,
                ]}
              >
                <View style={styles.iconWrap}>
                  <Ionicons
                    name={isFocused ? meta.iconFocused : meta.icon}
                    size={isSmallPhone ? 20 : 22}
                    color={isFocused ? colors.orange : colors.muted}
                  />
                  {showBadge ? (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>
                        {unreadAlertsCount > 9 ? "9+" : unreadAlertsCount}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.tabLabel,
                    { fontSize: isSmallPhone ? 10 : 11 },
                    isFocused ? styles.tabLabelActive : undefined,
                  ]}
                >
                  {meta.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <SentinelTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="analyse" options={{ title: "Analyse" }} />
      <Tabs.Screen name="alerts" options={{ title: "Alerts" }} />
      <Tabs.Screen name="cases" options={{ title: "Cases" }} />
      <Tabs.Screen name="settings" options={{ title: "Settings" }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBarAnchor: {
    position: "absolute",
    left: 12,
    right: 12,
    alignItems: "center",
  },
  tabBarFrame: {
    width: "100%",
    height: TAB_BAR_HEIGHT,
    borderRadius: radii.pill,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: Platform.OS === "ios" ? "rgba(18, 12, 10, 0.36)" : colors.tabBarBg,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.55,
    shadowRadius: 24,
    elevation: 16,
  },
  tabBarTint: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(16, 11, 9, 0.58)",
  },
  tabBarRim: {
    position: "absolute",
    top: 0,
    left: 24,
    right: 24,
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.38)",
  },
  tabRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.xs + 2,
  },
  tabButton: {
    flex: 1,
    height: 52,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  tabButtonActive: {
    backgroundColor: "rgba(255, 140, 66, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(255, 140, 66, 0.3)",
  },
  tabPressed: {
    opacity: 0.78,
  },
  iconWrap: {
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
  },
  tabLabel: {
    color: colors.muted,
    fontWeight: "600",
    letterSpacing: 0.1,
  },
  tabLabelActive: {
    color: colors.orange,
    fontWeight: "700",
  },
  badge: {
    position: "absolute",
    top: -4,
    right: -10,
    minWidth: 16,
    height: 16,
    borderRadius: 99,
    paddingHorizontal: 4,
    backgroundColor: colors.danger,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.bg,
  },
  badgeText: {
    color: colors.text,
    fontSize: 9,
    fontWeight: "800",
  },
});
