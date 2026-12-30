"use client";

import { Download, Menu, X } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { useSentinelLoader } from "@/components/brand/SentinelLoader";
import { WolfLogo } from "@/components/brand/WolfLogo";
import "./landing.css";

const HeroFlowCanvas = dynamic(
  () => import("@/components/visuals/HeroFlowCanvas").then((m) => m.HeroFlowCanvas),
  { ssr: false },
);

const Wolf3DCanvas = dynamic(
  () => import("@/components/visuals/Wolf3DCanvas").then((m) => m.Wolf3DCanvas),
  { ssr: false },
);

const ANDROID_APK_URL =
  process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() ||
  "https://expo.dev/artifacts/eas/x0WYDq_--iogRe8HwVye0RAuouVi5hDFjs1OrX0Td24.apk";

const NAV_TABS = [
  { label: "Home", href: "#top", sectionId: "top" },
  { label: "Capabilities", href: "#capabilities", sectionId: "capabilities" },
  { label: "How It Works", href: "#how", sectionId: "how" },
  { label: "Security", href: "#security", sectionId: "security" },
] as const;

export function LandingPage() {
  const router = useRouter();
  const { show: showLoader } = useSentinelLoader();
  const [activeTab, setActiveTab] = useState(0);
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleOpenSignIn = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    showLoader();
    window.setTimeout(() => {
      router.push("/login");
    }, 260);
  };

  const tabRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const appCardRef = useRef<HTMLDivElement | null>(null);
  const activeTabRef = useRef(0);
  const scrollLockUntil = useRef(0);
  const draggingFromRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tiltRafRef = useRef<number | null>(null);

  const positionPill = useCallback((idx: number, instant = false, animateElastic = false) => {
    const el = tabRefs.current[idx];
    const pill = pillRef.current;
    if (!el || !pill) return;

    if (instant) {
      pill.style.transition = "none";
    } else if (animateElastic) {
      pill.classList.add("go");
      if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
      pulseTimerRef.current = setTimeout(() => {
        pill.classList.remove("go");
      }, 230);
    }

    pill.style.width = `${el.offsetWidth}px`;
    pill.style.translate = `${el.offsetLeft}px`;
    pill.style.opacity = "1";

    if (instant) {
      void pill.offsetWidth;
      pill.style.transition = "";
    }
  }, []);

  // Measure pill before first paint so top never jumps or stretches
  useLayoutEffect(() => {
    positionPill(activeTabRef.current, true, false);
  }, [positionPill]);

  useEffect(() => {
    const changed = activeTab !== activeTabRef.current;
    activeTabRef.current = activeTab;
    positionPill(activeTab, false, changed);
  }, [activeTab, positionPill]);

  useEffect(() => {
    const onResize = () => positionPill(activeTabRef.current, true, false);
    window.addEventListener("resize", onResize, { passive: true });
    if (typeof document !== "undefined" && "fonts" in document) {
      void document.fonts.ready.then(() => positionPill(activeTabRef.current, true, false));
    }
    return () => {
      window.removeEventListener("resize", onResize);
      if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    };
  }, [positionPill]);

  // Global viewport pointer-tracked 3D card tilt (exact original feel, RAF-throttled for 60fps)
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let latestX = 0;
    let latestY = 0;
    const onPointerMove = (e: PointerEvent) => {
      latestX = (e.clientX / window.innerWidth - 0.5) * 9;
      latestY = (0.5 - e.clientY / window.innerHeight) * 6;
      if (tiltRafRef.current !== null) return;
      tiltRafRef.current = window.requestAnimationFrame(() => {
        tiltRafRef.current = null;
        if (!appCardRef.current) return;
        appCardRef.current.style.setProperty("--x", `${latestX.toFixed(2)}deg`);
        appCardRef.current.style.setProperty("--y", `${latestY.toFixed(2)}deg`);
      });
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      if (tiltRafRef.current !== null) window.cancelAnimationFrame(tiltRafRef.current);
    };
  }, []);

  // Passive scroll listener for iPhone-style top blur + top active tab reset
  useEffect(() => {
    let lastScrolled = false;
    const onScroll = () => {
      const y = window.scrollY;
      const next = y > 10;
      if (next !== lastScrolled) {
        lastScrolled = next;
        setIsScrolled(next);
      }
      if (
        y < 300 &&
        draggingFromRef.current === null &&
        Date.now() > scrollLockUntil.current &&
        activeTabRef.current !== 0
      ) {
        setActiveTab(0);
      }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close mobile menu on Escape or resize up to desktop
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    const onResizeDesktop = () => {
      if (window.innerWidth >= 700) setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResizeDesktop, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResizeDesktop);
    };
  }, [mobileMenuOpen]);

  // Scroll-reveal & scroll-spy observers
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08 },
    );
    document.querySelectorAll(".rv").forEach((el) => io.observe(el));

    const spy = new IntersectionObserver(
      (entries) => {
        if (draggingFromRef.current !== null || Date.now() < scrollLockUntil.current) return;
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const idx = NAV_TABS.findIndex((t) => t.sectionId === entry.target.id);
          if (idx !== -1 && idx !== activeTabRef.current) {
            setActiveTab(idx);
          }
        });
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    document.querySelectorAll("section[id]").forEach((s) => spy.observe(s));

    return () => {
      io.disconnect();
      spy.disconnect();
    };
  }, []);

  // Drag-to-slide support for the liquid-glass nav pill (exact original interaction)
  useEffect(() => {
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
      if (draggingFromRef.current !== null && activeTabRef.current !== draggingFromRef.current) {
        tabRefs.current[activeTabRef.current]?.click();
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
  }, []);

  const handleGlassMove = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--px", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--py", `${e.clientY - r.top}px`);
  };

  return (
    <div className={`sl-root ${isScrolled ? "is-scrolled" : ""}`}>
      {/* Full-Page Floating 3D Thread Layer (glides across all sections behind Liquid Glass) */}
      <HeroFlowCanvas />

      {/* Fixed Header with iPhone-Style Scrolled Background & Text Blur */}
      <header className={`sl-header-wrap ${isScrolled ? "is-scrolled" : ""}`}>
        <div className="sl-w">
          <nav className="sl-glass sl-nav" aria-label="Main" onPointerMove={handleGlassMove}>
            <a
              className="sl-logo"
              href="#top"
              onClick={() => {
                scrollLockUntil.current = Date.now() + 900;
                setActiveTab(0);
              }}
            >
              <WolfLogo size={30} />
              SENTINEL
            </a>

            <div className="sl-links">
              <span
                ref={pillRef}
                className="sl-tp"
                aria-hidden="true"
                style={{ opacity: 0, width: 0 }}
              />
              {NAV_TABS.map((tab, i) => (
                <a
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
                  onClick={() => {
                    scrollLockUntil.current = Date.now() + 900;
                    setActiveTab(i);
                  }}
                >
                  {tab.label}
                </a>
              ))}
            </div>

            <div className="sl-act">
              <Link href="/login" onClick={handleOpenSignIn}>
                Sign In
              </Link>
              <Link className="sl-btn" href="/register">
                Get Protected
              </Link>
            </div>

            {/* Mobile-only compact controls (hidden on laptop/desktop >= 700px) */}
            <div className="sl-mobile-act">
              <Link className="sl-btn sl-mobile-cta" href="/register">
                Get Protected
              </Link>
              <button
                type="button"
                className="sl-menu-btn"
                aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen((prev) => !prev)}
              >
                {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
              </button>
            </div>
          </nav>

          {/* Mobile-only frosted liquid-glass dropdown sheet */}
          {mobileMenuOpen && (
            <div
              className="sl-glass sl-mobile-menu"
              role="dialog"
              aria-label="Mobile navigation"
            >
              <div className="sl-mobile-links">
                {NAV_TABS.map((tab, i) => (
                  <a
                    key={tab.href}
                    href={tab.href}
                    className={activeTab === i ? "on" : ""}
                    onClick={() => {
                      scrollLockUntil.current = Date.now() + 900;
                      setActiveTab(i);
                      setMobileMenuOpen(false);
                    }}
                  >
                    {tab.label}
                  </a>
                ))}
              </div>
              <div className="sl-mobile-menu-foot">
                <Link href="/login" className="sl-btn alt" onClick={handleOpenSignIn}>
                  Sign In
                </Link>
                <Link
                  href="/analyse"
                  className="sl-btn"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Analyse Chat
                </Link>
              </div>
            </div>
          )}
        </div>
      </header>

      <main id="top" className="sl-main">
        {/* Hero */}
        <div className="sl-w sl-hero">
          <div className="sl-hero-content">
            <p className="sl-eye">AI-powered proactive threat intelligence</p>
            <h1 className="sl-h1">
              Detect the Threat.
              <br />
              <em>Before It Strikes.</em>
            </h1>
            <p className="sl-sub">
              Modern scams are built through conversations. SENTINEL identifies financial fraud,
              psychological manipulation and digital exploitation before they cause real-world
              harm.
            </p>
            <div className="sl-cta">
              <Link className="sl-btn" href="/analyse">
                Analyse a Conversation
              </Link>
              <Link className="sl-btn alt" href="/dashboard">
                Explore the Platform
              </Link>
              <a
                className="sl-btn alt"
                href={ANDROID_APK_URL}
                download="SENTINEL-v1.0.0.apk"
                target="_blank"
                rel="noopener noreferrer"
              >
                <Download size={16} aria-hidden="true" />
                Download Android APK
              </a>
            </div>
            <small className="sl-small">
              Understand the risk. See the evidence. Act before it&apos;s too late.
            </small>
          </div>

          <div className="sl-stage">
            <div
              className="sl-glass sl-app"
              id="app"
              ref={appCardRef}
              onPointerMove={handleGlassMove}
            >
              <div className="sl-row">
                <b>Conversation analysis</b>
                <small className="sl-small">Illustrative sample</small>
              </div>
              <div className="sl-node">
                &ldquo;I&apos;ve never trusted anyone like this.&rdquo;
                <small>Trust building</small>
              </div>
              <div className="sl-link" />
              <div className="sl-node r">
                &ldquo;Keep our plan between us.&rdquo;
                <small>Secrecy</small>
              </div>
              <div className="sl-link" />
              <div className="sl-node hot">
                &ldquo;Can you send ₹20,000 tonight?&rdquo;
                <small>Money request with urgency</small>
              </div>
              <div className="sl-risk">
                <div className="sl-row">
                  <span>Risk indicator</span>
                  <b style={{ color: "var(--a)" }}>High</b>
                </div>
                <div className="sl-bar">
                  <i />
                </div>
                <span className="sl-tag">Trust building</span>
                <span className="sl-tag">Secrecy</span>
                <span className="sl-tag">Urgency</span>
              </div>
              <div className="sl-time">
                <span>Contact</span>
                <span>Affection</span>
                <span>Secrecy</span>
                <span>Money ask</span>
              </div>
              <div className="sl-log">
                Sample activity
                <br />● message 1: trust building
                <br />● message 2: secrecy
                <br />● message 3: money request, warning shown
              </div>
            </div>
            <div className="sl-glass sl-alert" role="note" onPointerMove={handleGlassMove}>
              <b>Pause before paying.</b>
              <br />
              Verify this person through another route.
            </div>
          </div>
        </div>

        {/* Modern Scams */}
        <section className="sl-w sl-section rv">
          <h2 className="sl-h2">Modern scams don&apos;t look like scams.</h2>
          <p className="sl-sub">
            Today&apos;s digital threats are not always obvious. Attackers build trust, manipulate
            emotions and exploit seemingly ordinary conversations.
          </p>
          <div className="sl-cols">
            <div>
              <h3 className="sl-h3">Financial Manipulation</h3>
              <p>
                Identify suspicious payments, impersonation and fraudulent financial requests.
              </p>
            </div>
            <div>
              <h3 className="sl-h3">Emotional Exploitation</h3>
              <p>
                Recognise suspicious relationship patterns, romance scams and honey traps.
              </p>
            </div>
            <div>
              <h3 className="sl-h3">Digital Extortion</h3>
              <p>Identify coercion, blackmail and sextortion-related threats.</p>
            </div>
          </div>
        </section>

        {/* Capabilities */}
        <section className="sl-w sl-section rv" id="capabilities">
          <h2 className="sl-h2">Intelligence beyond traditional fraud detection.</h2>
          <div className="sl-cap">
            <div>
              <div className="sl-viz">
                <b style={{ width: "60%" }} />
                <b style={{ width: "35%" }} />
                <b style={{ width: "45%" }} />
                <b style={{ width: "50%", background: "var(--g)" }} />
              </div>
              <h3 className="sl-h3">Conversation Intelligence</h3>
              <p>Understand complete conversations rather than isolated messages.</p>
            </div>
            <div>
              <div className="sl-viz">
                <span className="sl-tag">Urgency</span>
                <span className="sl-tag">Fear</span>
                <span className="sl-tag">Authority</span>
                <span className="sl-tag">Trust</span>
              </div>
              <h3 className="sl-h3">Psychological Pattern Detection</h3>
              <p>
                Identify urgency, fear, authority, trust-building and emotional manipulation.
              </p>
            </div>
            <div>
              <div className="sl-viz">
                <svg
                  width="100%"
                  height="60"
                  viewBox="0 0 200 60"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d="M0 54C60 52 100 45 130 30S175 8 200 5"
                    fill="none"
                    stroke="var(--g)"
                    strokeWidth="2"
                  />
                </svg>
              </div>
              <h3 className="sl-h3">Proactive Risk Prediction</h3>
              <p>Identify suspicious developments before a harmful request occurs.</p>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section className="sl-w sl-section rv" id="how">
          <h2 className="sl-h2">Four steps. One layer of protection.</h2>
          <div className="sl-steps">
            <div>
              <h3 className="sl-h3">01 Import</h3>
              <small className="sl-small">Paste a conversation or upload a screenshot.</small>
            </div>
            <div>
              <h3 className="sl-h3">02 Analyse</h3>
              <small className="sl-small">AI examines messages and behavioural patterns.</small>
            </div>
            <div>
              <h3 className="sl-h3">03 Identify</h3>
              <small className="sl-small">
                Detect manipulation tactics and suspicious progression.
              </small>
            </div>
            <div>
              <h3 className="sl-h3">04 Protect</h3>
              <small className="sl-small">
                Receive evidence-backed warnings and recommended actions.
              </small>
            </div>
          </div>
        </section>

        {/* See Why It Was Flagged */}
        <section className="sl-w sl-section rv" id="platform">
          <h2 className="sl-h2">See why it was flagged.</h2>
          <p className="sl-sub">An illustrative preview, not a real or validated AI result.</p>
          <div className="sl-glass sl-show" onPointerMove={handleGlassMove}>
            <div>
              <small className="sl-small">Risk assessment</small>
              <h2 className="sl-h2" style={{ color: "var(--a)", marginTop: 4 }}>
                High
              </h2>
              <small className="sl-small">Category</small>
              <h3 className="sl-h3" style={{ marginTop: 4 }}>
                Possible romance scam
              </h3>
              <span className="sl-tag">Fast intimacy</span>
              <span className="sl-tag">Secrecy</span>
              <span className="sl-tag">Money request</span>
            </div>
            <ul aria-label="Manipulation timeline and evidence">
              <li>
                <b>Message 1:</b> &ldquo;never trusted anyone like this&rdquo; builds closeness
              </li>
              <li>
                <b>Message 2:</b> &ldquo;between us&rdquo; discourages outside advice
              </li>
              <li>
                <b>Message 3:</b> &ldquo;₹20,000 tonight&rdquo; adds money and urgency
              </li>
            </ul>
            <ul aria-label="Recommended actions">
              <li>Don&apos;t send money or private photos</li>
              <li>Talk to someone you trust</li>
              <li>Save the chat as evidence</li>
              <li>In India, call 1930 if money has been lost</li>
            </ul>
          </div>
        </section>

        {/* Security */}
        <section className="sl-w sl-section rv" id="security">
          <h2 className="sl-h2">Your conversations deserve protection.</h2>
          <p className="sl-sub">
            SENTINEL puts privacy, responsible data handling and transparency at the centre of
            digital protection. These are design goals for the prototype.
          </p>
          <div className="sl-cols">
            <div>
              <h3 className="sl-h3">Secure authentication</h3>
              <p>Accounts protected by sign-in.</p>
            </div>
            <div>
              <h3 className="sl-h3">Your storage choice</h3>
              <p>You decide whether a conversation is kept.</p>
            </div>
            <div>
              <h3 className="sl-h3">Data deletion</h3>
              <p>Remove saved conversations when you want.</p>
            </div>
            <div>
              <h3 className="sl-h3">Visible evidence</h3>
              <p>Each warning shows what triggered it.</p>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="sl-w sl-section rv" id="start">
          <div className="sl-glass sl-final" onPointerMove={handleGlassMove}>
            <h2 className="sl-h2">Don&apos;t wait for the warning signs to become losses.</h2>
            <p>Understand suspicious behaviour before it becomes a threat.</p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link className="sl-btn" href="/register">
                Get Started with SENTINEL
              </Link>
              <a
                className="sl-btn alt"
                href={ANDROID_APK_URL}
                download="SENTINEL-v1.0.0.apk"
                target="_blank"
                rel="noopener noreferrer"
              >
                <Download size={16} aria-hidden="true" />
                Download Android APK
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* Footer with Rotating 3D Wolf Head (#wolf3d) */}
      <footer className="sl-w sl-footer">
        <Wolf3DCanvas />
        <div className="sl-logo">
          <WolfLogo size={26} />
          SENTINEL
        </div>
        <p>A prototype for understanding risky conversations.</p>
        <p className="sl-footer-links">
          <Link href="/analyse">Analyse</Link>
          <Link href="/dashboard">Platform</Link>
          <a href="#capabilities">Capabilities</a>
          <a href="#security">Privacy</a>
          <a
            href={ANDROID_APK_URL}
            download="SENTINEL-v1.0.0.apk"
            target="_blank"
            rel="noopener noreferrer"
          >
            Android APK
          </a>
        </p>
        <p>
          © 2026 SENTINEL · Built by <strong style={{ color: "var(--t)" }}>Ansh Singh</strong>
        </p>
      </footer>
    </div>
  );
}
