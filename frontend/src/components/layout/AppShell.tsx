"use client";

import type { ReactNode } from "react";

import "@/components/landing/landing.css";

/**
 * Page spacing shell paired with the persistent <AppHeader /> mounted in RootLayout.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-[100dvh] overflow-x-clip">
      <main className="sl-w relative z-10 pt-[calc(86px+env(safe-area-inset-top,0px))] pb-[calc(2.5rem+env(safe-area-inset-bottom,0px))] sm:pt-[calc(104px+env(safe-area-inset-top,0px))] sm:pb-12">
        {children}
      </main>
    </div>
  );
}
