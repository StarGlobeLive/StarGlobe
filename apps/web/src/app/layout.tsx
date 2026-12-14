import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Outfit } from "next/font/google";
import { PwaRegister } from "@/components/pwa-register";
import "./globals.css";

const outfit = Outfit({ subsets: ["latin"], variable: "--font-outfit" });
const plex = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-plex" });

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || (process.env.NODE_ENV === "production" ? "https://star-globe.vercel.app" : "http://127.0.0.1:4317");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "StarGlobe · Live SpaceX & Starship launch tracker on a 3D globe",
    template: "%s · StarGlobe",
  },
  description:
    "Live SpaceX launch tracker with a holographic orbital map, Starship timeline, and booster fleet. Unofficial fan project, not affiliated with SpaceX.",
  applicationName: "StarGlobe",
  keywords: ["Starship", "SpaceX", "launch tracker", "next Starship launch", "Starship flight", "Falcon 9", "Starbase", "launch countdown", "3D globe"],
  openGraph: {
    siteName: "StarGlobe",
    type: "website",
    title: "StarGlobe · Live SpaceX & Starship launch tracker",
    description: "Every Starship flight and upcoming SpaceX launch on a photoreal 3D globe: live countdowns, flight log, hardware tracker and launch replays.",
  },
  twitter: {
    card: "summary_large_image",
    site: "@StarGlobeLive",
    title: "StarGlobe · Live SpaceX & Starship launch tracker",
    description: "Every Starship flight and upcoming SpaceX launch on a photoreal 3D globe: live countdowns, flight log, hardware tracker and launch replays.",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "StarGlobe",
  },
  icons: {
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#03060c",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${outfit.variable} ${plex.variable} h-full`}>
      <body className="min-h-full bg-ink text-white antialiased">
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
