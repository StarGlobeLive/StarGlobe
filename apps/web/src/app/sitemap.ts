import type { MetadataRoute } from "next";
import { getCatalog } from "@/lib/catalog";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "http://127.0.0.1:4317";
  const catalog = await getCatalog();
  const staticRoutes = ["", "/launches", "/starship", "/engineering", "/app", "/vehicles", "/news", "/media", "/records"].map((path) => ({
    url: `${base}${path || "/"}`,
    changeFrequency: "hourly" as const,
    priority: path === "" ? 1 : 0.7,
  }));
  const flights = catalog.launches.slice(0, 400).map((launch) => ({
    url: `${base}/launches/${launch.slug}`,
    lastModified: launch.net,
    changeFrequency: "daily" as const,
    priority: 0.5,
  }));
  return [...staticRoutes, ...flights];
}
