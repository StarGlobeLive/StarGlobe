import { destinationPoint } from "./math";
import { approximateTrajectory } from "./trajectory";
import { assessVisibility, type VisibilityLevel } from "./visibility";
import type { LaunchSummary, TrackPoint } from "./types";
import { localCompass, t } from "./i18n";

/** All user-facing copy for the "Can I see it?" planner (one place, ready for translation). */
export const SIGHTING_TEXT = {
  get title() {
    return t("CAN I SEE IT?");
  },
  get intro() {
    return t("From your spot: how visible, where to look and when. Location stays on this device.");
  },
  get useLocation() {
    return t("Use my location");
  },
  get locating() {
    return t("Locating…");
  },
  get pickCity() {
    return t("Or pick a city");
  },
  get myLocation() {
    return t("My location");
  },
  get denied() {
    return t("Location permission was denied. Pick a city instead.");
  },
  get unavailable() {
    return t("Location is not available here. Pick a city instead.");
  },
  from: (place: string) => t("From {place}", { place }),
  look: (compass: string, elevation: number) => t("Look {compass}, {elevation}° above the horizon", { compass: localCompass(compass), elevation }),
  lowLook: (compass: string) => t("Look {compass}, just above the horizon", { compass: localCompass(compass) }),
  when: (time: string) => t("Best moment around {time}", { time }),
  get approxTime() {
    return t("Times follow the NET; the real window may shift.");
  },
  distance: (km: number) => t("Closest approach about {km} km away", { km }),
  get noView() {
    return t("The rocket stays below your horizon on this track.");
  },
  jellyfish: {
    get high() {
      return t("Twilight 'jellyfish' likely: you are in darkness while the plume is lit by the sun high above.");
    },
    get some() {
      return t("Some chance of a sunlit plume against a dark sky.");
    },
    get none() {
      return t("No twilight 'jellyfish' effect expected for this time and place.");
    },
    get day() {
      return t("Daytime here: only a bright dot or contrail, if anything.");
    },
  },
  levels: {
    get likely() {
      return t("Likely visible");
    },
    get possible() {
      return t("Possibly visible");
    },
    get unlikely() {
      return t("Unlikely to be visible");
    },
  } as Record<VisibilityLevel, string>,
  get showOnGlobe() {
    return t("Show track and me on the globe");
  },
  get graphicLabel() {
    return t("Sky map: the ring is the horizon, the centre is straight up");
  },
  get compassNESW() {
    return ["N", "E", "S", "W"].map(localCompass);
  },
  get approxNote() {
    return t("Approximate ground track, not an official trajectory.");
  },
} as const;

export const COMPASS_16 = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];

export interface PlannerCity {
  name: string;
  lat: number;
  lon: number;
}

/** Manual fallback places (on-device choice; no city is assumed). */
export const PLANNER_CITIES: PlannerCity[] = [
  { name: "Brussels, BE", lat: 50.8503, lon: 4.3517 },
  { name: "Liège, BE", lat: 50.6326, lon: 5.5797 },
  { name: "Antwerp, BE", lat: 51.2194, lon: 4.4025 },
  { name: "Amsterdam, NL", lat: 52.3676, lon: 4.9041 },
  { name: "Paris, FR", lat: 48.8566, lon: 2.3522 },
  { name: "London, UK", lat: 51.5074, lon: -0.1278 },
  { name: "Berlin, DE", lat: 52.52, lon: 13.405 },
  { name: "Madrid, ES", lat: 40.4168, lon: -3.7038 },
  { name: "Brownsville, TX", lat: 25.9017, lon: -97.4975 },
  { name: "South Padre Island, TX", lat: 26.1118, lon: -97.1681 },
  { name: "Houston, TX", lat: 29.7604, lon: -95.3698 },
  { name: "Cocoa Beach, FL", lat: 28.32, lon: -80.6076 },
  { name: "Orlando, FL", lat: 28.5384, lon: -81.3789 },
  { name: "Miami, FL", lat: 25.7617, lon: -80.1918 },
  { name: "Los Angeles, CA", lat: 34.0522, lon: -118.2437 },
  { name: "New York, NY", lat: 40.7128, lon: -74.006 },
  { name: "Mexico City, MX", lat: 19.4326, lon: -99.1332 },
  { name: "Havana, CU", lat: 23.1136, lon: -82.3666 },
];

