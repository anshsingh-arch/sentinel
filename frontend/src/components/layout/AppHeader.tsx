"use client";

import { ArrowLeft, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { WolfLogo } from "@/components/brand/WolfLogo";
import "@/components/landing/landing.css";
import { getAccessToken } from "@/lib/supabase";

const APP_LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/analyse", label: "Analyse" },
  { href: "/history", label: "History" },
  { href: "/intelligence", label: "Intelligence" },
  { href: "/settings", label: "Settings" },
] as const;

function resolveActiveIndex(pathname: string): number {
  return APP_LINKS.findIndex(
    (item) =>
      pathname === item.href ||
      (item.href === "/analyse" && pathname === "/analyze") ||
      (item.href === "/history" && pathname.startsWith("/analysis/")),
  );
}

/**
 * Persistent app header mounted in RootLayout so it NEVER unmounts across route transitions.
 * This keeps the elastic sliding liquid-glass pill (.sl-tp + .go jelly bounce) silky smooth
 * when switching between Dashboard, Analyse, History, Intelligence, and Settings.
 */
export function AppHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const isHiddenRoute =
    pathname === "/" || pathname === "/login" || pathname === "/register";

  const initialIdx = resolveActiveIndex(pathname);
  const [activeTab, setActiveTab] = useState(initialIdx);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  const tabRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const activeTabRef = useRef(initialIdx);
  const draggingFromRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const positionPill = useCallback(
    (idx: number, instant = false, animateElastic = false, fadeInOnly = false) => {
      const pill = pillRef.current;
      if (!pill) return;

      if (idx < 0 || !tabRefs.current[idx]) {
        pill.style.opacity = "0";
        return;
      }

      const el = tabRefs.current[idx];
      if (!el) return;

      if (instant || fadeInOnly) {
        pill.style.transition = "opacity 0.25s ease";
        pill.style.width = `${el.offsetWidth}px`;
        pill.style.translate = `${el.offsetLeft}px`;
        if (fadeInOnly) {
          void pill.offsetWidth;
        }
        pill.style.opacity = "1";
        if (instant) {
          void pill.offsetWidth;
        }
        pill.style.transition = "";
        return;
      }

      if (animateElastic) {
        pill.classList.add("go");
        if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
        pulseTimerRef.current = setTimeout(() => {
          pill.classList.remove("go");
        }, 230);
      }

      pill.style.width = `${el.offsetWidth}px`;
      pill.style.translate = `${el.offsetLeft}px`;
      pill.style.opacity = "1";
    },
    [],
  );

  // Sync active tab smoothly whenever pathname changes (no unmount!)
  useEffect(() => {
    if (isHiddenRoute) return;
    const idx = resolveActiveIndex(pathname);
    setActiveTab(idx);
  }, [pathname, isHiddenRoute]);

  // Measure pill before first paint & play liquid-glass entrance pulse on Dashboard/app entry
  useLayoutEffect(() => {
    if (isHiddenRoute) return;
    const idx = resolveActiveIndex(pathname);
    if (idx >= 0) {
      activeTabRef.current = idx;
      positionPill(idx, true, false, false);
      // Trigger the exact landing-page liquid-glass jelly pulse (.go) once settled
      const raf = window.requestAnimationFrame(() => {
        positionPill(idx, false, true, false);
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [isHiddenRoute, pathname, positionPill]);

  useEffect(() => {
    if (isHiddenRoute) return;
    const prev = activeTabRef.current;
    const changed = activeTab !== prev;
    activeTabRef.current = activeTab;

    if (activeTab < 0) {
      positionPill(-1, false, false, false);
    } else if (prev < 0 && changed) {
      // Fade liquid bubble in cleanly with elastic pulse
      positionPill(activeTab, false, true, true);
    } else {
      // Tab-to-tab switch: full elastic liquid-glass slide + jelly bounce!
      positionPill(activeTab, false, changed, false);
    }
  }, [activeTab, isHiddenRoute, positionPill]);

  useEffect(() => {
    if (isHiddenRoute) return;
    const onResize = () => positionPill(activeTabRef.current, true, false, false);
    window.addEventListener("resize", onResize, { passive: true });
    if (typeof document !== "undefined" && "fonts" in document) {
      void document.fonts.ready.then(() =>
        positionPill(activeTabRef.current, true, false, false),
      );
    }
    return () => {
      window.removeEventListener("resize", onResize);
      if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    };
  }, [isHiddenRoute, positionPill]);

  // Drag-to-slide support for the liquid-glass nav pill (exact landing page feel)
  useEffect(() => {
    if (isHiddenRoute) return;
    const onPointerMove = (e: PointerEvent) => {
      if (draggingFromRef.current === null) return;
      const hitIdx = tabRefs.current.findIndex((a) => {
        if (!a) return false;
        const r = a.getBoundingClientRect();
        return e.clientX >= r.left && e.clientX <= r.right;
      });
      if (hitIdx !== -1 && hitIdx !== activeTabRef.current) {
        setActiveTab(hitIdx);
      }
    };
    const onPointerUp = () => {
      if (
        draggingFromRef.current !== null &&
        activeTabRef.current >= 0 &&
        activeTabRef.current !== draggingFromRef.current
      ) {
        router.push(APP_LINKS[activeTabRef.current].href);
      }
      draggingFromRef.current = null;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", onPointerUp, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, [isHiddenRoute, router]);

  useEffect(() => {
    if (isHiddenRoute) return;
    let active = true;
    void getAccessToken().then((token) => {
      if (active) setHasSession(Boolean(token));
    });
    return () => {
      active = false;
    };
  }, [pathname, isHiddenRoute]);

  // Exact same passive scroll listener as LandingPage for iPhone top blur veil
  useEffect(() => {
    if (isHiddenRoute) return;
    let lastScrolled = false;
    const onScroll = () => {
      const next = window.scrollY > 10;
      if (next !== lastScrolled) {
        lastScrolled = next;
        setIsScrolled(next);
      }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [isHiddenRoute]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    const onResize = () => {
      if (window.innerWidth >= 700) setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
    };
  }, [mobileOpen]);

  if (isHiddenRoute) {
    return null;
  }

  const handleGlassMove = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--px", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--py", `${e.clientY - r.top}px`);
  };

  return (
    <header className={`sl-header-wrap ${isScrolled ? "is-scrolled" : ""}`}>
      <div className="sl-w">
        <nav className="sl-glass sl-nav" aria-label="Application" onPointerMove={handleGlassMove}>
          <div className="sl-brand-group">
            <Link
              href="/"
              className="sl-back3d"
              aria-label="Back to landing page"
              title="Back to Home"
            >
              <ArrowLeft size={16} strokeWidth={2.2} />
            </Link>
            <Link className="sl-logo" href="/">
              <WolfLogo size={30} />
              SENTINEL
            </Link>
          </div>

          <div className="sl-links">
            <span
              ref={pillRef}
              className="sl-tp"
              aria-hidden="true"
              style={{ opacity: 0, width: 0 }}
            />
            {APP_LINKS.map((tab, i) => (
              <Link
                key={tab.href}
                href={tab.href}
                draggable={false}
                ref={(el) => {
                  tabRefs.current[i] = el;
                }}
                className={activeTab === i ? "on" : ""}
                onPointerDown={() => {
                  draggingFromRef.current = i;
                  setActiveTab(i);
                }}
                onClick={() => setActiveTab(i)}
              >
                {tab.label}
              </Link>
            ))}
          </div>

          <div className="sl-act">
            {hasSession ? (
              <Link className="sl-btn" href="/settings">
                Account
              </Link>
            ) : (
              <>
                <Link href="/login">Sign In</Link>
                <Link className="sl-btn" href="/register">
                  Get Protected
                </Link>
              </>
            )}
          </div>

          {/* Mobile-only compact controls (hidden on laptop/desktop >= 700px) */}
          <div className="sl-mobile-act">
            {hasSession ? (
              <Link className="sl-btn sl-mobile-cta" href="/analyse">
                Analyse
              </Link>
            ) : (
              <Link className="sl-btn sl-mobile-cta" href="/register">
                Get Protected
              </Link>
            )}
            <button
              type="button"
              className="sl-menu-btn"
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((prev) => !prev)}
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </nav>

        {/* Mobile-only frosted liquid-glass dropdown sheet */}
        {mobileOpen && (
          <div
            className="sl-glass sl-mobile-menu"
            role="dialog"
            aria-label="Mobile application navigation"
          >
            <div className="sl-mobile-links">
              {APP_LINKS.map((tab, i) => (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={activeTab === i ? "on" : ""}
                  style={tab.href === "/settings" ? { gridColumn: "span 2" } : undefined}
                  onClick={() => {
                    setActiveTab(i);
                    setMobileOpen(false);
                  }}
                >
                  {tab.label}
                </Link>
              ))}
            </div>
            <div className="sl-mobile-menu-foot">
              {hasSession ? (
                <Link
                  href="/"
                  className="sl-btn alt"
                  style={{ gridColumn: "span 2" }}
                  onClick={() => setMobileOpen(false)}
                >
                  Back to Landing Page
                </Link>
              ) : (
                <>
                  <Link href="/login" className="sl-btn alt" onClick={() => setMobileOpen(false)}>
                    Sign In
                  </Link>
                  <Link href="/register" className="sl-btn" onClick={() => setMobileOpen(false)}>
                    Get Protected
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
