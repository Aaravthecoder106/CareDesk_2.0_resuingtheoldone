import type { Metadata } from "next";
import { Suspense } from "react";
import { Providers } from "@/components/providers";
import { NavigationProgress } from "@/components/navigation-progress";
import { WhatsAppComingSoon } from "@/components/whatsapp-coming-soon";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.caredesk.site"),
  title: {
    default: "CareDesk — Know they’re okay, even from miles away.",
    template: "%s · CareDesk",
  },
  description:
    "Connected family health monitoring. Pair caregivers and patients in 10 seconds with a Care Code, track vitals and lab trends early, and share calm peace of mind.",
  openGraph: {
    type: "website",
    url: "https://www.caredesk.site",
    siteName: "CareDesk",
    title: "CareDesk — Know they’re okay, even from miles away.",
    description:
      "Connected family health monitoring. Pair caregivers and patients in 10 seconds with a Care Code and track vitals, lab reports, and alerts in one calm dashboard.",
  },
  twitter: {
    card: "summary_large_image",
    title: "CareDesk — Know they’re okay, even from miles away.",
    description:
      "Connected family health monitoring for caregivers and patients.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Public+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased">
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        <Providers>
          {children}
        </Providers>
        <WhatsAppComingSoon />
        <Analytics />
      </body>
    </html>
  );
}
