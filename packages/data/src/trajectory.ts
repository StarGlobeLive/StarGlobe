import { destinationPoint, launchAzimuthDeg, wrapLon } from "./math";
import type { LaunchSummary, TrackPoint } from "./types";

const DEG = Math.PI / 180;
const EARTH_ROT = 7.2921159e-5;

export type TrajectoryKind = "suborbital" | "leo" | "sso" | "gto" | "escape";

export interface Trajectory {
  points: TrackPoint[];
  azimuthDeg: number;
  inclinationDeg: number;
  kind: TrajectoryKind;
  approximate: true;
  note: string;
}

const NOTE =
  "Approximate ground track from the pad, orbit type, and a standard launch azimuth. Altitude is illustrative. Not an official SpaceX trajectory.";

export function trajectoryKind(launch: Pick<LaunchSummary, "name" | "missionDescription" | "orbitAbbrev" | "vehicle">): TrajectoryKind {
  const orbit = (launch.orbitAbbrev ?? "").toUpperCase();
  const blob = `${launch.name} ${launch.missionDescription ?? ""}`.toLowerCase();
  if (orbit.includes("SSO") || orbit === "PO" || blob.includes("sun-synchronous") || blob.includes("polar orbit")) {
    return "sso";
  }
  if (orbit.includes("GTO") || orbit.includes("GEO") || blob.includes("geostationary") || blob.includes("geosynchronous")) {
    return "gto";
  }
  if (orbit.includes("TLI") || blob.includes("trans-lunar") || blob.includes("escape trajectory") || blob.includes("heliocentric")) {
    return "escape";
  }
  if (orbit === "SUB" || orbit.includes("SUB") || blob.includes("suborbital")) return "suborbital";
  return "leo";
}

function inclinationFor(launch: LaunchSummary, kind: TrajectoryKind): number {
  const lat = Math.abs(launch.pad.latitude);
  if (kind === "sso") return 97.6;
  if (kind === "gto") return Math.max(27, lat + 0.2);
  if (kind === "escape") return Math.max(28, lat + 0.2);
  if (kind === "suborbital") return Math.max(lat + 2, 8);
  const name = launch.name.toLowerCase();
  if (name.includes("starlink")) return launch.pad.longitude < -110 ? 70 : 53;
  if (/\b(crew|iss|crs)\b/.test(name)) return 51.6;
  if (launch.pad.longitude < -110) return Math.max(70, lat + 10);
  return Math.max(43, lat + 10);
}

function prefersSouth(launch: LaunchSummary, kind: TrajectoryKind, incl: number): boolean {
  if (kind === "sso" || incl > 90) return true;
  return launch.pad.longitude < -110 && launch.pad.latitude > 30;
}

function altitudeAscent(t: number, cruiseKm: number): number {
  if (t < 160) return (t / 160) * 90;
  if (t < 540) return 90 + ((t - 160) / 380) * Math.max(0, cruiseKm - 90);
  return cruiseKm;
}

function orbitalTrack(
  lat0: number,
  lon0: number,
  inclDeg: number,
  south: boolean,
  periodSec: number,
  durationSec: number,
  cruiseKm: number,
  steps: number,
): TrackPoint[] {
  const inc = inclDeg * DEG;
  const phi = lat0 * DEG;
  let sinU = Math.sin(phi) / Math.sin(inc);
  sinU = Math.max(-1, Math.min(1, sinU));
  let u0 = Math.asin(sinU);
  if (south) u0 = Math.PI - u0;
  const nodeOffset = Math.atan2(Math.cos(inc) * Math.sin(u0), Math.cos(u0));
  const omega0 = lon0 * DEG - nodeOffset;
  const meanMotion = (2 * Math.PI) / periodSec;
  const points: TrackPoint[] = [];
  for (let k = 0; k <= steps; k++) {
    const t = (durationSec * k) / steps;
    const u = u0 + meanMotion * t;
    const lat = Math.asin(Math.max(-1, Math.min(1, Math.sin(inc) * Math.sin(u)))) / DEG;
    const lon = wrapLon((omega0 + Math.atan2(Math.cos(inc) * Math.sin(u), Math.cos(u)) - EARTH_ROT * t) / DEG);
    points.push({ lat, lon, altKm: altitudeAscent(t, cruiseKm), tSec: Math.round(t) });
  }
  return points;
}

function suborbitalTrack(lat0: number, lon0: number, azimuth: number): TrackPoint[] {
  const range = 115 * DEG;
  const duration = 42 * 60;
  const steps = 90;
  const points: TrackPoint[] = [];
  for (let k = 0; k <= steps; k++) {
    const f = k / steps;
    const pos = destinationPoint(lat0, lon0, azimuth, range * f);
    const alt = Math.sin(Math.PI * f) * 210;
    points.push({
      lat: pos.lat,
      lon: pos.lon,
      altKm: alt,
      tSec: Math.round(duration * f),
    });
  }
  return points;
}

export function approximateTrajectory(launch: LaunchSummary): Trajectory {
  if (launch.customTrack?.length) {
    return {
      points: launch.customTrack,
      azimuthDeg: 90,
      inclinationDeg: Math.abs(launch.pad.latitude),
      kind: launch.orbitAbbrev === "LEO" ? "leo" : "suborbital",
      approximate: true,
      note: "Illustrative ground track through the flight's published end points. Long coast phases are compressed. Not a SpaceX trajectory.",
    };
  }
  const kind = trajectoryKind(launch);
  const inclinationDeg = inclinationFor(launch, kind);
  const south = prefersSouth(launch, kind, inclinationDeg);
  let azimuthDeg = launchAzimuthDeg(launch.pad.latitude, inclinationDeg, south);
  if (kind === "suborbital") {
    if (launch.pad.longitude > -100 && launch.pad.longitude < -90 && launch.pad.latitude < 32) {
      azimuthDeg = 98;
    } else if (launch.pad.longitude < -110) {
      azimuthDeg = 188;
    } else {
      azimuthDeg = Math.min(110, Math.max(80, azimuthDeg));
    }
  }

  const cruise = launch.name.toLowerCase().includes("starlink") ? 530 : launch.dragon ? 420 : kind === "gto" ? 250 : 220;
  const period = kind === "sso" ? 96 * 60 : 92 * 60;
  let points: TrackPoint[];
  if (kind === "suborbital") {
    points = suborbitalTrack(launch.pad.latitude, launch.pad.longitude, azimuthDeg);
  } else {
    const revs = kind === "escape" ? 0.55 : 1;
    points = orbitalTrack(
      launch.pad.latitude,
      launch.pad.longitude,
      inclinationDeg,
      south,
      period,
      period * revs,
      cruise,
      kind === "escape" ? 120 : 200,
    );
  }

  return { points, azimuthDeg, inclinationDeg, kind, approximate: true, note: NOTE };
}
