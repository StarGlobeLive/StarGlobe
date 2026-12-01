import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import "server-only";
import { countriesAlong } from "./overflight";
import {
  dedupeLaunches,
  detailFromSummary,
  normalizeArticle,
  normalizeDetail,
  normalizeLaunch,
  normalizeLauncher,
} from "./normalize";
import { approximateTrajectory } from "./trajectory";
export { loadMissionMedia } from "./media-server";
export { loadStarshipRegistry } from "./starship-server";
import type { Catalog, LaunchDetail, LaunchSummary } from "./types";
import snapshotJson from "../snapshot/catalog.json";

const LL2 = "https://ll.thespacedevs.com/2.2.0";
const LL23 = "https://ll.thespacedevs.com/2.3.0";
const NEWS = "https://api.spaceflightnewsapi.net/v4/articles/";
const TTL_MS = 15 * 60 * 1000;
const UA = "StarGlobe/0.1 (unofficial fan project; 15-minute cache)";

const snapshot = snapshotJson as Catalog;
const cacheFile = path.join(process.env.STARGLOBE_CACHE_DIR || path.join(os.tmpdir(), "starglobe"), "catalog.json");

let memory: { at: number; catalog: Catalog } | null = null;
let pending: Promise<Catalog> | null = null;

async function getJson(url: string): Promise<{ results?: unknown[]; next?: string | null } & Record<string, unknown>> {
  const response = await fetch(url, {
    headers: { accept: "application/json", "user-agent": UA },
    signal: AbortSignal.timeout(25_000),
    cache: "no-store",
  } as RequestInit);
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

function readCache(maxAge: number): Catalog | null {
  try {
    const stat = fs.statSync(cacheFile);
    if (Date.now() - stat.mtimeMs > maxAge) return null;
    const parsed = JSON.parse(fs.readFileSync(cacheFile, "utf8")) as Catalog;
    if (!parsed.launches?.length) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(catalog: Catalog) {
  fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
  fs.writeFileSync(cacheFile, JSON.stringify(catalog));
}

async function fetchLive(): Promise<Catalog> {
  const [upcoming, previous, launchers, spacexNews, starshipNews] = await Promise.all([
    paged(`${LL2}/launch/upcoming/?lsp__id=121&limit=100&mode=normal`, 4),
    paged(`${LL2}/launch/previous/?lsp__id=121&limit=100&mode=normal`, 12),
    paged(`${LL2}/launcher/?limit=100&mode=normal`, 4),
    paged(`${NEWS}?search=SpaceX&limit=40&ordering=-published_at`, 1),
    paged(`${NEWS}?search=Starship&limit=40&ordering=-published_at`, 1),
  ]);
  const launches = dedupeLaunches(
    [...upcoming, ...previous]
      .map(normalizeLaunch)
      .filter((launch): launch is LaunchSummary => Boolean(launch))
      .filter((launch) => launch.provider === "SpaceX"),
  );
  if (launches.length < 50) throw new Error("Launch catalog looked incomplete");
  const articles = (rows: unknown[]) =>
    rows.map(normalizeArticle).filter((article): article is NonNullable<typeof article> => Boolean(article));
  return {
    fetchedAt: new Date().toISOString(),
    source: "live",
    launches,
    launchers: launchers
      .map(normalizeLauncher)
      .filter((launcher): launcher is NonNullable<typeof launcher> => Boolean(launcher))
      .sort((a, b) => b.flights - a.flights),
    news: articles(spacexNews).slice(0, 40),
    starshipNews: articles(starshipNews).slice(0, 40),
  };
}

async function readOrFetch(): Promise<Catalog> {
  const fresh = readCache(TTL_MS);
  if (fresh) {
    memory = { at: Date.now(), catalog: fresh };
    return fresh;
  }
  try {
    const live = await fetchLive();
    memory = { at: Date.now(), catalog: live };
    try {
      writeCache(live);
    } catch {
      /* cache is best-effort */
    }
    return live;
  } catch (error) {
    console.error("[starglobe] live catalog failed, using snapshot", error);
    const stale = readCache(Number.POSITIVE_INFINITY);
    const catalog = stale ?? (snapshot.launches?.length ? snapshot : snapshot);
    memory = { at: Date.now() - TTL_MS + 60_000, catalog };
    return catalog;
  }
}

export function loadCatalog(): Promise<Catalog> {
  if (memory && Date.now() - memory.at < TTL_MS) return Promise.resolve(memory.catalog);
  if (!pending) {
    pending = readOrFetch().finally(() => {
      pending = null;
    });
  }
  return pending;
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
    console.error("[starglobe] launch detail failed", summary.id, error);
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
