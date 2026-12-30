import type { Metadata } from "next";
import { VisitTracker } from "@/components/analytics/VisitTracker";
import { SentinelLoaderProvider } from "@/components/brand/SentinelLoader";
import { AppHeader } from "@/components/layout/AppHeader";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sentinel: Stay alert. Stay protected.",
  description:
    "SENTINEL is a proactive digital fraud and social engineering prevention platform detecting financial scams, honey-traps, sextortion, and psychological manipulation.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;700&family=Instrument+Serif:ital@1&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <VisitTracker />
        <SentinelLoaderProvider>
          <AppHeader />
          {children}
        </SentinelLoaderProvider>
      </body>
    </html>
  );
}
