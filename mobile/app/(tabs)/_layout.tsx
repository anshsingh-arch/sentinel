import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { Tabs, usePathname, useRouter } from "expo-router";
import type { ComponentProps } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  type LayoutChangeEvent,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "@/context/AppContext";
import { useReducedMotion } from "@/hooks/useReducedMotion";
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

const ROW_PAD_H = spacing.xs + 2;

type SentinelTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];

function SentinelTabBar({ state, emitter, navigateToTab }: SentinelTabBarProps) {
  const insets = useSafeAreaInsets();
  const { unreadAlertsCount, hapticsEnabled } = useApp();
  const { reducedMotion } = useReducedMotion();
  const { isSmallPhone, contentMaxWidth, horizontalPadding } = useResponsive();

  const [rowWidth, setRowWidth] = useState(0);
  const pillX = useRef(new Animated.Value(0)).current;
  const pillScaleX = useRef(new Animated.Value(1)).current;
  const pillScaleY = useRef(new Animated.Value(1)).current;
  const hasPositionedRef = useRef(false);

  const routeCount = Math.max(1, state.routes.length);
  const innerWidth = Math.max(0, rowWidth - ROW_PAD_H * 2);
  const tabWidth = innerWidth / routeCount;

  const handleRowLayout = (event: LayoutChangeEvent) => {
    const measured = event.nativeEvent.layout.width;
    if (measured > 0 && Math.abs(measured - rowWidth) > 0.5) {
      setRowWidth(measured);
    }
  };

  // Elastic iPhone liquid-glass sliding pill animation matching the website header `.sl-tp` + `.go`
  useEffect(() => {
    if (tabWidth <= 0) return;
    const targetX = ROW_PAD_H + state.index * tabWidth;

    if (!hasPositionedRef.current || reducedMotion) {
      hasPositionedRef.current = true;
      pillX.setValue(targetX);
      pillScaleX.setValue(1);
      pillScaleY.setValue(1);
      return;
    }

    Animated.parallel([
      Animated.spring(pillX, {
        toValue: targetX,
        stiffness: 240,
        damping: 24,
        mass: 0.9,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.parallel([
          Animated.timing(pillScaleX, {
            toValue: 1.09,
            duration: 150,
            easing: Easing.bezier(0.22, 1, 0.36, 1),
            useNativeDriver: true,
          }),
          Animated.timing(pillScaleY, {
            toValue: 1.14,
            duration: 150,
            easing: Easing.bezier(0.22, 1, 0.36, 1),
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.spring(pillScaleX, {
            toValue: 1,
            stiffness: 260,
            damping: 22,
            mass: 0.85,
            useNativeDriver: true,
          }),
          Animated.spring(pillScaleY, {
            toValue: 1,
            stiffness: 260,
            damping: 22,
            mass: 0.85,
            useNativeDriver: true,
          }),
        ]),
      ]),
    ]).start();
  }, [pillScaleX, pillScaleY, pillX, reducedMotion, state.index, tabWidth]);

  const bottomOffset = Math.max(insets.bottom, 10);

  const webDockGlass =
    Platform.OS === "web"
      ? ({
          backdropFilter: "blur(20px) saturate(180%)",
          WebkitBackdropFilter: "blur(20px) saturate(180%)",
        } as Record<string, string>)
      : undefined;

  const webPillGlass =
    Platform.OS === "web"
      ? ({
          backdropFilter: "blur(8px) saturate(200%)",
          WebkitBackdropFilter: "blur(8px) saturate(200%)",
          boxShadow:
            "inset 0 1px 1px rgba(255, 255, 255, 0.8), inset 0 -6px 10px rgba(195, 212, 92, 0.16), 0 6px 16px rgba(0, 0, 0, 0.35)",
        } as Record<string, string>)
      : undefined;

  const webNoOutline =
    Platform.OS === "web" ? ({ outlineStyle: "none" } as Record<string, string>) : undefined;

  return (
    <View
      style={[
        styles.tabBarAnchor,
        { bottom: bottomOffset, left: horizontalPadding, right: horizontalPadding },
      ]}
      pointerEvents="box-none"
    >
      <View style={[styles.tabBarFrame, webDockGlass, { maxWidth: contentMaxWidth }]}>
        {Platform.OS === "ios" ? (
          <BlurView intensity={42} tint="dark" style={styles.backdropFill} />
        ) : null}
        <View style={styles.tabBarTint} pointerEvents="none" />
        <View style={styles.tabBarRim} pointerEvents="none" />

        <View style={styles.tabRow} onLayout={handleRowLayout}>
          {/* Sliding Elastic Liquid-Glass Bubble */}
          {tabWidth > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.liquidPill,
                webPillGlass,
                {
                  width: tabWidth,
                  transform: [
                    { translateX: pillX },
                    { scaleX: pillScaleX },
                    { scaleY: pillScaleY },
                  ],
                },
              ]}
            >
              <LinearGradient
                colors={[
                  "rgba(255, 255, 255, 0.30)",
                  "rgba(255, 255, 255, 0.07)",
                  "rgba(255, 140, 66, 0.24)",
                ]}
                locations={[0, 0.48, 1]}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={styles.pillGradient}
              />
              <View style={styles.pillTopSpec} />
              <View style={styles.pillBottomLime} />
            </Animated.View>
          ) : null}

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
                  webNoOutline,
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

const TAB_ORDER = [
  { name: "index", href: "/(tabs)" },
  { name: "analyse", href: "/(tabs)/analyse" },
  { name: "alerts", href: "/(tabs)/alerts" },
  { name: "cases", href: "/(tabs)/cases" },
  { name: "settings", href: "/(tabs)/settings" },
] as const;

function resolveTabIndex(pathname: string): number {
  if (pathname === "/" || pathname === "/index" || pathname === "/(tabs)") return 0;
  const idx = TAB_ORDER.findIndex(
    (t) => t.name !== "index" && (pathname === `/${t.name}` || pathname.endsWith(`/${t.name}`)),
  );
  return idx >= 0 ? idx : 0;
}

export default function TabsLayout() {
  const router = useRouter();
  const pathname = usePathname();
  const { hapticsEnabled } = useApp();
  const { reducedMotion } = useReducedMotion();

  const currentIdxRef = useRef(0);
  currentIdxRef.current = resolveTabIndex(pathname);

  const swipeTranslateX = useRef(new Animated.Value(0)).current;

  // Instagram-style iOS horizontal swipe between tabs (Home <-> Analyse <-> Alerts <-> Cases <-> Settings)
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, g) =>
          Math.abs(g.dx) > 18 && Math.abs(g.dx) > Math.abs(g.dy) * 1.45,
        onPanResponderMove: (_, g) => {
          if (reducedMotion) return;
          const idx = currentIdxRef.current;
          // Extra gentle edge resistance at first/last tab
          const atEdge = (idx === 0 && g.dx > 0) || (idx === TAB_ORDER.length - 1 && g.dx < 0);
          const factor = atEdge ? 0.14 : 0.28;
          const clamped = Math.max(-42, Math.min(42, g.dx * factor));
          swipeTranslateX.setValue(clamped);
        },
        onPanResponderRelease: (_, g) => {
          const idx = currentIdxRef.current;
          const swipedLeft = g.dx < -52 || (g.vx < -0.45 && g.dx < -24);
          const swipedRight = g.dx > 52 || (g.vx > 0.45 && g.dx > 24);

          if (swipedLeft && idx < TAB_ORDER.length - 1) {
            void triggerHaptic("selection", hapticsEnabled);
            router.navigate(TAB_ORDER[idx + 1].href);
          } else if (swipedRight && idx > 0) {
            void triggerHaptic("selection", hapticsEnabled);
            router.navigate(TAB_ORDER[idx - 1].href);
          }

          if (!reducedMotion) {
            Animated.spring(swipeTranslateX, {
              toValue: 0,
              stiffness: 280,
              damping: 26,
              mass: 0.85,
              useNativeDriver: true,
            }).start();
          } else {
            swipeTranslateX.setValue(0);
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(swipeTranslateX, {
            toValue: 0,
            stiffness: 280,
            damping: 26,
            mass: 0.85,
            useNativeDriver: true,
          }).start();
        },
      }),
    [hapticsEnabled, reducedMotion, router, swipeTranslateX],
  );

  return (
    <Animated.View
      style={[styles.swipeShell, { transform: [{ translateX: swipeTranslateX }] }]}
      {...panResponder.panHandlers}
    >
      <Tabs
        tabBar={(props) => <SentinelTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          lazy: false,
          freezeOnBlur: true,
          animation: reducedMotion ? "none" : "fade",
          sceneStyle: { backgroundColor: colors.bg },
        }}
      >
        <Tabs.Screen name="index" options={{ title: "Home" }} />
        <Tabs.Screen name="analyse" options={{ title: "Analyse" }} />
        <Tabs.Screen name="alerts" options={{ title: "Alerts" }} />
        <Tabs.Screen name="cases" options={{ title: "Cases" }} />
        <Tabs.Screen name="settings" options={{ title: "Settings" }} />
      </Tabs>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  swipeShell: {
    flex: 1,
    backgroundColor: colors.bg,
  },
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
    backgroundColor: Platform.OS === "ios" ? "rgba(18, 12, 10, 0.36)" : "rgba(18, 13, 11, 0.72)",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.55,
    shadowRadius: 24,
    elevation: 16,
  },
  backdropFill: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  tabBarTint: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(16, 11, 9, 0.48)",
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
    paddingHorizontal: ROW_PAD_H,
    position: "relative",
  },
  liquidPill: {
    position: "absolute",
    left: 0,
    top: 6,
    bottom: 6,
    borderRadius: radii.pill,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.35)",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 6,
  },
  pillGradient: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  pillTopSpec: {
    position: "absolute",
    top: 0,
    left: 16,
    right: 16,
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.75)",
  },
  pillBottomLime: {
    position: "absolute",
    bottom: 0,
    left: 20,
    right: 20,
    height: 3,
    borderRadius: 99,
    backgroundColor: "rgba(195, 212, 92, 0.22)",
  },
  tabButton: {
    flex: 1,
    height: 52,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    zIndex: 1,
  },
  tabPressed: {
    transform: [{ scale: 0.94 }],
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
