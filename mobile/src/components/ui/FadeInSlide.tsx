import React, { useEffect, useRef } from "react";
import { Animated, Easing, type StyleProp, type ViewStyle } from "react-native";
import { useReducedMotion } from "@/hooks/useReducedMotion";

export interface FadeInSlideProps {
  children: React.ReactNode;
  delayMs?: number;
  distance?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Lightweight GPU-composited iOS-style entrance transition (`opacity` + `translateY`).
 * Renders immediately with zero animation when Reduce Motion is enabled.
 */
export const FadeInSlide = React.memo(function FadeInSlide({
  children,
  delayMs = 0,
  distance = 12,
  style,
}: FadeInSlideProps) {
  const { reducedMotion } = useReducedMotion();
  const progress = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;

  useEffect(() => {
    if (reducedMotion) {
      progress.setValue(1);
      return;
    }
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: 380,
      delay: delayMs,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [delayMs, progress, reducedMotion]);

  if (reducedMotion) {
    return <Animated.View style={style}>{children}</Animated.View>;
  }

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [distance, 0],
  });

  return (
    <Animated.View style={[style, { opacity: progress, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
});
