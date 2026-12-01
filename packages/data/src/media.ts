import type { LaunchDetail } from "./types";

export type MediaOrigin = "nasa" | "dvids" | "esa" | "flickr";

export interface MissionMediaItem {
  id: string;
  origin: MediaOrigin;
  kind: "image" | "video";
  title: string;
  thumbnailUrl: string | null;
  pageUrl: string;
  credit: string;
  license: string;
}

export interface PressLink {
  url: string;
  title: string;
  label: "Mission press kit" | "SpaceX mission page";
}

export interface MissionMedia {
  fetchedAt: string;
  items: MissionMediaItem[];
  pressLinks: PressLink[];
  flickr: MissionMediaItem[];
  flickrEnabled: boolean;
  dvids: { status: "ok" | "skipped" | "error" | "not-applicable"; detail: string | null };
  esa: { status: "ok" | "not-applicable" | "empty" | "error"; detail: string | null };
}

const FLICKR_HOST = /(^|\.)flickr\.com$|(^|\.)staticflickr\.com$|(^|\.)flic\.kr$/i;

export function spacexFlickrEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const flag = env.SPACEX_FLICKR_ENABLED ?? env.NEXT_PUBLIC_SPACEX_FLICKR_ENABLED ?? "true";
  return !["0", "false", "off", "no"].includes(flag.trim().toLowerCase());
}

export function isFlickrUrl(value: string | null | undefined): boolean {
  if (!value) return false;
  try {
    return FLICKR_HOST.test(new URL(value).hostname);
  } catch {
    return FLICKR_HOST.test(value);
  }
}

export function missionTokens(name: string, missionName: string | null): string[] {
  const short = name.includes("|") ? name.split("|").slice(1).join(" ") : name;
  const source = `${short} ${missionName ?? ""}`;
  const tokens = new Set<string>();
  const matches = source.match(/\b(?:nrol|ussf|crs|ng|crew|hera|juice|euclid|earthcare|sentinel|starlink|starship|transporter|oneweb|sda|biomass|euclid)[-\s]?\d*\b/gi) ?? [];
  for (const match of matches) {
    tokens.add(match.toLowerCase().replace(/[\s_]+/g, ""));
    tokens.add(match.toLowerCase().replace(/[_]+/g, " ").replace(/\s+/g, " ").trim());
  }
  const flight = source.match(/flight\s+(\d+)/i);
  if (flight) tokens.add(`flight ${flight[1]}`);
  return [...tokens].filter((token) => token.length > 2);
}

export function needsDvids(name: string, customers: string[]): boolean {
  const blob = `${name} ${customers.join(" ")}`.toLowerCase();
  return /nrol|ussf|space force|national reconnaissance|\bnro\b|sda tranche/.test(blob);
}

export function needsEsa(name: string, customers: string[]): boolean {
  const blob = `${name} ${customers.join(" ")}`.toLowerCase();
  return /\besa\b|euclid|juice|hera|earthcare|sentinel|galileo|biomass|euclid|smile|arrakihs|vigil|plato|ariel|earth explorer/.test(blob);
}

export function scoreMediaText(text: string, tokens: string[]): number {
  const hay = text.toLowerCase();
  let score = 0;
  for (const token of tokens) {
    const compactHay = hay.replace(/[^a-z0-9]+/g, "");
    const compactToken = token.replace(/[^a-z0-9]+/g, "");
    if (!compactToken) continue;
    if (hay.includes(token) || compactHay.includes(compactToken)) {
      score += compactToken.length >= 6 ? 4 : 2;
    }
  }
  return score;
}