export interface SkyPoint {
  tSec: number;
  azimuthDeg: number;
  elevationDeg: number;
  sunlit: boolean;
}

export interface SightingPlan {
  level: VisibilityLevel;
  headline: string;
  detail: string;
  best: (SkyPoint & { timeMs: number; compass: string; distanceKm: number }) | null;
  /** Visible part of the track as seen from the observer (above the horizon). */
  path: SkyPoint[];
  jellyfish: "high" | "some" | "none" | "day";
  observerSunDeg: number;
  approximate: boolean;
}

const R = 6371;
const RAD = Math.PI / 180;

function unit(lat: number, lon: number): [number, number, number] {
  const cl = Math.cos(lat * RAD);
  return [cl * Math.cos(lon * RAD), cl * Math.sin(lon * RAD), Math.sin(lat * RAD)];
}

/** Subsolar point (low precision, good to ~0.1 deg) for a UTC timestamp. */
export function subsolar(ms: number) {
  const n = ms / 86400000 + 2440587.5 - 2451545.0;
  const norm = (v: number) => ((v % 360) + 360) % 360;
  const L = norm(280.46 + 0.9856474 * n);
  const g = norm(357.528 + 0.9856003 * n) * RAD;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const eps = (23.439 - 0.0000004 * n) * RAD;
  const dec = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda)) / RAD;
  const gmst = norm(280.46061837 + 360.98564736629 * n);
  const lon = ((((ra - gmst) % 360) + 540) % 360) - 180;
  return { lat: dec / RAD, lon };
}

/** Sun elevation (deg) at a place and time, ignoring refraction. */
export function sunElevationDeg(lat: number, lon: number, ms: number) {
  const s = subsolar(ms);
  const a = unit(lat, lon);
  const b = unit(s.lat, s.lon);
  return Math.asin(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) / RAD;
}

/** Azimuth/elevation of a point at altitude as seen from an observer on the ground. */
export function lookAngles(lat: number, lon: number, point: Pick<TrackPoint, "lat" | "lon" | "altKm">) {
  const o = unit(lat, lon).map((v) => v * R);
  const p = unit(point.lat, point.lon).map((v) => v * (R + point.altKm));
  const d = [p[0]! - o[0]!, p[1]! - o[1]!, p[2]! - o[2]!];
  const len = Math.hypot(d[0]!, d[1]!, d[2]!) || 1;
  const sl = Math.sin(lat * RAD);
  const cl = Math.cos(lat * RAD);
  const so = Math.sin(lon * RAD);
  const co = Math.cos(lon * RAD);
  const east = -so * d[0]! + co * d[1]!;
  const north = -sl * co * d[0]! - sl * so * d[1]! + cl * d[2]!;
  const up = cl * co * d[0]! + cl * so * d[1]! + sl * d[2]!;
  const azimuthDeg = ((Math.atan2(east, north) / RAD) + 360) % 360;
  return { azimuthDeg, elevationDeg: Math.asin(up / len) / RAD, rangeKm: len };
}

export function compassOf(azimuthDeg: number) {
  return COMPASS_16[Math.round((((azimuthDeg % 360) + 360) % 360) / 22.5) % 16]!;
}

/** The approximate track is coarse; fill it in at ~10 s steps so short, low passes are not missed. */
function densify(track: TrackPoint[]): TrackPoint[] {
  const out: TrackPoint[] = [];
  for (let i = 0; i < track.length; i += 1) {
    const a = track[i]!;
    out.push(a);
    const b = track[i + 1];
    if (!b) break;
    const steps = Math.min(60, Math.floor((b.tSec - a.tSec) / 10));
    let dLon = b.lon - a.lon;
    if (dLon > 180) dLon -= 360;
    if (dLon < -180) dLon += 360;
    for (let k = 1; k < steps; k += 1) {
      const f = k / steps;
      out.push({ lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + dLon * f, altKm: a.altKm + (b.altKm - a.altKm) * f, tSec: a.tSec + (b.tSec - a.tSec) * f });
    }
  }
  return out;
}

