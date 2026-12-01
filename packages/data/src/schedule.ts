import type { LaunchSite, LaunchSummary } from "./types";

const PRECISE = new Set(["SEC", "MIN", "HR", "DAY"]);
const FINISHED = new Set(["Success", "Failure", "Partial Failure"]);

export function isPrecise(launch: LaunchSummary): boolean {
  return PRECISE.has(launch.netPrecision);
}

export function isFinished(launch: LaunchSummary): boolean {
  return FINISHED.has(launch.status.abbrev);
}

export function isUpcoming(launch: LaunchSummary, now = Date.now()): boolean {
  if (launch.status.abbrev === "In Flight") return true;
  if (isFinished(launch)) return false;
  const t = Date.parse(launch.net);
  return Number.isFinite(t) && t >= now - 20 * 60 * 1000;
}

export function pickNextLaunch(launches: LaunchSummary[], now = Date.now()): LaunchSummary | null {
  const inflight = launches.find((launch) => {
    if (launch.status.abbrev !== "In Flight") return false;
    const t = Date.parse(launch.net);
    return Number.isFinite(t) && t > now - 6 * 60 * 60 * 1000;
  });
  if (inflight) return inflight;
  const upcoming = launches.filter((launch) => isUpcoming(launch, now));
  const precise = upcoming.filter((launch) => launch.netPrecision === "SEC" || launch.netPrecision === "MIN" || launch.netPrecision === "HR");
  const pool = (precise.length ? precise : upcoming.filter(isPrecise).length ? upcoming.filter(isPrecise) : upcoming)
    .slice()
    .sort((a, b) => Date.parse(a.net) - Date.parse(b.net));
  return pool[0] ?? null;
}

export function tickerLaunches(launches: LaunchSummary[], now = Date.now(), limit = 10): LaunchSummary[] {
  return launches
    .filter((launch) => isUpcoming(launch, now) && (launch.netPrecision === "SEC" || launch.netPrecision === "MIN" || launch.netPrecision === "HR"))
    .slice()
    .sort((a, b) => Date.parse(a.net) - Date.parse(b.net))
    .slice(0, limit);
}

export function siteTitle(locationName: string, padName: string): { name: string; region: string } {
  const blob = `${locationName} ${padName}`.toLowerCase();
  if (blob.includes("starbase") || blob.includes("boca chica")) {
    return { name: "Starbase", region: "Boca Chica, Texas" };
  }
  if (blob.includes("kennedy")) return { name: "Kennedy Space Center", region: "Merritt Island, Florida" };
  if (blob.includes("cape canaveral")) return { name: "Cape Canaveral", region: "Florida, USA" };
  if (blob.includes("vandenberg")) return { name: "Vandenberg", region: "California, USA" };
  if (blob.includes("kwajalein") || blob.includes("omelek") || blob.includes("reagan")) {
    return { name: "Omelek Island", region: "Kwajalein Atoll" };
  }
  return { name: padName, region: locationName };
}

export function groupSites(launches: LaunchSummary[]): LaunchSite[] {
  const map = new Map<string, LaunchSite>();
  for (const launch of launches) {
    const pad = launch.pad;
    if (!pad || /unknown/i.test(pad.name)) continue;
    if (!Number.isFinite(pad.latitude) || !Number.isFinite(pad.longitude)) continue;
    const title = siteTitle(pad.locationName, pad.name);
    let site = map.get(title.name);
    if (!site) {
      site = {
        id: title.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""),
        name: title.name,
        region: title.region,
        latitude: pad.latitude,
        longitude: pad.longitude,
        description: pad.description,
        pads: [],
      };
      map.set(title.name, site);
    }
    if (!site.pads.some((item) => item.id === pad.id)) {
      site.pads.push({
        id: pad.id,
        name: pad.name,
        description: pad.description,
        totalLaunchCount: pad.totalLaunchCount,
      });
    }
    if ((pad.description?.length ?? 0) > (site.description?.length ?? 0) && !/suborbital/i.test(pad.name)) {
      site.description = pad.description;
    }
    const count = site.pads.reduce((sum, item) => sum + (item.totalLaunchCount ?? 0), 0);
    if (count > 0) {
      let lat = 0;
      let lon = 0;
      let w = 0;
      for (const item of site.pads) {
        const sample = launches.find((entry) => entry.pad.id === item.id);
        if (!sample) continue;
        const weight = Math.max(1, launches.filter((entry) => entry.pad.id === item.id && isFinished(entry)).length);
        lat += sample.pad.latitude * weight;
        lon += sample.pad.longitude * weight;
        w += weight;
      }
      if (w > 0) {
        site.latitude = lat / w;
        site.longitude = lon / w;
      }
    }
  }
  return [...map.values()].sort((a, b) => b.pads.length - a.pads.length);
}

export function nextFromSite(site: LaunchSite, launches: LaunchSummary[], now = Date.now()): LaunchSummary | null {
  const ids = new Set(site.pads.map((pad) => pad.id));
  const candidates = launches.filter((launch) => ids.has(launch.pad.id) && isUpcoming(launch, now));
  const precise = candidates.filter((launch) => launch.netPrecision === "SEC" || launch.netPrecision === "MIN" || launch.netPrecision === "HR");
  const pool = (precise.length ? precise : candidates).slice().sort((a, b) => Date.parse(a.net) - Date.parse(b.net));
  return pool[0] ?? null;
}

export function launchesFromSite(site: LaunchSite, launches: LaunchSummary[]): LaunchSummary[] {
  const ids = new Set(site.pads.map((pad) => pad.id));
  return launches.filter((launch) => ids.has(launch.pad.id)).slice().sort((a, b) => Date.parse(b.net) - Date.parse(a.net));
}
