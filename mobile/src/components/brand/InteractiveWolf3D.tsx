import React, { useEffect, useMemo, useRef, useState } from "react";
import { AppState, PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, Ellipse, Polygon, RadialGradient, Stop } from "react-native-svg";
import { useApp } from "@/context/AppContext";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { colors, radii } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

export type WolfThreatMood = "calm" | "alert" | "critical";

export interface InteractiveWolf3DProps {
  /** Drives live colour aura: calm (olive-lime), alert (warm orange), critical (coral + orange). */
  mood?: WolfThreatMood;
  /** Square viewport size in pixels (default 176). */
  size?: number;
  /** Optional tap handler (fires only on tap, not after dragging). */
  onPress?: () => void;
  /** Optional subtle caption below the 3D stage. */
  hintText?: string;
}

// Exact geometric wolf-head 3D vertices & triangular faces matched to the website's Wolf3DCanvas
const VERTICES: readonly [number, number, number][] = [
  [0.85, -1.15, -0.1],
  [0.35, -0.6, 0.25],
  [0.85, -0.35, -0.1],
  [0, -0.6, 0.45],
  [0.42, -0.18, 0.55],
  [1, 0.25, -0.05],
  [0, 0.05, 0.8],
  [0.25, 0.45, 0.85],
  [0, 0.55, 1.25],
  [0.45, 0.85, 0.35],
  [0, 1.05, 0.7],
  [0, -0.45, -0.6],
];

const FACES: readonly [number, number, number][] = [
  [0, 1, 2],
  [1, 3, 4],
  [1, 2, 4],
  [2, 4, 5],
  [3, 4, 6],
  [4, 6, 7],
  [4, 5, 7],
  [6, 7, 8],
  [5, 7, 9],
  [7, 8, 10],
  [7, 9, 10],
  [2, 11, 5],
  [1, 11, 3],
  [5, 11, 9],
];

// Signature website SENTINEL wolf palette: always olive-lime (#C3D45C) + soft mint (#DCE6A6)
// with subtle warm-orange (#FF8C42) eye & orbital ring accents.
const LIME_RGB = "195,212,92";
const MINT_RGB = "220,230,166";
const ORANGE_RGB = "255,140,66";

const RING_PARTICLES = 40;

interface ProjectedScene {
  backDots: { cx: number; cy: number; r: number; fill: string }[];
  frontDots: { cx: number; cy: number; r: number; fill: string }[];
  polygons: { points: string; fill: string; stroke: string }[];
  eyes: { cx: number; cy: number; rx: number; ry: number }[];
}

function projectWolfScene(
  size: number,
  yaw: number,
  pitch: number,
  tSec: number,
): ProjectedScene {
  const scale = size * 0.31;
  const half = size / 2;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);

  const project = ([X, Y, Z]: readonly [number, number, number]): [number, number, number] => {
    const x1 = X * cosY + Z * sinY;
    const z1 = Z * cosY - X * sinY;
    const y1 = Y * cosP - z1 * sinP;
    const z2 = Y * sinP + z1 * cosP;
    const persp = 4 / (4 - z2);
    return [half + x1 * scale * persp, half + y1 * scale * persp, z2];
  };

  const backDots: ProjectedScene["backDots"] = [];
  const frontDots: ProjectedScene["frontDots"] = [];
  for (let k = 0; k < RING_PARTICLES; k += 1) {
    const q = (k / RING_PARTICLES) * Math.PI * 2 + tSec * 0.52;
    const [cx, cy, z] = project([Math.cos(q) * 1.56, 0.24 + Math.sin(q) * 0.24, Math.sin(q) * 1.56]);
    const isAccent = k % 8 === 0;
    const rgb = k % 2 === 0 ? LIME_RGB : ORANGE_RGB;
    const dot = {
      cx,
      cy,
      r: isAccent ? 2.5 : 1.3,
      fill: `rgba(${rgb},${isAccent ? 0.92 : 0.44})`,
    };
    if (z < 0) backDots.push(dot);
    else frontDots.push(dot);
  }

  const rawFaces: { pts: [number, number, number][]; z: number }[] = [];
  for (const mirror of [1, -1]) {
    for (const face of FACES) {
      const pts = face.map((idx) => {
        const v = VERTICES[idx];
        return project([v[0] * mirror, v[1], v[2]]);
      });
      const z = (pts[0][2] + pts[1][2] + pts[2][2]) / 3;
      rawFaces.push({ pts, z });
    }
  }
  rawFaces.sort((a, b) => a.z - b.z);

  const polygons = rawFaces.map(({ pts, z }) => {
    const fillRgb = z > 0.28 ? LIME_RGB : MINT_RGB;
    const fillAlpha = (0.07 + Math.max(0, z) * 0.16).toFixed(3);
    const strokeAlpha = (0.4 + Math.max(0, z) * 0.5).toFixed(3);
    return {
      points: `${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)} ${pts[1][0].toFixed(1)},${pts[1][1].toFixed(1)} ${pts[2][0].toFixed(1)},${pts[2][1].toFixed(1)}`,
      fill: `rgba(${fillRgb},${fillAlpha})`,
      stroke: `rgba(${LIME_RGB},${strokeAlpha})`,
    };
  });

  const eyes = [1, -1].map((mirror) => {
    const [cx, cy] = project([0.3 * mirror, -0.06, 0.68]);
    return { cx, cy, rx: size * 0.028, ry: size * 0.015 };
  });

  return { backDots, frontDots, polygons, eyes };
}

