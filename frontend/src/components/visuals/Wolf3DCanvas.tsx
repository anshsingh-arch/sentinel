"use client";

import { useEffect, useRef } from "react";

const PALETTE: [string, string] = ["255,140,66", "195,212,92"];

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

/**
 * Interactive 360-degree rotating 3D geometric wolf head + 90-particle orbital ring:
 * - Smooth continuous 360-degree Y-axis rotation
 * - Follows cursor smoothly in yaw & pitch
 * - Click / tap triggers a responsive, springy head nod
 * - Eyes naturally occlude when facing away during the 360-degree spin
 */
export function Wolf3DCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const wc = canvasRef.current;
    if (!wc) return;
    const g = wc.getContext("2d", { alpha: true });
    if (!g) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 0;
    let H = 0;
    let mx = 0;
    let my = 0;
    let targetMx = 0;
    let targetMy = 0;
    let spinYaw = 0;
    let lastTime = performance.now();
    let nodStartTime = -1;
    let rafId = 0;
    let visible = true;

    const resize = () => {
      const d = Math.min(window.devicePixelRatio || 1, 1.5);
      W = wc.clientWidth;
      H = wc.clientHeight;
      if (W === 0 || H === 0) return;
      wc.width = Math.round(W * d);
      wc.height = Math.round(H * d);
      g.setTransform(d, 0, 0, d, 0, 0);
    };

    const renderFrame = (t: number) => {
      if (W === 0 || H === 0) {
        resize();
        if (W === 0 || H === 0) return;
      }

      const dt = Math.min(0.05, Math.max(0, (t - lastTime) / 1000));
      lastTime = t;

      // Smooth cursor following
      mx += (targetMx - mx) * 0.1;
      my += (targetMy - my) * 0.1;

      // Continuous silky 360-degree Y-axis rotation
      if (!reducedMotion) {
        spinYaw = (spinYaw + dt * 0.62) % (Math.PI * 2);
      }

      // Expressive double-nod pitch wave when clicked
      let nodPitch = 0;
      if (nodStartTime >= 0) {
        const elapsed = (t - nodStartTime) / 1000;
        if (elapsed < 0.85) {
          const decay = Math.exp(-elapsed * 3.4);
          nodPitch = Math.sin(elapsed * Math.PI * 4.2) * 0.44 * decay;
        } else {
          nodStartTime = -1;
        }
      }

      g.clearRect(0, 0, W, H);

      const yaw = spinYaw + mx * 1.15;
      const pit = my * 0.55 + nodPitch;
      const S = Math.min(W, H) * 0.33;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const cosP = Math.cos(pit);
      const sinP = Math.sin(pit);

      const pr = ([X, Y, Z]: readonly [number, number, number]): [number, number, number] => {
        const x1 = X * cosY + Z * sinY;
        const z1 = Z * cosY - X * sinY;
        const y1 = Y * cosP - z1 * sinP;
        const z2 = Y * sinP + z1 * cosP;
        const s = 4 / (4 - z2);
        return [W / 2 + x1 * S * s, H / 2 + y1 * S * s, z2];
      };

      const ring = (back: boolean) => {
        for (let k = 0; k < 90; k++) {
          const q = (k / 90) * 6.283 + t / 3000;
          const p = pr([Math.cos(q) * 1.65, 0.25 + Math.sin(q) * 0.28, Math.sin(q) * 1.65]);
          if (p[2] < 0 !== back) continue;
          g.fillStyle = `rgba(${PALETTE[k % 2]},${k % 15 ? 0.45 : 1})`;
          g.beginPath();
          g.arc(p[0], p[1], k % 15 ? 1.3 : 4, 0, Math.PI * 2);
          g.fill();
        }
      };

      ring(true);

      const faces: { p: [number, number, number][]; z: number }[] = [];
      for (const m of [1, -1]) {
        for (const f of FACES) {
          const p = f.map((idx) => {
            const v = VERTICES[idx];
            return pr([v[0] * m, v[1], v[2]]);
          });
          faces.push({ p, z: (p[0][2] + p[1][2] + p[2][2]) / 3 });
        }
      }

      faces
        .sort((a, b) => a.z - b.z)
        .forEach(({ p, z }) => {
          g.beginPath();
          g.moveTo(p[0][0], p[0][1]);
          g.lineTo(p[1][0], p[1][1]);
          g.lineTo(p[2][0], p[2][1]);
          g.closePath();
          g.fillStyle = `rgba(${PALETTE[z > 0.3 ? 0 : 1]},${0.05 + Math.max(0, z) * 0.14})`;
          g.fill();
          g.strokeStyle = `rgba(${PALETTE[1]},${0.35 + Math.max(0, z) * 0.5})`;
          g.lineWidth = 1.2;
          g.stroke();
        });

      // Only draw glowing eyes when the wolf's face is turned toward the viewer
      for (const m of [1, -1]) {
        const p = pr([0.3 * m, -0.06, 0.68]);
        if (p[2] > 0.15) {
          const eyeAlpha = Math.min(1, (p[2] - 0.15) / 0.35);
          g.save();
          g.globalAlpha = eyeAlpha;
          g.shadowColor = `rgb(${PALETTE[0]})`;
          g.shadowBlur = 18;
          g.fillStyle = "#fff";
          g.beginPath();
          g.ellipse(p[0], p[1], 6, 3, -0.35 * m, 0, Math.PI * 2);
          g.fill();
          g.restore();
        }
      }

      ring(false);
    };

    const tick = (t: number) => {
      if (!visible) {
        rafId = 0;
        return;
      }
      renderFrame(t);
      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const ro = new ResizeObserver(() => {
      resize();
      renderFrame(performance.now());
    });
    ro.observe(wc);
    resize();

    const onPointerMove = (e: PointerEvent) => {
      targetMx = e.clientX / Math.max(1, window.innerWidth) - 0.5;
      targetMy = e.clientY / Math.max(1, window.innerHeight) - 0.5;
    };
    const triggerNod = () => {
      if (reducedMotion) return;
      nodStartTime = performance.now();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        triggerNod();
      }
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    wc.addEventListener("click", triggerNod);
    wc.addEventListener("keydown", onKeyDown);

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible && !reducedMotion && !rafId) {
          lastTime = performance.now();
          rafId = window.requestAnimationFrame(tick);
        }
      },
      { threshold: 0.01 },
    );
    io.observe(wc);

    renderFrame(performance.now());
    if (!reducedMotion) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      wc.removeEventListener("click", triggerNod);
      wc.removeEventListener("keydown", onKeyDown);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      id="wolf3d"
      ref={canvasRef}
      role="button"
      tabIndex={0}
      title="Click to make the wolf nod"
      aria-label="Interactive 360-degree 3D wolf head — click to nod"
      className="sl-wolf3d"
      style={{ cursor: "pointer" }}
    />
  );
}
