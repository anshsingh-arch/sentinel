"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { WolfLogo } from "@/components/brand/WolfLogo";
import { getAccessToken } from "@/lib/supabase";

const APP_LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/analyse", label: "Analyse" },
  { href: "/history", label: "History" },
  { href: "/intelligence", label: "Intelligence" },
  { href: "/settings", label: "Settings" },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [hasSession, setHasSession] = useState(false);

  useEffect(() => {
    let active = true;
    void getAccessToken().then((token) => {
      if (active) setHasSession(Boolean(token));
    });
    return () => {
      active = false;
    };
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    const onResize = () => {
      if (window.innerWidth >= 768) setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
    };
  }, [mobileOpen]);

  return (
    <div className="min-h-[100dvh]">
      <header className="sticky top-0 z-30 mx-auto max-w-[1160px] px-4 pt-[calc(10px+env(safe-area-inset-top,0px))] pb-2 sm:px-5 sm:pt-4">
        <nav
          aria-label="Application"
          className="sentinel-glass flex flex-nowrap items-center justify-between gap-2.5 rounded-full py-[7px] pr-2 pl-3.5 sm:gap-3 sm:px-5 sm:py-2.5"
        >
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 text-[13px] font-bold tracking-[0.14em] transition-colors hover:text-[var(--a)] sm:gap-2.5 sm:text-sm sm:tracking-[0.18em]"
          >
            <WolfLogo size={24} />
            SENTINEL
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden items-center gap-1 rounded-full border border-[var(--line)] bg-black/30 p-1 md:flex">
            {APP_LINKS.map((item) => {
              const active =
                pathname === item.href ||
                (item.href === "/analyse" && pathname === "/analyze") ||
                (item.href === "/history" && pathname.startsWith("/analysis/"));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors lg:text-sm ${
                    active
                      ? "bg-white/15 text-[var(--t)]"
                      : "text-[var(--m)] hover:text-[var(--t)]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>

          {/* Desktop Actions */}
          <div className="hidden shrink-0 items-center gap-2 md:flex">
            {hasSession ? (
              <Link href="/settings" className="sentinel-btn-alt px-4 py-1.5 text-xs">
                Account
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="px-3 py-1.5 text-xs font-medium whitespace-nowrap text-[var(--m)] transition-colors hover:text-[var(--t)]"
                >
                  Sign In
                </Link>
                <Link href="/register" className="sentinel-btn px-4 py-1.5 text-xs whitespace-nowrap">
                  Get Protected
                </Link>
              </>
            )}
          </div>

          {/* Mobile single-line compact controls */}
          <div className="flex shrink-0 items-center gap-2 md:hidden">
            {hasSession ? (
              <Link
                href="/analyse"
                className="sentinel-btn min-h-[36px] px-3.5 py-1.5 text-xs whitespace-nowrap"
              >
                Analyse
              </Link>
            ) : (
              <Link
                href="/register"
                className="sentinel-btn min-h-[36px] px-3.5 py-1.5 text-xs whitespace-nowrap"
              >
                Get Protected
              </Link>
            )}
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileOpen}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 text-[var(--t)] transition-transform active:scale-95"
            >
              {mobileOpen ? <X className="h-[18px] w-[18px]" /> : <Menu className="h-[18px] w-[18px]" />}
            </button>
          </div>
        </nav>

        {/* Mobile frosted liquid-glass drawer (uniform with landing page) */}
        {mobileOpen && (
          <div
            role="dialog"
            aria-label="Mobile application navigation"
            className="sentinel-glass mt-2.5 flex flex-col gap-3 rounded-[22px] border-white/20 bg-[#140d10]/95 p-3 md:hidden"
          >
            <div className="grid grid-cols-2 gap-1.5">
              {APP_LINKS.map((item) => {
                const active =
                  pathname === item.href ||
                  (item.href === "/analyse" && pathname === "/analyze") ||
                  (item.href === "/history" && pathname.startsWith("/analysis/"));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex min-h-[44px] items-center justify-center rounded-2xl border px-3 text-[13px] font-semibold transition-colors ${
                      active
                        ? "border-[var(--a)]/50 bg-white/15 text-[var(--t)]"
                        : "border-[var(--line)] bg-white/[0.04] text-[var(--m)]"
                    } ${item.href === "/settings" ? "col-span-2" : ""}`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-2 border-t border-[var(--line)] pt-2.5">
              {hasSession ? (
                <Link
                  href="/"
                  onClick={() => setMobileOpen(false)}
                  className="sentinel-btn-alt col-span-2 min-h-[42px] py-2 text-center text-xs"
                >
                  Back to Landing Page
                </Link>
              ) : (
                <>
                  <Link
                    href="/login"
                    onClick={() => setMobileOpen(false)}
                    className="sentinel-btn-alt min-h-[42px] py-2 text-center text-xs"
                  >
                    Sign In
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileOpen(false)}
                    className="sentinel-btn min-h-[42px] py-2 text-center text-xs"
                  >
                    Get Protected
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-[1160px] px-4 pt-5 pb-[calc(2.5rem+env(safe-area-inset-bottom,0px))] sm:px-5 sm:py-8">
        {children}
      </main>
    </div>
  );
}
