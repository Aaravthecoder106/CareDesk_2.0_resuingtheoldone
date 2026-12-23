import type { Metadata } from "next";
import { Suspense } from "react";
import { Public_Sans, Instrument_Serif } from "next/font/google";
import { Providers } from "@/components/providers";
import { NavigationProgress } from "@/components/navigation-progress";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

const publicSans = Public_Sans({
  variable: "--font-public-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
});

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
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap"
          rel="stylesheet"
        />
      </head>
      <body
        className={`${publicSans.variable} ${instrumentSerif.variable} antialiased`}
      >
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        <Providers>
          {children}
        </Providers>
        <Analytics />
      </body>
    </html>
  );
}
