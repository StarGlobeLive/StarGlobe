import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "StarGlobe",
    short_name: "StarGlobe",
    description: "Live SpaceX launch map. Unofficial fan project, not affiliated with SpaceX.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#03060c",
    theme_color: "#03060c",
    lang: "en",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
