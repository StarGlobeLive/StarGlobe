import "server-only";
import { cacheLife } from "next/cache";
import { loadCatalog, loadLaunchDetail, loadMissionMedia, loadStarshipRegistry } from "@starglobe/data/server";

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
