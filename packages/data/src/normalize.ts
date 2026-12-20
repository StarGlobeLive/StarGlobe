import { classifyVehicle, isDragonMission, isPrototype } from "./classify";
import { reconcileStarshipStatus } from "./flight-log";
import { isoDurationToSeconds } from "./math";
import type {
  Article,
  BoosterFlight,
  Catalog,
  LaunchDetail,
  Launcher,
  LaunchSummary,
  PayloadInfo,
  SpacecraftInfo,
  Webcast,
} from "./types";

type Rec = Record<string, unknown>;

function rec(value: unknown): Rec | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Rec) : null;
}

function str(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  return null;
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function nestedName(value: unknown): string | null {
  return str(value) ?? str(rec(value)?.name) ?? str(rec(value)?.abbrev);
}

function imageOf(value: unknown): string | null {
  if (typeof value === "string") return value;
  const row = rec(value);
  if (!row) return null;
  return str(row.image_url) ?? str(row.url) ?? str(row.thumbnail_url) ?? imageOf(row.image);
}

function cap(value: string | null, max = 900): string | null {
  if (!value) return null;
  const clean = value.replace(/\r\n/g, "\n").trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trim()}…` : clean;
}

function agencies(value: unknown): string[] {
  const names = list(value)
    .map((item) => str(rec(item)?.name) ?? str(item))
    .filter((item): item is string => Boolean(item));
  return [...new Set(names)];
}

export function normalizeLaunch(raw: unknown): LaunchSummary | null {
  const row = rec(raw);
  if (!row) return null;
  const id = str(row.id);
  const name = str(row.name);
  const net = str(row.net);
  if (!id || !name || !net) return null;
  const status = rec(row.status);
  const rocket = rec(row.rocket);
  const config = rec(rocket?.configuration);
  const mission = rec(row.mission);
  const orbit = rec(mission?.orbit);
  const pad = rec(row.pad);
  const location = rec(pad?.location);
  const fullName = str(config?.full_name) ?? str(config?.name) ?? "Unknown vehicle";
  const padName = str(pad?.name) ?? "Unknown Pad";
  const vehicleName = str(config?.name) ?? fullName;
  const family = classifyVehicle(fullName, vehicleName);
  const missionName = str(mission?.name) ?? (name.split("|").slice(1).join("|").trim() || name);
  return {
    id,
    slug: str(row.slug) ?? id,
    name,
    missionName,
    missionDescription: cap(str(mission?.description)),
    missionType: str(mission?.type),
    orbit: str(orbit?.name),
    orbitAbbrev: str(orbit?.abbrev),
    status: (() => {
      const rawStatus = {
        id: num(status?.id),
        name: str(status?.name) ?? "Unknown",
        abbrev: str(status?.abbrev) ?? "TBD",
      };
      if (family !== "starship") return rawStatus;
      const m = /\b(?:flight|integrated flight test)\s*(\d+)\b/i.exec(name);
      const flightNum = m ? Number(m[1]) : /integrated flight test$/i.test(name.trim()) ? 1 : 0;
      return flightNum > 0 ? reconcileStarshipStatus(flightNum, rawStatus) : rawStatus;
    })(),
    net,
    netPrecision: str(rec(row.net_precision)?.abbrev) ?? "TBD",
    windowStart: str(row.window_start),
    windowEnd: str(row.window_end),
    probability: num(row.probability),
    webcastLive: Boolean(row.webcast_live),
    image: imageOf(row.image),
    infographic: imageOf(row.infographic),
    hashtag: str(row.hashtag),
    provider: str(rec(row.launch_service_provider)?.name) ?? str(row.lsp_name) ?? "SpaceX",
    customers: agencies(mission?.agencies),
    vehicle: {
      configId: num(config?.id),
      name: vehicleName,
      fullName,
      family,
      variant: str(config?.variant),
    },
    pad: {
      id: num(pad?.id) ?? 0,
      name: padName,
      locationName: str(location?.name) ?? str(pad?.location) ?? "",
      countryCode: str(pad?.country_code) ?? str(location?.country_code),
      latitude: num(pad?.latitude) ?? Number.NaN,
      longitude: num(pad?.longitude) ?? Number.NaN,
      description: cap(str(pad?.description), 700),
      mapImage: imageOf(pad?.map_image),
      wikiUrl: str(pad?.wiki_url),
      infoUrl: str(pad?.info_url),
      totalLaunchCount: num(pad?.total_launch_count),
    },
    prototype: isPrototype(fullName, padName),
    dragon: isDragonMission(name),
  };
}

function normalizeWebcast(raw: unknown): Webcast | null {
  const row = rec(raw);
  const url = str(row?.url);
  if (!row || !url) return null;
  const type = str(rec(row.type)?.name);
  return {
    url,
    title: str(row.title) ?? "Webcast",
    publisher: str(row.publisher) ?? str(row.source),
    type,
    featureImage: imageOf(row.feature_image),
    official: /official/i.test(type ?? ""),
  };
}

function normalizeBooster(raw: unknown): BoosterFlight | null {
  const row = rec(raw);
  if (!row) return null;
  const launcher = rec(row.launcher);
  const landing = rec(row.landing);
  const serial = str(launcher?.serial_number);
  if (!serial) return null;
  const turnaround = isoDurationToSeconds(str(row.turn_around_time));
  const landingType = nestedName(landing?.type);
  const landingLocation = nestedName(landing?.landing_location) ?? nestedName(landing?.location);
  return {
    serial,
    flights: num(launcher?.flights),
    flightNumber: num(row.launcher_flight_number),
    reused: typeof row.reused === "boolean" ? row.reused : null,
    status: str(launcher?.status),
    image: imageOf(launcher?.image_url) ?? imageOf(launcher?.image),
    successfulLandings: num(launcher?.successful_landings),
    attemptedLandings: num(launcher?.attempted_landings),
    turnaroundDays: turnaround == null ? num(row.turn_around_time_days) : turnaround / 86400,
    landing: landing
      ? {
          attempt: Boolean(landing.attempt),
          success: typeof landing.success === "boolean" ? landing.success : null,
          description: cap(str(landing.description), 500),
          type: landingType,
          location: landingLocation,
          downrangeKm: num(landing.downrange_distance),
        }
      : null,
  };
}

function normalizePayload(raw: unknown): PayloadInfo | null {
  const row = rec(raw);
  if (!row) return null;
  const name = str(row.name) ?? str(row.serial_number);
  if (!name) return null;
  const mass = num(row.mass) ?? num(row.total_mass) ?? num(rec(row.mass)?.value);
  return {
    name,
    type: nestedName(row.type),
    massKg: mass,
    orbit: nestedName(row.orbit),
    description: cap(str(row.description), 500),
    customers: agencies(row.customers ?? row.agencies ?? row.manufacturer),
  };
}

function normalizeSpacecraft(raw: unknown): SpacecraftInfo | null {
  const stage = Array.isArray(raw) ? rec(raw[0]) : rec(raw);
  if (!stage) return null;
  const craft = rec(stage.spacecraft) ?? stage;
  const name = str(craft.name);
  if (!name) return null;
  const landing = rec(stage.landing);
  return {
    name,
    serial: str(craft.serial_number),
    config: str(rec(craft.spacecraft_config)?.name),
    description: cap(str(craft.description), 700),
    image: imageOf(rec(craft.spacecraft_config)?.image_url) ?? imageOf(craft.image),
    flights: num(craft.flights_count) ?? num(craft.flights),
    landingDescription: cap(str(landing?.description), 400),
    landingSuccess: typeof landing?.success === "boolean" ? landing.success : null,
  };
}

export function detailFromSummary(summary: LaunchSummary): LaunchDetail {
  return {
    ...summary,
    failreason: null,
    holdreason: null,
    weatherConcerns: null,
    flightclubUrl: null,
    updates: [],
    timeline: [],
    vidUrls: [],
    infoUrls: [],
    patches: [],
    boosters: [],
    spacecraft: null,
    payloads: [],
    programs: [],
    track: [],
    trajectoryNote: "",
    azimuthDeg: null,
    inclinationDeg: null,
    trajectoryKind: null,
    overflown: [],
  };
}

export function normalizeDetail(raw: unknown, summary: LaunchSummary): LaunchDetail {
  const row = rec(raw) ?? {};
  const rocket = rec(row.rocket);
  const spacecraft = normalizeSpacecraft(rocket?.spacecraft_stage ?? row.spacecraft_stage);
  const boosters = list(rocket?.launcher_stage).map(normalizeBooster).filter((item): item is BoosterFlight => Boolean(item));
  const payloads = list(rocket?.payloads).map(normalizePayload).filter((item): item is PayloadInfo => Boolean(item));
  const vidUrls = list(row.vid_urls ?? row.vidURLs)
    .map(normalizeWebcast)
    .filter((item): item is Webcast => Boolean(item))
    .sort((a, b) => Number(b.official) - Number(a.official));
  const infoUrls = list(row.info_urls ?? row.infoURLs)
    .map((item) => {
      const info = rec(item);
      const url = str(info?.url);
      if (!info || !url) return null;
      return { url, title: str(info.title) ?? "Link", source: str(info.source) };
    })
    .filter((item): item is { url: string; title: string; source: string | null } => Boolean(item));
  const patches = list(row.mission_patches)
    .map((item) => {
      const patch = rec(item);
      const imageUrl = imageOf(patch?.image_url) ?? imageOf(patch?.image);
      if (!patch || !imageUrl) return null;
      return { name: str(patch.name) ?? "Mission patch", imageUrl };
    })
    .filter((item): item is { name: string; imageUrl: string } => Boolean(item));
  const updates = list(row.updates)
    .map((item) => {
      const update = rec(item);
      const comment = str(update?.comment);
      if (!update || !comment) return null;
      return { comment, createdOn: str(update.created_on) ?? "", infoUrl: str(update.info_url) };
    })
    .filter((item): item is { comment: string; createdOn: string; infoUrl: string | null } => Boolean(item));
  const timeline = list(row.timeline)
    .map((item) => {
      const event = rec(item);
      if (!event) return null;
      return {
        abbrev: str(rec(event.type)?.abbrev) ?? "Event",
        description: str(rec(event.type)?.description) ?? "",
        relativeTime: str(event.relative_time) ?? "",
      };
    })
    .filter((item): item is { abbrev: string; description: string; relativeTime: string } => Boolean(item));
  const programs = list(row.program)
    .map((item) => str(rec(item)?.name))
    .filter((item): item is string => Boolean(item));
  const base = normalizeLaunch(raw) ?? summary;
  return {
    ...base,
    dragon: base.dragon || isDragonMission(base.name, spacecraft?.name),
    missionDescription: cap(base.missionDescription, 2500),
    failreason: str(row.failreason),
    holdreason: str(row.holdreason),
    weatherConcerns: str(row.weather_concerns),
    flightclubUrl: str(row.flightclub_url),
    updates,
    timeline,
    vidUrls,
    infoUrls,
    patches,
    boosters,
    spacecraft,
    payloads,
    programs,
    track: [],
    trajectoryNote: "",
    azimuthDeg: null,
    inclinationDeg: null,
    trajectoryKind: null,
    overflown: [],
  };
}

export function normalizeLauncher(raw: unknown): Launcher | null {
  const row = rec(raw);
  if (!row) return null;
  const config = rec(row.launcher_config);
  const serial = str(row.serial_number);
  if (!serial) return null;
  const fullName = str(config?.full_name) ?? str(config?.name) ?? "";
  const family = classifyVehicle(fullName, str(config?.family) ?? "");
  if (family === "other") return null;
  return {
    id: num(row.id) ?? 0,
    serial,
    status: str(row.status) ?? "unknown",
    flights: num(row.flights) ?? 0,
    flightProven: Boolean(row.flight_proven),
    details: cap(str(row.details), 320),
    image: imageOf(row.image_url) ?? imageOf(row.image),
    family,
    configName: fullName || "Unknown",
    firstLaunch: str(row.first_launch_date),
    lastLaunch: str(row.last_launch_date),
  };
}

export function normalizeArticle(raw: unknown): Article | null {
  const row = rec(raw);
  if (!row) return null;
  const title = str(row.title);
  const url = str(row.url);
  const id = num(row.id);
  if (!title || !url || id == null) return null;
  return {
    id,
    title,
    url,
    image: imageOf(row.image_url),
    newsSite: str(row.news_site) ?? "News",
    summary: cap(str(row.summary), 420) ?? "",
    publishedAt: str(row.published_at) ?? new Date(0).toISOString(),
    featured: Boolean(row.featured),
  };
}

export function dedupeLaunches(launches: LaunchSummary[]): LaunchSummary[] {
  const map = new Map<string, LaunchSummary>();
  for (const launch of launches) {
    const prev = map.get(launch.id);
    if (!prev) {
      map.set(launch.id, launch);
      continue;
    }
    const score = (item: LaunchSummary) =>
      (item.missionDescription?.length ?? 0) + (item.image ? 40 : 0) + (item.pad.description ? 10 : 0);
    map.set(launch.id, score(launch) >= score(prev) ? launch : prev);
  }
  return [...map.values()].sort((a, b) => Date.parse(b.net) - Date.parse(a.net));
}

export function emptyCatalog(): Catalog {
  return {
    fetchedAt: new Date(0).toISOString(),
    source: "snapshot",
    launches: [],
    launchers: [],
    news: [],
    starshipNews: [],
  };
}

/** Lightweight summary for the 3D globe and mobile startup: strips multi-paragraph descriptions & pad metadata. */
export function slimLaunch(launch: LaunchSummary, keepShortDesc = false): LaunchSummary {
  const desc = keepShortDesc && launch.missionDescription ? cap(launch.missionDescription, 140) : null;
  return {
    ...launch,
    missionDescription: desc,
    infographic: null,
    pad: {
      ...launch.pad,
      description: null,
      mapImage: null,
      wikiUrl: null,
      infoUrl: null,
    },
  };
}
