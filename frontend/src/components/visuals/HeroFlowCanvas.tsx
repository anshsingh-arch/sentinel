"use client";

import { useEffect, useRef } from "react";

// Warm Orange (#FF8C42) + Olive Lime (#C3D45C) harmonious thread weave
const WARM_ORANGE = "255,140,66";
const LIME = "195,212,92";

/**
 * Silky-smooth full-page 72-strand 3D floating thread weaving Electric Blue & Lime:
 * - Smooth exponential lerping for scroll & pointer motion (zero jitter/snapping)
 * - Balanced lime + electric blue ribbon gradients with travelling glowing particles
 * - DPR = 1 + ResizeObserver + tab-visibility pause for rock-solid 60fps
 */
export function HeroFlowCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 0;
    let H = 0;
    let targetMx = 0;
    let targetMy = 0;
    let smoothMx = 0;
    let smoothMy = 0;
    let smoothSy = window.scrollY;
    let rafId = 0;
    let tabVisible = !document.hidden;

    const resize = () => {
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      if (W === 0 || H === 0) return;
      canvas.width = W;
      canvas.height = H;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    };

    const onScroll = () => {
      canvas.classList.toggle("soft", window.scrollY > 400);
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();
    onScroll();

    const onPointerMove = (e: PointerEvent) => {
      targetMx = e.clientX / window.innerWidth - 0.5;
      targetMy = e.clientY / window.innerHeight - 0.5;
    };

    const onVisibilityChange = () => {
      tabVisible = !document.hidden;
      if (tabVisible && !reducedMotion && !rafId) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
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

      // Exponential smoothing for buttery-smooth scroll & pointer inertia
      smoothSy += (window.scrollY - smoothSy) * 0.08;
      smoothMx += (targetMx - smoothMx) * 0.07;
      smoothMy += (targetMy - smoothMy) * 0.07;

      const px = W * (0.46 + 0.24 * Math.sin(smoothSy / 860)) + smoothMx * 26;
      const py = H * (0.54 + 0.2 * Math.sin(smoothSy / 600)) + smoothMy * 26;
      const pxRatio = Math.max(0.06, Math.min(0.94, px / W));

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
        // Balanced 50/50 Electric Blue & Lime interweaving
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

        // Smooth glowing dot travelling along every 3rd thread (alternating Electric Blue & Lime)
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

      // Soft Warm Orange + subtle Lime core bloom at ribbon focal point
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
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return <canvas id="fx" ref={canvasRef} aria-hidden="true" className="sl-fx-global" />;
}
