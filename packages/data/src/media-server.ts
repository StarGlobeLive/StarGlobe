import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import "server-only";
import {
  collectCandidateUrls,
  dvidsBlocked,
  dvidsCredit,
  emptyMedia,
  flickrItemsFrom,
  missionTokens,
  nasaLicense,
  needsDvids,
  needsEsa,
  pressLinksFrom,
  scoreMediaText,
  spacexFlickrEnabled,
  stripHtml,
  type MissionMedia,
  type MissionMediaItem,
} from "./media";
import type { LaunchDetail } from "./types";

const UA = "StarGlobe/0.1 (unofficial fan project; 15-minute media cache)";
const TTL_MS = 15 * 60 * 1000;
const cacheDir = path.join(process.env.STARGLOBE_CACHE_DIR || path.join(os.tmpdir(), "starglobe"), "media");

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { accept: "application/json", "user-agent": UA },
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  } as RequestInit);
  if (!response.ok) throw new Error(`Upstream ${response.status} for ${url}`);
  return response.json();
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function cachePath(id: string): string {
  return path.join(cacheDir, `${id.replace(/[^a-z0-9-]/gi, "_")}.json`);
}

function readCache(id: string): MissionMedia | null {
  try {
    const file = cachePath(id);
    const stat = fs.statSync(file);
    if (Date.now() - stat.mtimeMs > TTL_MS) return null;
    return JSON.parse(fs.readFileSync(file, "utf8")) as MissionMedia;
  } catch {
    return null;
  }
}

function writeCache(id: string, media: MissionMedia) {
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(cachePath(id), JSON.stringify(media));
}

function nasaItems(payload: unknown, tokens: string[]): MissionMediaItem[] {
  const collection = asRecord(asRecord(payload)?.collection);
  const items = Array.isArray(collection?.items) ? collection.items : [];
  const mapped: MissionMediaItem[] = [];
  for (const raw of items) {
    const row = asRecord(raw);
    const data = asRecord(Array.isArray(row?.data) ? row.data[0] : null);
    if (!data) continue;
    const title = String(data.title ?? "").trim();
    const description = String(data.description ?? "");
    const keywords = Array.isArray(data.keywords) ? data.keywords.join(" ") : "";
    if (scoreMediaText(`${title} ${description} ${keywords}`, tokens) < 2) continue;
    const license = nasaLicense(
      typeof data.photographer === "string" ? data.photographer : null,
      typeof data.center === "string" ? data.center : null,
    );
    if (!license?.include) continue;
    const links = Array.isArray(row?.links) ? row.links : [];
    const thumbs = links
      .map((link) => asRecord(link))
      .filter((link): link is Record<string, unknown> => Boolean(link && typeof link.href === "string"));
    const preview = thumbs.find((link) => String(link.href).includes("~medium")) ?? thumbs.find((link) => link.rel === "preview") ?? thumbs[0];
    const nasaId = String(data.nasa_id ?? title);
    const kind = data.media_type === "video" ? "video" : "image";
    mapped.push({
      id: `nasa:${nasaId}`,
      origin: license.license.includes("ESA") ? "esa" : "nasa",
      kind,
      title: title || nasaId,
      thumbnailUrl: preview ? String(preview.href) : null,
      pageUrl: `https://images.nasa.gov/details-${encodeURIComponent(nasaId)}`,
      credit: license.credit,
      license: license.license,
    });
  }
  const unique = new Map<string, MissionMediaItem>();
  for (const item of mapped) unique.set(item.id, item);
  return [...unique.values()].slice(0, 8);
}

function dvidsItems(payload: unknown, tokens: string[]): MissionMediaItem[] {
  const row = asRecord(payload);
  const results = Array.isArray(row?.results) ? row.results : [];
  const items: MissionMediaItem[] = [];
  for (const raw of results) {
    const asset = asRecord(raw);
    if (!asset) continue;
    const title = String(asset.title ?? "").trim();
    const description = String(asset.short_description ?? asset.description ?? "");
    if (dvidsBlocked(description)) continue;
    if (scoreMediaText(`${title} ${description} ${asset.unit_name ?? ""} ${asset.branch ?? ""}`, tokens) < 2) continue;
    const pageUrl = typeof asset.url === "string" ? asset.url : "";
    if (!pageUrl) continue;
    const kind = asset.type === "video" ? "video" : "image";
    items.push({
      id: `dvids:${String(asset.id ?? pageUrl)}`,
      origin: "dvids",
      kind,
      title,
      thumbnailUrl: typeof asset.thumbnail === "string" ? asset.thumbnail : null,
      pageUrl,
      credit: dvidsCredit(typeof asset.branch === "string" ? asset.branch : null, typeof asset.unit_name === "string" ? asset.unit_name : null),
      license: "U.S. Government media via DVIDS",
    });
    if (items.length >= 6) break;
  }
  return items;
}

