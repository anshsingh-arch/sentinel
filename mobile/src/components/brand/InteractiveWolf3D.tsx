import { usePathname } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { AppState, PanResponder, Platform, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, Ellipse, Polygon, RadialGradient, Stop } from "react-native-svg";
import { useApp } from "@/context/AppContext";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { colors, radii } from "@/theme/tokens";
import { triggerHaptic } from "@/utils/haptics";

export type WolfThreatMood = "calm" | "alert" | "critical";

export interface InteractiveWolf3DProps {
  /** Drives subtle ambient mood cue while keeping the wolf strictly olive-lime. */
  mood?: WolfThreatMood;
  /** Square viewport size in pixels (default 172). */
  size?: number;
  /** Optional tap handler fired alongside the head nod. */
  onPress?: () => void;
  /** Optional subtle caption below the 3D stage. */
  hintText?: string;
  /** Keep spinning even outside Home (e.g., inside the interactive tutorial). */
  alwaysActive?: boolean;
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

// Signature website SENTINEL wolf palette: strictly olive-lime (#C3D45C) + soft mint (#DCE6A6)
// with subtle warm-orange (#FF8C42) eye rim & orbital ring accents.
const LIME_RGB = "195,212,92";
const MINT_RGB = "220,230,166";
const ORANGE_RGB = "255,140,66";

const RING_PARTICLES = 36;

interface ProjectedScene {
  backDots: { cx: number; cy: number; r: number; fill: string }[];
  frontDots: { cx: number; cy: number; r: number; fill: string }[];
  polygons: { points: string; fill: string; stroke: string }[];
  eyes: { cx: number; cy: number; rx: number; ry: number; opacity: number }[];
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
  for (let k = 0; k < RING_PARTICLES; k++) {
    const q = (k / RING_PARTICLES) * Math.PI * 2 + tSec * 0.38;
    const [cx, cy, z] = project([Math.cos(q) * 1.58, 0.22 + Math.sin(q) * 0.25, Math.sin(q) * 1.58]);
    const isBeacon = k % 9 === 0;
    const rgb = k % 2 === 0 ? LIME_RGB : ORANGE_RGB;
    const dot = {
      cx,
      cy,
      r: isBeacon ? 2.6 : 1.15,
      fill: `rgba(${rgb},${isBeacon ? 0.92 : 0.44})`,
    };
    if (z < 0) backDots.push(dot);
    else frontDots.push(dot);
  }

  const rawFaces: { pts: [number, number, number][]; z: number }[] = [];
  for (const m of [1, -1] as const) {
    for (const f of FACES) {
      const pts = f.map((idx) => {
        const v = VERTICES[idx];
        return project([v[0] * m, v[1], v[2]]);
      });
      rawFaces.push({ pts, z: (pts[0][2] + pts[1][2] + pts[2][2]) / 3 });
    }
  }
  rawFaces.sort((a, b) => a.z - b.z);

  const polygons = rawFaces.map(({ pts, z }) => {
    const fillRgb = z > 0.32 ? MINT_RGB : LIME_RGB;
    const fillAlpha = (0.07 + Math.max(0, z) * 0.16).toFixed(2);
    const strokeAlpha = (0.44 + Math.max(0, z) * 0.5).toFixed(2);
    return {
      points: `${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)} ${pts[1][0].toFixed(1)},${pts[1][1].toFixed(1)} ${pts[2][0].toFixed(1)},${pts[2][1].toFixed(1)}`,
      fill: `rgba(${fillRgb},${fillAlpha})`,
      stroke: `rgba(${LIME_RGB},${strokeAlpha})`,
    };
  });

  // Backface-culled eyes: naturally disappear when the wolf turns 180deg away during 360deg spin
  const eyes: ProjectedScene["eyes"] = [];
  for (const m of [1, -1] as const) {
    const [cx, cy, z] = project([0.3 * m, -0.06, 0.68]);
    if (z > 0.15) {
      eyes.push({
        cx,
        cy,
        rx: size * 0.028,
        ry: size * 0.015,
        opacity: Math.min(1, (z - 0.15) / 0.35),
      });
    }
  }

