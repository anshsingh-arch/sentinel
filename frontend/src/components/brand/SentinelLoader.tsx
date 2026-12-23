"use client";

import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

const WOLF_PATH =
  "M4 3l8 7h8l8-7-2 14-10 13L6 17zM6 17l7-1 3 7 3-7 7 1M12 10l4 6 4-6M14 26h4";

const LAYER_COUNT = 9;
const LAYER_SPACING_PX = 3;
const MIDDLE_INDEX = Math.floor(LAYER_COUNT / 2); // 4
const MIN_VISIBLE_MS = 900;
const MAX_WAIT_MS = 6000;
const FADE_OUT_MS = 600;

interface SentinelLoaderContextValue {
  isVisible: boolean;
  show: () => void;
  hide: () => void;
}

const SentinelLoaderContext = createContext<SentinelLoaderContextValue | null>(null);

export function useSentinelLoader(): SentinelLoaderContextValue {
  const ctx = useContext(SentinelLoaderContext);
  if (!ctx) {
    throw new Error("useSentinelLoader must be used within a <SentinelLoaderProvider />.");
  }
  return ctx;
}

export interface SentinelLoaderProps {
  visible: boolean;
}

/**
 * Full-screen 3D liquid-glass wolf-head loading overlay using pure CSS keyframes.
 */
export function SentinelLoader({ visible }: SentinelLoaderProps) {
  const [rendered, setRendered] = useState(visible);

  useEffect(() => {
    if (visible) {
      setRendered(true);
      return;
    }
    const timer = window.setTimeout(() => setRendered(false), FADE_OUT_MS);
    return () => window.clearTimeout(timer);
  }, [visible]);

  if (!rendered) {
    return null;
  }

  return (
    <>
      <style>{`
        @keyframes sentinel-wolf-spin {
          0% {
            transform: rotateX(14deg) rotateY(0deg);
          }
          100% {
            transform: rotateX(14deg) rotateY(360deg);
          }
        }

        @keyframes sentinel-orbit-spin {
          0% {
            transform: translate(-50%, -50%) rotateX(75deg) rotateZ(0deg);
          }
          100% {
            transform: translate(-50%, -50%) rotateX(75deg) rotateZ(360deg);
          }
        }

        .sentinel-loader-perspective {
          perspective: 600px;
          filter: drop-shadow(0 0 28px rgba(255, 140, 66, 0.48))
            drop-shadow(0 0 64px rgba(255, 140, 66, 0.24));
        }

        .sentinel-loader-stack {
          position: relative;
          width: 96px;
          height: 96px;
          transform-style: preserve-3d;
          transform: rotateX(14deg) rotateY(0deg);
          animation: sentinel-wolf-spin 2.6s ease-in-out infinite;
        }

        .sentinel-loader-orbit {
          position: absolute;
          top: 50%;
          left: 50%;
          width: 176px;
          height: 176px;
          border-radius: 9999px;
          border: 2px dashed #FF8C42;
          pointer-events: none;
          transform: translate(-50%, -50%) rotateX(75deg) rotateZ(0deg);
          animation: sentinel-orbit-spin 2.6s linear infinite;
          filter: drop-shadow(0 0 10px rgba(255, 140, 66, 0.58));
        }

        @media (prefers-reduced-motion: reduce) {
          .sentinel-loader-stack,
          .sentinel-loader-orbit {
            animation: none;
          }
        }
      `}</style>

      <div
        role="status"
        aria-label="Loading"
        aria-live="polite"
        className={`fixed inset-0 z-[9999] flex items-center justify-center bg-[#0C0907] transition-opacity duration-[600ms] ease-out ${
          visible ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
      >
        <div className="sentinel-loader-perspective relative flex items-center justify-center">
          {/* Dashed pink orbit ring tilted 75deg on X axis */}
          <span aria-hidden="true" className="sentinel-loader-orbit" />

          {/* 9 stacked geometric wolf-head emblems spaced 3px along Z axis */}
          <div className="sentinel-loader-stack">
            {Array.from({ length: LAYER_COUNT }, (_, i) => {
              const zOffset = (i - MIDDLE_INDEX) * LAYER_SPACING_PX;
              const isMiddle = i === MIDDLE_INDEX;
              return (
                <svg
                  key={i}
                  width={96}
                  height={96}
                  viewBox="0 0 32 32"
                  aria-hidden="true"
                  className="absolute inset-0 block"
                  style={{
                    transform: `translateZ(${zOffset}px)`,
                    opacity: isMiddle ? 1 : 0.35,
                  }}
                >
                  <path
                    d={WOLF_PATH}
                    fill="none"
                    stroke="#C3D45C"
                    strokeWidth="1.2"
                    strokeLinejoin="round"
                  />
                </svg>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}

/**
 * Provider managing initial page-load visibility (min 0.9s, max 6s failsafe)
 * and exposing show() / hide() via useSentinelLoader().
 */
export function SentinelLoaderProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const prevPathnameRef = useRef<string>(pathname);
  const [visible, setVisible] = useState(true);
  const shownAtRef = useRef<number>(Date.now());
  const hideTimerRef = useRef<number | null>(null);
  const failsafeTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (failsafeTimerRef.current !== null) {
      window.clearTimeout(failsafeTimerRef.current);
      failsafeTimerRef.current = null;
    }
  }, []);

  const hide = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    const elapsed = Date.now() - shownAtRef.current;
    const remaining = Math.max(0, MIN_VISIBLE_MS - elapsed);

    hideTimerRef.current = window.setTimeout(() => {
      setVisible(false);
      hideTimerRef.current = null;
      if (failsafeTimerRef.current !== null) {
        window.clearTimeout(failsafeTimerRef.current);
        failsafeTimerRef.current = null;
      }
    }, remaining);
  }, []);

  const show = useCallback(() => {
    clearTimers();
    shownAtRef.current = Date.now();
    setVisible(true);

    failsafeTimerRef.current = window.setTimeout(() => {
      setVisible(false);
      failsafeTimerRef.current = null;
    }, MAX_WAIT_MS);
  }, [clearTimers]);

  useEffect(() => {
    shownAtRef.current = Date.now();

    // Auto-fade failsafe after 6 seconds if window load never fires or something fails
    failsafeTimerRef.current = window.setTimeout(() => {
      setVisible(false);
      failsafeTimerRef.current = null;
    }, MAX_WAIT_MS);

    if (document.readyState === "complete") {
      hide();
    } else {
      const onLoad = () => hide();
      window.addEventListener("load", onLoad, { once: true });
      return () => {
        window.removeEventListener("load", onLoad);
        clearTimers();
      };
    }

    return clearTimers;
  }, [clearTimers, hide]);

  // Smoothly fade out loader after a route transition completes (e.g. / -> /login or /login -> /dashboard)
  useEffect(() => {
    if (prevPathnameRef.current !== pathname) {
      prevPathnameRef.current = pathname;
      if (visible) {
        hide();
      }
    }
  }, [pathname, visible, hide]);

  const value = useMemo<SentinelLoaderContextValue>(
    () => ({ isVisible: visible, show, hide }),
    [visible, show, hide],
  );

  return (
    <SentinelLoaderContext.Provider value={value}>
      {children}
      <SentinelLoader visible={visible} />
    </SentinelLoaderContext.Provider>
  );
}
