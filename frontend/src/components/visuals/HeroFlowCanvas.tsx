"use client";

import { useEffect, useRef } from "react";

const PALETTE: [string, string] = ["245,107,234", "195,212,92"];

/**
 * Exact 72-strand 3D helical floating thread animation from the original SENTINEL design,
 * optimized to 60fps via ResizeObserver (no per-frame canvas reallocation) and
 * off-screen IntersectionObserver pausing.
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
    let mx = 0;
    let my = 0;
    let targetMx = 0;
    let targetMy = 0;
    let rafId = 0;
    let visible = true;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      if (W === 0 || H === 0) return;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    const onPointerMove = (e: PointerEvent) => {
      targetMx = e.clientX / window.innerWidth - 0.5;
      targetMy = e.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const draw = (t: number) => {
      if (!visible) {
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

      mx += (targetMx - mx) * 0.1;
      my += (targetMy - my) * 0.1;

      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";

      const px = W * 0.46 + mx * 24;
      const py = H * 0.55 + my * 24;
      const pxRatio = Math.max(0.05, Math.min(0.95, px / W));

      // Bucket depth alphas into 3 pre-built gradients per color (6 allocs instead of 72)
      const makeGrad = (col: string, al: number) => {
        const gr = ctx.createLinearGradient(0, 0, W, 0);
        gr.addColorStop(0, `rgba(${PALETTE[1]},0)`);
        gr.addColorStop(pxRatio, `rgba(${PALETTE[0]},${Math.min(1, al * 1.45)})`);
        gr.addColorStop(0.75, `rgba(${col},${al})`);
        gr.addColorStop(1, `rgba(${PALETTE[1]},0)`);
        return gr;
      };

      const gradsPink = [
        makeGrad(PALETTE[0], 0.14),
        makeGrad(PALETTE[0], 0.28),
        makeGrad(PALETTE[0], 0.44),
      ];
      const gradsLime = [
        makeGrad(PALETTE[1], 0.14),
        makeGrad(PALETTE[1], 0.28),
        makeGrad(PALETTE[1], 0.44),
      ];

      for (let i = 0; i < 72; i++) {
        const a = i * 2.39996 + t / 5000;
        const R = H * (0.22 + (0.24 * ((i * 37) % 72)) / 72);
        const isLime = i % 3 !== 0;

        // Compute depth at u = 0.7 exactly as in the original formula
        const r7 = R * 0.585662; // 0.7^1.5
        const z7 = Math.sin(a + 1.26) * r7;
        const depth = 600 / (600 + z7);
        const bucket = depth < 0.85 ? 0 : depth < 1.08 ? 1 : 2;

        ctx.strokeStyle = isLime ? gradsLime[bucket] : gradsPink[bucket];
        ctx.lineWidth = depth * depth * 0.85;
        ctx.beginPath();

        for (let j = -20; j <= 20; j++) {
          const u = j / 20;
          const absU = Math.abs(u);
          const r = R * absU * Math.sqrt(absU);
          const q = a + u * 1.8;
          const z = Math.sin(q) * r;
          const s = 600 / (600 + z);
          const x = px + u * (u < 0 ? px : W - px) * s;
          const y = py + (Math.cos(q) * r + Math.sin(t / 900 + i + u * 4) * 9 * absU) * s;
          if (j === -20) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Subtle glowing pulse spark travelling along every 3rd thread
        if (i % 3 === 0) {
          const u = ((t / 2600 + i * 0.137) % 2) - 1;
          const absU = Math.abs(u);
          const r = R * absU * Math.sqrt(absU);
          const q = a + u * 1.8;
          const z = Math.sin(q) * r;
          const s = 600 / (600 + z);
          const sx = px + u * (u < 0 ? px : W - px) * s;
          const sy = py + (Math.cos(q) * r + Math.sin(t / 900 + i + u * 4) * 9 * absU) * s;
          ctx.fillStyle = `rgba(${i % 6 === 0 ? PALETTE[0] : PALETTE[1]},0.75)`;
          ctx.beginPath();
          ctx.arc(sx, sy, 1.4 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const gl = ctx.createRadialGradient(px, py, 0, px, py, 100);
      gl.addColorStop(0, "rgba(255,225,252,.9)");
      gl.addColorStop(0.18, `rgba(${PALETTE[0]},.55)`);
      gl.addColorStop(1, `rgba(${PALETTE[0]},0)`);
      ctx.fillStyle = gl;
      ctx.fillRect(px - 100, py - 100, 200, 200);

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible && !reducedMotion && !rafId) {
          rafId = window.requestAnimationFrame(draw);
        }
      },
      { threshold: 0.01 },
    );
    io.observe(canvas);

    draw(0);

    return () => {
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      id="fx"
      ref={canvasRef}
      aria-hidden="true"
      className="sl-fx"
    />
  );
}