  return { backDots, frontDots, polygons, eyes };
}

/**
 * Interactive 360-degree 3D Olive-Lime Wolf Shield:
 * - Continuous smooth 360-degree Y-axis rotation
 * - Free 360-degree finger drag with angular inertia on mobile + cursor tracking on web
 * - Tap / click makes the wolf perform a responsive, expressive head nod
 * - Auto-pauses offscreen and on background to keep mobile buttery-smooth
 */
export const InteractiveWolf3D = React.memo(function InteractiveWolf3D({
  mood: _mood = "calm",
  size = 172,
  onPress,
  hintText = "Drag 360° · Tap to nod",
  alwaysActive = false,
}: InteractiveWolf3DProps) {
  const { reducedMotion } = useReducedMotion();
  const { hapticsEnabled } = useApp();
  const pathname = usePathname();
  const isActive =
    alwaysActive || pathname === "/" || pathname === "/index" || pathname === "/(tabs)";

  const yawRef = useRef(0.2);
  const pitchRef = useRef(-0.04);
  const velYawRef = useRef(0);
  const targetCursorXRef = useRef(0);
  const targetCursorYRef = useRef(0);
  const smoothCursorXRef = useRef(0);
  const smoothCursorYRef = useRef(0);
  const nodStartMsRef = useRef(-1);
  const isDraggingRef = useRef(false);
  const lastDxRef = useRef(0);
  const lastDyRef = useRef(0);
  const totalDragRef = useRef(0);
  const appActiveRef = useRef(true);

  const [frame, setFrame] = useState<{ yaw: number; pitch: number; tSec: number }>({
    yaw: 0.2,
    pitch: -0.04,
    tSec: 0,
  });

  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState) => {
      appActiveRef.current = nextState === "active";
    });
    return () => sub.remove();
  }, []);

  // Smooth cursor tracking on web / desktop browser
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const onPointerMove = (e: PointerEvent) => {
      targetCursorXRef.current = e.clientX / Math.max(1, window.innerWidth) - 0.5;
      targetCursorYRef.current = e.clientY / Math.max(1, window.innerHeight) - 0.5;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => window.removeEventListener("pointermove", onPointerMove);
  }, []);

  useEffect(() => {
    if (reducedMotion || !isActive) {
      if (reducedMotion) {
        setFrame({ yaw: 0.2, pitch: -0.04, tSec: 0 });
      }
      return;
    }

    let rafId = 0;
    let lastCommit = 0;
    let lastStepMs = Date.now();
    const frameIntervalMs = Platform.OS === "web" ? 16 : 26;
    const startMs = Date.now();

    const tick = (now: number) => {
      if (appActiveRef.current && now - lastCommit >= frameIntervalMs) {
        lastCommit = now;
        const nowWall = Date.now();
        const dt = Math.min(0.05, Math.max(0.008, (nowWall - lastStepMs) / 1000));
        lastStepMs = nowWall;
        const tSec = (nowWall - startMs) / 1000;

        smoothCursorXRef.current += (targetCursorXRef.current - smoothCursorXRef.current) * 0.1;
        smoothCursorYRef.current += (targetCursorYRef.current - smoothCursorYRef.current) * 0.1;

        if (!isDraggingRef.current) {
          // Continuous 360-degree idle rotation + smooth inertial glide after finger flick
          yawRef.current = (yawRef.current + dt * 0.65 + velYawRef.current) % (Math.PI * 2);
          velYawRef.current *= 0.92;
          // Gently level pitch back to resting tilt
          pitchRef.current *= 0.92;
        }

        // Expressive double head-nod on tap/click
        let nodPitch = 0;
        if (nodStartMsRef.current >= 0) {
          const elapsed = (nowWall - nodStartMsRef.current) / 1000;
          if (elapsed < 0.85) {
            const decay = Math.exp(-elapsed * 3.4);
            nodPitch = Math.sin(elapsed * Math.PI * 4.2) * 0.46 * decay;
          } else {
            nodStartMsRef.current = -1;
          }
        }

        setFrame({
          yaw: yawRef.current + smoothCursorXRef.current * 0.95,
          pitch: pitchRef.current + smoothCursorYRef.current * 0.45 + nodPitch,
          tSec,
        });
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isActive, reducedMotion]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          isDraggingRef.current = true;
          lastDxRef.current = 0;
          lastDyRef.current = 0;
          totalDragRef.current = 0;
          velYawRef.current = 0;
        },
        onPanResponderMove: (_, g) => {
          const dDx = g.dx - lastDxRef.current;
          const dDy = g.dy - lastDyRef.current;
          lastDxRef.current = g.dx;
          lastDyRef.current = g.dy;
          totalDragRef.current += Math.abs(dDx) + Math.abs(dDy);

          const deltaYaw = dDx * 0.015;
          yawRef.current = (yawRef.current + deltaYaw) % (Math.PI * 2);
          velYawRef.current = deltaYaw * 0.55;
          pitchRef.current = Math.max(-0.55, Math.min(0.55, pitchRef.current + dDy * 0.01));
        },
        onPanResponderRelease: () => {
          isDraggingRef.current = false;
          if (totalDragRef.current < 12) {
            // Crisp tap -> trigger expressive wolf head nod + haptic!
            nodStartMsRef.current = Date.now();
            void triggerHaptic("light", hapticsEnabled);
            if (onPress) onPress();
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
        accessible
        accessibilityRole="button"
        accessibilityLabel="Interactive 360-degree 3D Sentinel wolf shield — drag to spin or tap to nod"
        style={[styles.stage, { width: size, height: size }]}
      >
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <Defs>
            <RadialGradient id="wolfAura3d" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor={colors.lime} stopOpacity="0.24" />
              <Stop offset="58%" stopColor={colors.orange} stopOpacity="0.08" />
              <Stop offset="100%" stopColor={colors.bg} stopOpacity="0" />
            </RadialGradient>
          </Defs>

          <Circle cx={size / 2} cy={size / 2} r={size * 0.48} fill="url(#wolfAura3d)" />

          {scene.backDots.map((d, idx) => (
            <Circle key={`b-${idx}`} cx={d.cx} cy={d.cy} r={d.r} fill={d.fill} />
          ))}

          {scene.polygons.map((poly, idx) => (
            <Polygon
              key={`f-${idx}`}
              points={poly.points}
              fill={poly.fill}
              stroke={poly.stroke}
              strokeWidth={1.15}
              strokeLinejoin="round"
            />
          ))}

          {scene.eyes.map((eye, idx) => (
            <Ellipse
              key={`e-${idx}`}
              cx={eye.cx}
              cy={eye.cy}
              rx={eye.rx}
              ry={eye.ry}
              fill="#FFFFFF"
              fillOpacity={eye.opacity}
              stroke={colors.orange}
              strokeWidth={0.95}
              strokeOpacity={eye.opacity}
            />
          ))}

          {scene.frontDots.map((d, idx) => (
            <Circle key={`fr-${idx}`} cx={d.cx} cy={d.cy} r={d.r} fill={d.fill} />
          ))}
        </Svg>
      </View>

      {hintText ? <Text style={styles.hint}>{hintText}</Text> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    justifyContent: "center",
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
    marginTop: 2,
  },
});
