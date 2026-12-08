import "server-only";
import { cacheLife } from "next/cache";
import { loadCatalog, loadLaunchDetail, loadMissionMedia, loadSpaceNews, loadStarshipRegistry, loadWorldLaunches } from "@starglobe/data/server";

export async function getCatalog() {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 60 * 60 * 6 });
  return loadCatalog();
}

export async function getLaunchDetail(slug: string) {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 60 * 60 * 6 });
  return loadLaunchDetail(slug);
}

export async function getMissionMedia(slug: string) {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 60 * 60 * 6 });
  const launch = await loadLaunchDetail(slug);
  if (!launch) return null;
  return loadMissionMedia(launch);
}

export async function getStarshipRegistry() {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 60 * 60 * 6 });
  return loadStarshipRegistry();
}

export async function getWorldLaunches() {
  "use cache";
  // Hourly: Launch Library 2's free tier allows ~15 requests per hour in total.
  cacheLife({ stale: 600, revalidate: 3600, expire: 60 * 60 * 12 });
  return loadWorldLaunches();
}

export async function getSpaceNews() {
  "use cache";
  // Spaceflight News API: refresh about every 30 minutes.
  cacheLife({ stale: 300, revalidate: 1800, expire: 60 * 60 * 6 });
  return loadSpaceNews();
}
