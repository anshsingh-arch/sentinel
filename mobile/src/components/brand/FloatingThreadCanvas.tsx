import React, { useEffect, useRef } from "react";
import { Animated, Easing, Platform, StyleSheet, View } from "react-native";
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
        gr.addColorStop(Math.min(0.98, pxRatio + (1 - pxRatio) * 0.45), `rgba(${edge},${al * 0.9})`);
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

/**
 * Native iOS / Android GPU-composited flowing warm-orange + olive-lime ribbon weave.
 */
function NativeFloatingThread({ reducedMotion }: { reducedMotion: boolean }) {
  const driftA = useRef(new Animated.Value(0)).current;
  const driftB = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reducedMotion) {
      driftA.setValue(0);
      driftB.setValue(0);
      return;
    }

    const loopA = Animated.loop(
      Animated.sequence([
        Animated.timing(driftA, {
          toValue: 1,
          duration: 5200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(driftA, {
          toValue: 0,
          duration: 5200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    const loopB = Animated.loop(
      Animated.sequence([
        Animated.timing(driftB, {
          toValue: 1,
          duration: 6400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(driftB, {
          toValue: 0,
          duration: 6400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loopA.start();
    loopB.start();
    return () => {
      loopA.stop();
      loopB.stop();
    };
  }, [driftA, driftB, reducedMotion]);

  const translateYA = driftA.interpolate({ inputRange: [0, 1], outputRange: [-18, 18] });
  const translateYB = driftB.interpolate({ inputRange: [0, 1], outputRange: [16, -16] });

  return (
    <View style={styles.nativeWrap} pointerEvents="none" aria-hidden>
      <Animated.View
        style={[
          styles.nativeLayer,
          reducedMotion ? undefined : { transform: [{ translateY: translateYA }] },
        ]}
      >
        <Svg width="100%" height="100%" viewBox="0 0 400 840" preserveAspectRatio="xMidYMid slice">
          <Defs>
            <LinearGradient id="threadOrange" x1="0%" y1="50%" x2="100%" y2="50%">
              <Stop offset="0%" stopColor={colors.lime} stopOpacity="0" />
              <Stop offset="30%" stopColor={colors.lime} stopOpacity="0.45" />
              <Stop offset="55%" stopColor={colors.orange} stopOpacity="0.85" />
              <Stop offset="85%" stopColor={colors.lime} stopOpacity="0.45" />
              <Stop offset="100%" stopColor={colors.orange} stopOpacity="0" />
            </LinearGradient>
            <RadialGradient id="threadFocal" cx="50%" cy="42%" r="28%">
              <Stop offset="0%" stopColor="#FFEEDA" stopOpacity="0.6" />
              <Stop offset="35%" stopColor={colors.orange} stopOpacity="0.32" />
              <Stop offset="70%" stopColor={colors.lime} stopOpacity="0.1" />
              <Stop offset="100%" stopColor={colors.bg} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx="200" cy="350" r="110" fill="url(#threadFocal)" />
          <Path d="M-20 260 C 90 190, 210 420, 420 290" stroke="url(#threadOrange)" strokeWidth="2.2" fill="none" />
          <Path d="M-20 330 C 120 250, 220 460, 420 340" stroke="url(#threadOrange)" strokeWidth="1.5" fill="none" opacity="0.8" />
          <Path d="M-20 410 C 110 300, 240 490, 420 370" stroke="url(#threadOrange)" strokeWidth="1.2" fill="none" opacity="0.65" />
          <Circle cx="136" cy="306" r="2.6" fill={colors.orange} />
          <Circle cx="272" cy="364" r="2.2" fill={colors.lime} />
        </Svg>
      </Animated.View>

      <Animated.View
        style={[
          styles.nativeLayer,
          reducedMotion ? undefined : { transform: [{ translateY: translateYB }] },
        ]}
      >
        <Svg width="100%" height="100%" viewBox="0 0 400 840" preserveAspectRatio="xMidYMid slice">
          <Defs>
            <LinearGradient id="threadLime" x1="0%" y1="50%" x2="100%" y2="50%">
              <Stop offset="0%" stopColor={colors.orange} stopOpacity="0" />
              <Stop offset="35%" stopColor={colors.orange} stopOpacity="0.4" />
              <Stop offset="60%" stopColor={colors.lime} stopOpacity="0.82" />
              <Stop offset="100%" stopColor={colors.lime} stopOpacity="0" />
            </LinearGradient>
          </Defs>
          <Path d="M-20 450 C 130 520, 210 260, 420 390" stroke="url(#threadLime)" strokeWidth="2.0" fill="none" />
          <Path d="M-20 500 C 140 540, 230 300, 420 440" stroke="url(#threadLime)" strokeWidth="1.3" fill="none" opacity="0.72" />
          <Circle cx="218" cy="378" r="2.5" fill={colors.lime} />
          <Circle cx="308" cy="402" r="2.0" fill={colors.orange} />
        </Svg>
      </Animated.View>
    </View>
  );
}

/**
 * Full-screen SENTINEL floating thread background matching the website's HeroFlowCanvas.
 */
export function FloatingThreadCanvas() {
  const { reducedMotion } = useReducedMotion();
  if (Platform.OS === "web") {
    return <WebFloatingThread reducedMotion={reducedMotion} />;
  }
  return <NativeFloatingThread reducedMotion={reducedMotion} />;
}

const styles = StyleSheet.create({
  nativeWrap: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: "hidden",
  },
  nativeLayer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
});