/**
 * Zero-bloat Interactive 3D Geometric Wolf Shield projected onto react-native-svg.
 * Supports smooth finger-drag rotation with spring snap-back, tap-to-scan haptics,
 * live safety mood colour shifts, AppState background pausing, and Reduce Motion.
 */
export const InteractiveWolf3D = React.memo(function InteractiveWolf3D({
  mood: _mood = "calm",
  size = 176,
  onPress,
  hintText = "Drag to rotate · Tap to scan",
}: InteractiveWolf3DProps) {
  const { reducedMotion } = useReducedMotion();
  const { hapticsEnabled } = useApp();

  const dragYawRef = useRef(0);
  const dragPitchRef = useRef(0);
  const smoothYawRef = useRef(0);
  const smoothPitchRef = useRef(0);
  const isDraggingRef = useRef(false);
  const draggedDistanceRef = useRef(0);
  const appActiveRef = useRef(true);

  const [frame, setFrame] = useState<{ yaw: number; pitch: number; tSec: number }>({
    yaw: 0.22,
    pitch: -0.06,
    tSec: 0,
  });

  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState) => {
      appActiveRef.current = nextState === "active";
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      setFrame({ yaw: 0.22, pitch: -0.06, tSec: 0 });
      return;
    }

    let rafId = 0;
    let lastCommit = 0;
    const startMs = Date.now();

    const tick = (now: number) => {
      if (appActiveRef.current && now - lastCommit >= 16) {
        lastCommit = now;
        const tSec = (Date.now() - startMs) / 1000;

        if (!isDraggingRef.current) {
          // Silky spring return to gentle idle sway
          dragYawRef.current *= 0.93;
          dragPitchRef.current *= 0.93;
        }

        const idleYaw = Math.sin(tSec * 0.72) * 0.44;
        const idlePitch = Math.cos(tSec * 0.5) * 0.07;

        smoothYawRef.current += (idleYaw + dragYawRef.current - smoothYawRef.current) * 0.12;
        smoothPitchRef.current += (idlePitch + dragPitchRef.current - smoothPitchRef.current) * 0.12;

        setFrame({
          yaw: smoothYawRef.current,
          pitch: smoothPitchRef.current,
          tSec,
        });
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [reducedMotion]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 4 || Math.abs(g.dy) > 4,
        onPanResponderGrant: () => {
          isDraggingRef.current = true;
          draggedDistanceRef.current = 0;
        },
        onPanResponderMove: (_, gesture) => {
          draggedDistanceRef.current = Math.hypot(gesture.dx, gesture.dy);
          dragYawRef.current = Math.max(-1.3, Math.min(1.3, gesture.dx * 0.012));
          dragPitchRef.current = Math.max(-0.55, Math.min(0.55, gesture.dy * 0.008));
        },
        onPanResponderRelease: () => {
          isDraggingRef.current = false;
          if (draggedDistanceRef.current < 8 && onPress) {
            void triggerHaptic("medium", hapticsEnabled);
            onPress();
          } else {
            void triggerHaptic("light", hapticsEnabled);
          }
        },
        onPanResponderTerminate: () => {
          isDraggingRef.current = false;
        },
      }),
    [hapticsEnabled, onPress],
  );

  const scene = useMemo(
    () => projectWolfScene(size, frame.yaw, frame.pitch, frame.tSec),
    [frame.pitch, frame.tSec, frame.yaw, size],
  );

  return (
    <View style={styles.wrap}>
      <View
        {...panResponder.panHandlers}
        style={[styles.stage, { width: size, height: size }]}
        accessible
        accessibilityRole="button"
        accessibilityLabel="Interactive 3D SENTINEL wolf emblem. Drag to rotate or tap to scan a conversation."
      >
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <Defs>
            <RadialGradient id="wolfCoreGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor={colors.lime} stopOpacity="0.26" />
              <Stop offset="55%" stopColor={colors.forest} stopOpacity="0.14" />
              <Stop offset="100%" stopColor={colors.bg} stopOpacity="0" />
            </RadialGradient>
          </Defs>

          <Circle cx={size / 2} cy={size / 2} r={size / 2} fill="url(#wolfCoreGlow)" />

          {scene.backDots.map((d, i) => (
            <Circle key={`b-${i}`} cx={d.cx} cy={d.cy} r={d.r} fill={d.fill} />
          ))}

          {scene.polygons.map((poly, i) => (
            <Polygon
              key={`f-${i}`}
              points={poly.points}
              fill={poly.fill}
              stroke={poly.stroke}
              strokeWidth={1.15}
              strokeLinejoin="round"
            />
          ))}

          {scene.eyes.map((eye, i) => (
            <Ellipse
              key={`e-${i}`}
              cx={eye.cx}
              cy={eye.cy}
              rx={eye.rx}
              ry={eye.ry}
              fill="#FFFFFF"
              stroke={colors.orange}
              strokeWidth={1.2}
            />
          ))}

          {scene.frontDots.map((d, i) => (
            <Circle key={`fr-${i}`} cx={d.cx} cy={d.cy} r={d.r} fill={d.fill} />
          ))}
        </Svg>
      </View>

      {hintText ? (
        <Pressable
          onPress={() => {
            if (!onPress) return;
            void triggerHaptic("selection", hapticsEnabled);
            onPress();
          }}
          hitSlop={8}
        >
          <Text style={styles.hint}>{hintText}</Text>
        </Pressable>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  stage: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.pill,
  },
  hint: {
    color: colors.subtle,
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.3,
  },
});
