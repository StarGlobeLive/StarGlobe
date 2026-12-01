import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Outfit } from "next/font/google";
import { PwaRegister } from "@/components/pwa-register";
import "./globals.css";

const outfit = Outfit({ subsets: ["latin"], variable: "--font-outfit" });
const plex = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-plex" });

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://127.0.0.1:4317";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "StarGlobe",
    template: "%s · StarGlobe",
  },
  description:
    "Live SpaceX launch tracker with a holographic orbital map, Starship timeline, and booster fleet. Unofficial fan project, not affiliated with SpaceX.",
  applicationName: "StarGlobe",
  openGraph: {
    siteName: "StarGlobe",
    type: "website",
    title: "StarGlobe",
    description: "The live orbital map for every SpaceX launch.",
  },
  twitter: {
    card: "summary_large_image",
    title: "StarGlobe",
    description: "The live orbital map for every SpaceX launch.",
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