export function nasaLicense(photographer: string | null, credit: string | null): { include: boolean; credit: string; license: string } | null {
  const who = `${photographer ?? ""} ${credit ?? ""}`.trim();
  const nasaStaff = /nasa\/(?!spacex)[a-z]/i.test(photographer ?? "");
  if (/spacex/i.test(who) && !nasaStaff) return null;
  if (/\besa\b|european space agency/i.test(who) && !nasaStaff) {
    return { include: true, credit: "ESA, via NASA Image and Video Library", license: "CC BY-SA IGO" };
  }
  const nasaCenter = /^(ksc|jsc|hq|gsfc|msfc|jpl|larc|grc|arc|ssc|wff|nssc)$/i.test((credit ?? "").trim());
  if (nasaStaff || /^nasa$/i.test(photographer ?? "") || who.length === 0 || (nasaCenter && !/spacex/i.test(photographer ?? ""))) {
    return { include: true, credit: photographer?.trim() || "NASA", license: "NASA / public domain" };
  }
  return null;
}

export function pressLinksFrom(infoUrls: { url: string; title: string | null }[]): PressLink[] {
  const links: PressLink[] = [];
  for (const info of infoUrls) {
    let host = "";
    try {
      host = new URL(info.url).hostname;
    } catch {
      continue;
    }
    if (!host.endsWith("spacex.com")) continue;
    const blob = `${info.url} ${info.title ?? ""}`;
    const label = /press|kit|media-kit|mediakit/i.test(blob) ? "Mission press kit" : "SpaceX mission page";
    links.push({ url: info.url, title: info.title?.trim() || label, label: label === "Mission press kit" || links.length === 0 ? "Mission press kit" : label });
  }
  if (links.length && links.every((link) => link.label !== "Mission press kit")) {
    links[0] = { ...links[0], label: "Mission press kit" };
  }
  return links;
}

export function flickrItemsFrom(urls: { url: string; title: string }[], enabled: boolean): MissionMediaItem[] {
  if (!enabled) return [];
  const seen = new Set<string>();
  const items: MissionMediaItem[] = [];
  for (const entry of urls) {
    if (!isFlickrUrl(entry.url) || seen.has(entry.url)) continue;
    seen.add(entry.url);
    const direct = /staticflickr\.com|live\.staticflickr\.com|\.(jpg|jpeg|png|webp)(\?|$)/i.test(entry.url);
    items.push({
      id: `flickr:${entry.url}`,
      origin: "flickr",
      kind: "image",
      title: entry.title || "SpaceX photo",
      thumbnailUrl: direct ? entry.url : null,
      pageUrl: entry.url,
      credit: "SpaceX",
      license: "CC BY-NC (non-commercial)",
    });
  }
  return items;
}

export function collectCandidateUrls(launch: LaunchDetail): { url: string; title: string }[] {
  const urls: { url: string; title: string }[] = [];
  if (launch.image) urls.push({ url: launch.image, title: launch.name });
  if (launch.infographic) urls.push({ url: launch.infographic, title: `${launch.name} infographic` });
  for (const patch of launch.patches) urls.push({ url: patch.imageUrl, title: patch.name });
  for (const info of launch.infoUrls) urls.push({ url: info.url, title: info.title });
  for (const video of launch.vidUrls) urls.push({ url: video.url, title: video.title });
  return urls;
}

export function dvidsCredit(branch: string | null, unit: string | null): string {
  if (branch && /space force/i.test(branch)) return "U.S. Space Force / DVIDS";
  if (unit && unit.trim()) return `${unit.trim()} / DVIDS`;
  if (branch && branch.trim()) return `${branch.trim()} / DVIDS`;
  return "DVIDS";
}

export function dvidsBlocked(description: string | null): boolean {
  if (!description) return false;
  return /cannot be used|copyrighted library material|all rights reserved|getty images|reuters/i.test(description);
}

export function stripHtml(value: string): string {
  return value
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function emptyMedia(partial: Partial<MissionMedia> = {}): MissionMedia {
  return {
    fetchedAt: new Date().toISOString(),
    items: [],
    pressLinks: [],
    flickr: [],
    flickrEnabled: true,
    dvids: { status: "not-applicable", detail: null },
    esa: { status: "not-applicable", detail: null },
    ...partial,
  };
}
