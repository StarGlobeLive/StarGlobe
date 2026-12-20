import "server-only";
import { countriesAlong } from "./overflight";
import {
  dedupeLaunches,
  detailFromSummary,
  normalizeArticle,
  normalizeDetail,
  normalizeLaunch,
} from "./normalize";
import { approximateTrajectory } from "./trajectory";
import { isMarsStory, isStarshipStory, MARS_NEWS_URL, mergeSpaceNews, SPACE_NEWS_URL, STARSHIP_NEWS_URL } from "./take";
import { reconcileStarshipStatus } from "./flight-log";
import { isRateLimit, mergeById, RateLimitError } from "./upstream";
import type { Catalog, LaunchDetail, LaunchSummary } from "./types";
import snapshotJson from "../snapshot/catalog.json";

export { loadMissionMedia } from "./media-server";
export { loadStarshipRegistry } from "./starship-server";

const LL2 = "https://ll.thespacedevs.com/2.2.0";
const LL23 = "https://ll.thespacedevs.com/2.3.0";
const NEWS = "https://api.spaceflightnewsapi.net/v4/articles/";
const UA = "StarGlobe/0.1 (unofficial fan project; 15-minute cache)";

function reconcileSnapshotLaunch(launch: LaunchSummary): LaunchSummary {
  if (launch.vehicle?.family !== "starship") return launch;
  const m = /\b(?:flight|integrated flight test)\s*(\d+)\b/i.exec(launch.name);
  const flightNum = m ? Number(m[1]) : /integrated flight test$/i.test(launch.name.trim()) ? 1 : 0;
  if (flightNum <= 0) return launch;
  const fixed = reconcileStarshipStatus(flightNum, launch.status);
  return fixed === launch.status ? launch : { ...launch, status: fixed };
}

const rawSnapshot = snapshotJson as Catalog;
const snapshot: Catalog = {
  ...rawSnapshot,
  launches: rawSnapshot.launches.map(reconcileSnapshotLaunch),
};

/**
 * One in-flight catalog build per instance. The 15-minute shared cache is
 * Next.js `use cache` around this function, not the local disk.
 */
let inflight: Promise<Catalog> | null = null;

async function getJson(url: string): Promise<{ results?: unknown[]; next?: string | null } & Record<string, unknown>> {
  const response = await fetch(url, {
    headers: { accept: "application/json", "user-agent": UA },
    signal: AbortSignal.timeout(12_000),
  });
  if (response.status === 429) throw new RateLimitError(url);
  if (!response.ok) throw new Error(`Upstream ${response.status} for ${url}`);
  return (await response.json()) as { results?: unknown[]; next?: string | null } & Record<string, unknown>;
}

async function paged(url: string, maxPages: number): Promise<unknown[]> {
  const rows: unknown[] = [];
  let next: string | null = url;
  for (let page = 0; page < maxPages && next; page += 1) {
    const data = await getJson(next);
    rows.push(...(data.results ?? []));
    next = data.next ?? null;
  }
  return rows;
}

async function tryRows(url: string, pages: number): Promise<unknown[] | null> {
  try {
    return await paged(url, pages);
  } catch (error) {
    if (isRateLimit(error)) {
      console.warn(`[starglobe] Launch Library rate limit (429). Keeping the committed snapshot. ${url}`);
      return null;
    }
    console.error("[starglobe] upstream fetch failed", error);
    return null;
  }
}

function articlesOf(rows: unknown[]) {
  return rows.map(normalizeArticle).filter((article): article is NonNullable<typeof article> => Boolean(article));
}

async function buildCatalog(): Promise<Catalog> {
  const [upcoming, recent, spacexNews, starshipNews] = await Promise.all([
    tryRows(`${LL2}/launch/upcoming/?lsp__id=121&limit=100&mode=normal`, 2),
    tryRows(`${LL2}/launch/previous/?lsp__id=121&limit=100&mode=normal`, 1),
    tryRows(`${NEWS}?search=SpaceX&limit=40&ordering=-published_at`, 1),
    tryRows(`${NEWS}?search=Starship&limit=40&ordering=-published_at`, 1),
  ]);

  const freshLaunches = dedupeLaunches(
    [...(upcoming ?? []), ...(recent ?? [])]
      .map(normalizeLaunch)
      .filter((launch): launch is LaunchSummary => Boolean(launch))
      .filter((launch) => launch.provider === "SpaceX"),
  );
  const liveNews = spacexNews ? articlesOf(spacexNews).slice(0, 40) : null;
  const liveStarshipNews = starshipNews ? articlesOf(starshipNews).slice(0, 40) : null;
  const refreshed = freshLaunches.length > 0 || liveNews != null || liveStarshipNews != null;

  if (!refreshed) {
    return { ...snapshot, source: "snapshot" };
  }

  const launches = dedupeLaunches(mergeById(snapshot.launches, freshLaunches)).sort(
    (a, b) => Date.parse(b.net) - Date.parse(a.net),
  );
  return {
    fetchedAt: new Date().toISOString(),
    source: "live",
    launches,
    launchers: snapshot.launchers,
    news: liveNews ?? snapshot.news,
    starshipNews: liveStarshipNews ?? snapshot.starshipNews,
  };
}

