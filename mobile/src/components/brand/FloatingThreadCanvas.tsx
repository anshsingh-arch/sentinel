import React, { useEffect, useMemo, useRef, useState } from "react";
import { AppState, Platform, StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Stop } from "react-native-svg";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { colors } from "@/theme/tokens";

const WARM_ORANGE = "255,140,66";
const LIME = "195,212,92";

/**
 * Web canvas implementation reproducing the website's exact 72-strand 3D floating
 * warm-orange + olive-lime thread with glowing travelling particles and focal bloom.
 */
function WebFloatingThread({ reducedMotion }: { reducedMotion: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    let W = 0;
    let H = 0;
    let targetMx = 0;
    let targetMy = 0;
    let smoothMx = 0;
    let smoothMy = 0;
    let rafId = 0;
    let tabVisible = typeof document !== "undefined" ? !document.hidden : true;

    const resize = () => {
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      if (W === 0 || H === 0) return;
      canvas.width = W;
      canvas.height = H;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    const onPointerMove = (e: PointerEvent) => {
      targetMx = e.clientX / Math.max(1, window.innerWidth) - 0.5;
      targetMy = e.clientY / Math.max(1, window.innerHeight) - 0.5;
    };

    const onVisibilityChange = () => {
      tabVisible = !document.hidden;
      if (tabVisible && !reducedMotion && !rafId) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);

    const draw = (t: number) => {
      if (!tabVisible) {
        rafId = 0;
        return;
      }
      if (W === 0 || H === 0) {
        resize();
        if (W === 0 || H === 0) {
          if (!reducedMotion) rafId = window.requestAnimationFrame(draw);
          return;
        }
      }

      smoothMx += (targetMx - smoothMx) * 0.07;
      smoothMy += (targetMy - smoothMy) * 0.07;

      const px = W * (0.48 + 0.14 * Math.sin(t / 4600)) + smoothMx * 24;
      const py = H * (0.42 + 0.12 * Math.cos(t / 5400)) + smoothMy * 24;
      const pxRatio = Math.max(0.08, Math.min(0.92, px / W));

      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";

      const makeGrad = (core: string, edge: string, al: number) => {
        const gr = ctx.createLinearGradient(0, 0, W, 0);
        gr.addColorStop(0, `rgba(${edge},0)`);
        gr.addColorStop(pxRatio * 0.5, `rgba(${edge},${al * 0.72})`);
        gr.addColorStop(pxRatio, `rgba(${core},${Math.min(1, al * 1.38)})`);
        gr.addColorStop(
          Math.min(0.98, pxRatio + (1 - pxRatio) * 0.45),
          `rgba(${edge},${al * 0.9})`,
        );
        gr.addColorStop(1, `rgba(${core},0)`);
        return gr;
      };

      const gradsOrange = [
        makeGrad(WARM_ORANGE, LIME, 0.16),
        makeGrad(WARM_ORANGE, LIME, 0.3),
        makeGrad(WARM_ORANGE, LIME, 0.46),
      ];
      const gradsLime = [
        makeGrad(LIME, WARM_ORANGE, 0.15),
        makeGrad(LIME, WARM_ORANGE, 0.29),
        makeGrad(LIME, WARM_ORANGE, 0.44),
      ];

      const timePhase = t / 5600;
      const wavePhase = t / 1100;

      for (let i = 0; i < 72; i++) {
        const a = i * 2.39996 + timePhase;
        const R = H * (0.22 + (0.24 * ((i * 37) % 72)) / 72);
        const isLime = i % 2 === 0;

        const r7 = R * 0.585662;
        const z7 = Math.sin(a + 1.26) * r7;
        const depth = 600 / (600 + z7);
        const bucket = depth < 0.85 ? 0 : depth < 1.08 ? 1 : 2;

        ctx.strokeStyle = isLime ? gradsLime[bucket] : gradsOrange[bucket];
        ctx.lineWidth = depth * depth * 0.85;
        ctx.beginPath();

        for (let j = -24; j <= 24; j++) {
          const u = j / 24;
          const absU = Math.abs(u);
          const r = R * absU * Math.sqrt(absU);
          const q = a + u * 1.75;
          const z = Math.sin(q) * r;
          const s = 600 / (600 + z);
          const x = px + u * (u < 0 ? px : W - px) * s;
          const y = py + (Math.cos(q) * r + Math.sin(wavePhase + i + u * 3.8) * 8 * absU) * s;
          if (j === -24) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        if (i % 3 === 0) {
          const u = ((t / 2900 + i * 0.137) % 2) - 1;
          const absU = Math.abs(u);
          const r = R * absU * Math.sqrt(absU);
          const q = a + u * 1.75;
          const z = Math.sin(q) * r;
          const s = 600 / (600 + z);
          const sx = px + u * (u < 0 ? px : W - px) * s;
          const sy = py + (Math.cos(q) * r + Math.sin(wavePhase + i + u * 3.8) * 8 * absU) * s;
          ctx.fillStyle = `rgba(${i % 6 === 0 ? WARM_ORANGE : LIME},0.88)`;
          ctx.beginPath();
          ctx.arc(sx, sy, 1.55 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const gl = ctx.createRadialGradient(px, py, 0, px, py, 112);
      gl.addColorStop(0, "rgba(255,238,218,0.92)");
      gl.addColorStop(0.18, `rgba(${WARM_ORANGE},0.55)`);
      gl.addColorStop(0.45, `rgba(${LIME},0.14)`);
      gl.addColorStop(1, `rgba(${WARM_ORANGE},0)`);
      ctx.fillStyle = gl;
      ctx.fillRect(px - 112, py - 112, 224, 224);

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    draw(0);

    return () => {
      ro.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [reducedMotion]);

  return React.createElement("canvas", {
    ref: canvasRef,
    "aria-hidden": true,
    style: {
      position: "fixed",
      inset: 0,
      width: "100%",
      height: "100%",
      pointerEvents: "none",
      opacity: 0.92,
    },
  });
}

// Native 3D thread parameters — identical converging perspective math to the website's HeroFlowCanvas
const NATIVE_W = 400;
const NATIVE_H = 840;
const NATIVE_STRANDS = 26;
const NATIVE_SEGMENTS = 14;

interface NativeThreadFrame {
  px: number;
  py: number;
  strands: { d: string; isLime: boolean; strokeWidth: number; opacity: number }[];
  sparks: { cx: number; cy: number; r: number; fill: string }[];
}

function buildNativeThreadFrame(tMs: number): NativeThreadFrame {
  const px = NATIVE_W * (0.5 + 0.14 * Math.sin(tMs / 4400));
  const py = NATIVE_H * (0.43 + 0.08 * Math.cos(tMs / 5200));
  const timePhase = tMs / 5200;
  const wavePhase = tMs / 1100;

  const strands: NativeThreadFrame["strands"] = [];
  const sparks: NativeThreadFrame["sparks"] = [];

  for (let i = 0; i < NATIVE_STRANDS; i++) {
    const a = i * 2.39996 + timePhase;
    const R = NATIVE_H * (0.16 + (0.22 * ((i * 19) % NATIVE_STRANDS)) / NATIVE_STRANDS);
    const isLime = i % 2 === 0;

    const r7 = R * 0.585662;
    const z7 = Math.sin(a + 1.26) * r7;
    const depth = 600 / (600 + z7);
    const opacity = depth < 0.88 ? 0.28 : depth < 1.08 ? 0.52 : 0.78;
    const strokeWidth = Math.max(0.75, depth * depth * 0.95);

    let d = "";
    for (let j = -NATIVE_SEGMENTS; j <= NATIVE_SEGMENTS; j++) {
      const u = j / NATIVE_SEGMENTS;
      const absU = Math.abs(u);
      const r = R * absU * Math.sqrt(absU);
      const q = a + u * 1.75;
      const z = Math.sin(q) * r;
      const s = 600 / (600 + z);
      const x = px + u * (u < 0 ? px : NATIVE_W - px) * s;
      const y = py + (Math.cos(q) * r + Math.sin(wavePhase + i + u * 3.8) * 7 * absU) * s;
      d += j === -NATIVE_SEGMENTS ? `M${x.toFixed(1)} ${y.toFixed(1)}` : `L${x.toFixed(1)} ${y.toFixed(1)}`;
    }

    strands.push({ d, isLime, strokeWidth, opacity });

    // Glowing travelling spark particle along every 3rd strand
    if (i % 3 === 0) {
      const u = ((tMs / 2800 + i * 0.173) % 2) - 1;
      const absU = Math.abs(u);
      const r = R * absU * Math.sqrt(absU);
      const q = a + u * 1.75;
      const z = Math.sin(q) * r;
      const s = 600 / (600 + z);
      const cx = px + u * (u < 0 ? px : NATIVE_W - px) * s;
      const cy = py + (Math.cos(q) * r + Math.sin(wavePhase + i + u * 3.8) * 7 * absU) * s;
      sparks.push({
        cx,
        cy,
        r: Math.max(1.2, 1.85 * s),
        fill: i % 6 === 0 ? colors.orange : colors.lime,
      });
    }
  }

  return { px, py, strands, sparks };
}

/**
 * Native iOS / Android real-time 3D perspective floating thread reproducing the website's
 * converging warm-orange + olive-lime ribbon weave with smooth 30fps native cadence & AppState pause.
 */
function NativeFloatingThread({ reducedMotion }: { reducedMotion: boolean }) {
  const [tickMs, setTickMs] = useState(0);
  const startRef = useRef(Date.now());
  const activeRef = useRef(true);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      activeRef.current = state === "active";
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (reducedMotion) return;
    // 33ms (~30fps) keeps the 3D ribbon silky smooth while leaving ample headroom for keyboard/inputs
    const id = setInterval(() => {
      if (!activeRef.current) return;
      setTickMs(Date.now() - startRef.current);
    }, 33);
    return () => clearInterval(id);
  }, [reducedMotion]);

  const frame = useMemo(() => buildNativeThreadFrame(tickMs), [tickMs]);

  return (
    <View style={styles.nativeWrap} pointerEvents="none" aria-hidden>
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${NATIVE_W} ${NATIVE_H}`}
        preserveAspectRatio="xMidYMid slice"
      >
        <Defs>
          <LinearGradient id="ntOrange" x1="0%" y1="50%" x2="100%" y2="50%">
            <Stop offset="0%" stopColor={colors.lime} stopOpacity="0" />
            <Stop offset="26%" stopColor={colors.lime} stopOpacity="0.65" />
            <Stop offset="50%" stopColor={colors.orange} stopOpacity="1" />
            <Stop offset="76%" stopColor={colors.lime} stopOpacity="0.72" />
            <Stop offset="100%" stopColor={colors.orange} stopOpacity="0" />
          </LinearGradient>
          <LinearGradient id="ntLime" x1="0%" y1="50%" x2="100%" y2="50%">
            <Stop offset="0%" stopColor={colors.orange} stopOpacity="0" />
            <Stop offset="26%" stopColor={colors.orange} stopOpacity="0.62" />
            <Stop offset="50%" stopColor={colors.lime} stopOpacity="1" />
            <Stop offset="76%" stopColor={colors.orange} stopOpacity="0.68" />
            <Stop offset="100%" stopColor={colors.lime} stopOpacity="0" />
          </LinearGradient>
          <RadialGradient id="ntFocal" cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor="#FFEEDA" stopOpacity="0.92" />
            <Stop offset="22%" stopColor={colors.orange} stopOpacity="0.54" />
            <Stop offset="54%" stopColor={colors.lime} stopOpacity="0.16" />
            <Stop offset="100%" stopColor={colors.bg} stopOpacity="0" />
          </RadialGradient>
        </Defs>

        {frame.strands.map((st, idx) => (
          <Path
            key={idx}
            d={st.d}
            stroke={st.isLime ? "url(#ntLime)" : "url(#ntOrange)"}
            strokeWidth={st.strokeWidth}
            strokeOpacity={st.opacity}
            fill="none"
          />
        ))}

        {frame.sparks.map((sp, idx) => (
          <Circle key={idx} cx={sp.cx} cy={sp.cy} r={sp.r} fill={sp.fill} opacity={0.9} />
        ))}

        <Circle cx={frame.px} cy={frame.py} r={96} fill="url(#ntFocal)" />
      </Svg>
    </View>
  );
}

/**
 * Full-screen SENTINEL floating thread background matching the website's HeroFlowCanvas.
 */
export const FloatingThreadCanvas = React.memo(function FloatingThreadCanvas() {
  const { reducedMotion } = useReducedMotion();
  if (Platform.OS === "web") {
    return <WebFloatingThread reducedMotion={reducedMotion} />;
  }
  return <NativeFloatingThread reducedMotion={reducedMotion} />;
});

const styles = StyleSheet.create({
  nativeWrap: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: "hidden",
  },
});
