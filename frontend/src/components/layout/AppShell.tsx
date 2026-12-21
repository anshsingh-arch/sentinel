"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { WolfLogo } from "@/components/brand/WolfLogo";

const APP_LINKS = [
  { href: "/analyze", label: "Analyze" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/alerts", label: "Alerts" },
  { href: "/playbooks", label: "Playbooks" },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 mx-auto max-w-[1160px] px-5 pt-4 pb-2">
        <nav
          aria-label="Application"
          className="sentinel-glass flex flex-wrap items-center justify-between gap-4 rounded-full px-5 py-2.5"
        >
          <Link
            href="/"
            className="flex items-center gap-2.5 text-sm font-bold tracking-[0.18em] transition-colors hover:text-[var(--a)]"
          >
            <WolfLogo size={26} />
            SENTINEL
          </Link>

          <div className="flex flex-wrap items-center gap-1 rounded-full border border-[var(--line)] bg-black/30 p-1">
            {APP_LINKS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors md:text-sm ${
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

          <Link href="/login" className="sentinel-btn-alt px-4 py-1.5 text-xs">
            Account
          </Link>
        </nav>
      </header>

      <main className="mx-auto max-w-[1160px] px-5 py-8">{children}</main>
    </div>
  );
}