let worldInflight: Promise<WorldLaunches> | null = null;

export interface WorldLaunches {
  fetchedAt: string;
  source: "live" | "snapshot";
  launches: LaunchSummary[];
}

async function buildWorld(): Promise<WorldLaunches> {
  const [upcoming, recent, catalog] = await Promise.all([
    tryRows(`${LL2}/launch/upcoming/?limit=100&mode=normal`, 1),
    tryRows(`${LL2}/launch/previous/?limit=50&mode=normal`, 1),
    loadCatalog(),
  ]);
  const all = [...(upcoming ?? []), ...(recent ?? [])]
    .map(normalizeLaunch)
    .filter((launch): launch is LaunchSummary => Boolean(launch));
  // SpaceX rows come from the richer catalog; every other provider from the world feed.
  const others = all.filter((launch) => launch.provider !== "SpaceX");
  const now = Date.now();
  const spacex = catalog.launches.filter((launch) => Date.parse(launch.net) > now - 60 * 86400000);
  const launches = dedupeLaunches([...spacex, ...others]).sort((a, b) => Date.parse(a.net) - Date.parse(b.net));
  return { fetchedAt: new Date().toISOString(), source: upcoming || recent ? "live" : "snapshot", launches };
}

/** Upcoming and recent launches from every provider (Launch Library 2 launch_service_provider). */
export function loadWorldLaunches(): Promise<WorldLaunches> {
  if (!worldInflight) {
    worldInflight = buildWorld().finally(() => {
      worldInflight = null;
    });
  }
  return worldInflight;
}

export function loadCatalog(): Promise<Catalog> {
  if (!inflight) {
    inflight = buildCatalog().finally(() => {
      inflight = null;
    });
  }
  return inflight;
}

export async function loadLaunchDetail(slugOrId: string): Promise<LaunchDetail | null> {
  const catalog = await loadCatalog();
  const summary = catalog.launches.find((launch) => launch.slug === slugOrId || launch.id === slugOrId);
  if (!summary) return null;
  let detail: LaunchDetail;
  try {
    const raw = await getJson(`${LL23}/launches/${summary.id}/`);
    detail = normalizeDetail(raw, summary);
  } catch (error) {
    if (isRateLimit(error)) {
      console.warn("[starglobe] Launch detail rate limited. Using the catalog summary.");
    } else {
      console.error("[starglobe] launch detail failed", summary.id, error);
    }
    detail = detailFromSummary(summary);
  }
  if (!Number.isFinite(detail.pad.latitude) || !Number.isFinite(detail.pad.longitude)) {
    detail.track = [];
    detail.trajectoryNote = "Pad coordinates are not published for this flight, so no ground track is drawn.";
    return detail;
  }
  const trajectory = approximateTrajectory(detail);
  detail.track = trajectory.points;
  detail.trajectoryNote = trajectory.note;
  detail.azimuthDeg = trajectory.azimuthDeg;
  detail.inclinationDeg = trajectory.inclinationDeg;
  detail.trajectoryKind = trajectory.kind;
  detail.overflown = countriesAlong(trajectory.points);
  return detail;
}

export interface SpaceNews {
  fetchedAt: string;
  articles: ReturnType<typeof mergeSpaceNews>;
  starship: ReturnType<typeof mergeSpaceNews>;
  mars: ReturnType<typeof mergeSpaceNews>;
}

/** SpaceX / Starship / Mars headlines from the Spaceflight News API v4 (no key). */
export async function loadSpaceNews(): Promise<SpaceNews> {
  const [spacex, starship, mars] = await Promise.all([tryRows(SPACE_NEWS_URL, 1), tryRows(STARSHIP_NEWS_URL, 1), tryRows(MARS_NEWS_URL, 1)]);
  const all = mergeSpaceNews([articlesOf(starship ?? []), articlesOf(spacex ?? []), articlesOf(mars ?? [])], 60);
  return {
    fetchedAt: new Date().toISOString(),
    articles: all,
    starship: all.filter(isStarshipStory).slice(0, 20),
    mars: all.filter(isMarsStory).slice(0, 12),
  };
}