function esaItems(payload: unknown, tokens: string[]): MissionMediaItem[] {
  const hits = asRecord(asRecord(payload)?.hits);
  const images = asRecord(hits?.images);
  const videos = asRecord(hits?.videos);
  const rows = [...(Array.isArray(images?.results) ? images.results : []), ...(Array.isArray(videos?.results) ? videos.results : [])];
  const items: MissionMediaItem[] = [];
  for (const raw of rows) {
    const row = asRecord(raw);
    if (!row) continue;
    const title = String(row.title ?? "").trim();
    const description = stripHtml(String(row.description ?? ""));
    if (scoreMediaText(`${title} ${description}`, tokens) < 2) continue;
    const thumb = asRecord(asRecord(row.thumbnail)?.single);
    const cta = Array.isArray(row.cta) ? asRecord(row.cta[0]) : null;
    const relative = typeof cta?.url === "string" ? cta.url : "";
    const pageUrl = relative.startsWith("http") ? relative : relative ? `https://www.esa.int${relative}` : "https://www.esa.int/ESA_Multimedia/Images";
    const thumbnailUrl = typeof thumb?.url === "string" ? thumb.url : null;
    if (thumbnailUrl?.includes("missing-")) continue;
    items.push({
      id: `esa:${String(row.mediaId ?? title)}`,
      origin: "esa",
      kind: row.contentType === "video" ? "video" : "image",
      title,
      thumbnailUrl,
      pageUrl,
      credit: "ESA",
      license: "CC BY-SA IGO",
    });
    if (items.length >= 6) break;
  }
  return items;
}

async function searchNasa(query: string, year: number | null): Promise<unknown> {
  const params = new URLSearchParams({ q: query, media_type: "image,video", page_size: "20" });
  if (year) {
    params.set("year_start", String(year - 1));
    params.set("year_end", String(year + 1));
  }
  return getJson(`https://images-api.nasa.gov/search?${params.toString()}`);
}

export async function loadMissionMedia(launch: LaunchDetail): Promise<MissionMedia> {
  const cached = readCache(launch.id);
  if (cached && cached.flickrEnabled === spacexFlickrEnabled()) return cached;

  const tokens = missionTokens(launch.name, launch.missionName);
  const year = Number(launch.net.slice(0, 4));
  const flickrEnabled = spacexFlickrEnabled();
  const pressLinks = pressLinksFrom(launch.infoUrls);
  const flickr = flickrItemsFrom(collectCandidateUrls(launch), flickrEnabled);
  const items: MissionMediaItem[] = [];
  let dvids: MissionMedia["dvids"] = { status: "not-applicable", detail: null };
  let esa: MissionMedia["esa"] = { status: "not-applicable", detail: null };

  try {
    let nasa = await searchNasa(`${launch.missionName} SpaceX`, Number.isFinite(year) ? year : null);
    let nasaMapped = nasaItems(nasa, tokens);
    if (!nasaMapped.length) {
      nasa = await searchNasa(launch.missionName, null);
      nasaMapped = nasaItems(nasa, tokens);
    }
    items.push(...nasaMapped);
  } catch (error) {
    console.error("[starglobe] NASA media search failed", error);
  }

  if (needsDvids(launch.name, launch.customers)) {
    const key = process.env.DVIDS_API_KEY?.trim();
    if (!key) {
      dvids = { status: "skipped", detail: "DVIDS_API_KEY is not set, so Space Force and NRO stills are not requested." };
    } else {
      try {
        const params = new URLSearchParams({ q: launch.missionName, max_results: "12", api_key: key });
        const payload = await getJson(`https://api.dvidshub.net/search?${params.toString()}`);
        const found = dvidsItems(payload, tokens);
        items.push(...found);
        dvids = { status: "ok", detail: found.length ? null : "DVIDS returned no matching public assets." };
      } catch (error) {
        console.error("[starglobe] DVIDS search failed", error);
        dvids = { status: "error", detail: "DVIDS could not be reached. The rest of the mission file is unaffected." };
      }
    }
  }

  if (needsEsa(launch.name, launch.customers)) {
    try {
      const payload = await getJson(`https://www.esa.int/api/search?q=${encodeURIComponent(launch.missionName)}`);
      const found = esaItems(payload, tokens);
      items.push(...found);
      esa = { status: found.length ? "ok" : "empty", detail: found.length ? null : "No ESA multimedia matched this mission name." };
    } catch (error) {
      console.error("[starglobe] ESA search failed", error);
      esa = { status: "error", detail: "ESA search could not be reached." };
    }
  }

  const media: MissionMedia = {
    ...emptyMedia(),
    fetchedAt: new Date().toISOString(),
    items,
    pressLinks,
    flickr,
    flickrEnabled,
    dvids,
    esa,
  };
  try {
    writeCache(launch.id, media);
  } catch {
    /* best-effort */
  }
  return media;
}