/** Typical orbital ascent (time s, downrange km, altitude km), then coasting at orbital speed. */
const ASCENT: [number, number, number][] = [
  [0, 0, 0], [30, 0.5, 2], [60, 3, 9], [90, 12, 22], [120, 35, 40], [150, 70, 58], [170, 95, 68], [240, 220, 100], [300, 380, 125], [400, 750, 150], [480, 1150, 165], [540, 1550, 170],
];

/** A more realistic early ascent along the launch azimuth than the illustrative globe track (which is stretched for display). */
export function ascentTrack(launch: LaunchSummary): TrackPoint[] {
  const azimuth = approximateTrajectory(launch).azimuthDeg;
  const out: TrackPoint[] = [];
  for (let t = 0; t <= 1200; t += 10) {
    let dr: number;
    let alt: number;
    const last = ASCENT[ASCENT.length - 1]!;
    if (t >= last[0]) {
      dr = last[1] + (t - last[0]) * 7.6;
      alt = last[2] + Math.min(30, (t - last[0]) * 0.05);
    } else {
      let i = 0;
      while (ASCENT[i + 1]![0] <= t) i += 1;
      const a = ASCENT[i]!;
      const b = ASCENT[i + 1]!;
      const f = (t - a[0]) / (b[0] - a[0]);
      dr = a[1] + (b[1] - a[1]) * f;
      alt = a[2] + (b[2] - a[2]) * f;
    }
    const p = destinationPoint(launch.pad.latitude, launch.pad.longitude, azimuth, dr / R);
    out.push({ lat: p.lat, lon: p.lon, altKm: alt, tSec: t });
  }
  return out;
}

/** "Can I see it?" for one launch from one place: visibility level, where and when to look, and jellyfish odds. */
export function planSighting(lat: number, lon: number, launch: LaunchSummary, track: TrackPoint[] = ascentTrack(launch)): SightingPlan {
  const report = assessVisibility(lat, lon, track);
  const net = Date.parse(launch.net);
  const path: SkyPoint[] = [];
  let best: SightingPlan["best"] = null;
  for (const point of densify(track)) {
    const look = lookAngles(lat, lon, point);
    // Beyond ~2,000 km even a sunlit upper stage is hard to pick out.
    if (look.elevationDeg < 0.5 || look.rangeKm > 2000) continue;
    const timeMs = net + point.tSec * 1000;
    const sunAtRocket = sunElevationDeg(point.lat, point.lon, timeMs);
    const dip = Math.acos(R / (R + Math.max(0, point.altKm))) / RAD;
    const sky: SkyPoint = { tSec: point.tSec, azimuthDeg: look.azimuthDeg, elevationDeg: look.elevationDeg, sunlit: sunAtRocket > -dip };
    path.push(sky);
    if (!best || look.elevationDeg > best.elevationDeg) best = { ...sky, timeMs, compass: compassOf(look.azimuthDeg), distanceKm: Math.round(look.rangeKm) };
  }
  const observerSunDeg = sunElevationDeg(lat, lon, Number.isFinite(net) ? net + (best?.tSec ?? 0) * 1000 : Date.now());
  let jellyfish: SightingPlan["jellyfish"] = "none";
  if (observerSunDeg > -3) jellyfish = "day";
  else if (path.some((p) => p.sunlit && p.elevationDeg > 2)) {
    jellyfish = observerSunDeg < -4 && observerSunDeg > -16 && path.some((p) => p.sunlit && p.elevationDeg > 5) ? "high" : "some";
  }
  let level = report.level;
  if (best && level === "unlikely" && best.elevationDeg > 3) level = "possible";
  if (best && best.elevationDeg > 15 && best.distanceKm < 700) level = "likely";
  return {
    level,
    headline: SIGHTING_TEXT.levels[level],
    detail: report.detail,
    best,
    path,
    jellyfish,
    observerSunDeg,
    approximate: !(launch.netPrecision === "SEC" || launch.netPrecision === "MIN"),
  };
}
