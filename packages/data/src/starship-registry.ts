import { countriesAlong } from "./overflight";
import { destinationPoint } from "./math";
import { approximateTrajectory } from "./trajectory";
import { reconcileStarshipStatus } from "./flight-log";
import type { LaunchDetail, LaunchSummary, TrackPoint } from "./types";

export type RecoveryKind = "catch" | "splashdown" | "lost" | "returned" | "unknown";

export interface Recovery {
  kind: RecoveryKind;
  summary: string | null;
}

export interface StarshipOrbit {
  name: string | null;
  abbrev: string | null;
  apogeeKm: number | null;
  perigeeKm: number | null;
  inclinationDeg: number | null;
  statedAltitudeKm: number | null;
}

export interface StarshipFlightRecord {
  id: string;
  slug: string;
  flightNumber: number;
  name: string;
  net: string;
  netPrecision: string;
  status: { name: string; abbrev: string };
  padId: number;
  padName: string;
  locationName: string;
  latitude: number;
  longitude: number;
  boosterSerial: string | null;
  shipSerial: string | null;
  profile: string | null;
  outcomeSummary: string;
  boosterRecovery: Recovery;
  shipReentry: Recovery;
  orbit: StarshipOrbit;
  track: TrackPoint[];
  trajectoryNote: string;
  approximate: true;
  overflown: { name: string; iso: string }[];
}

export interface StarshipRegistry {
  fetchedAt: string;
  source: "live" | "snapshot";
  flights: StarshipFlightRecord[];
  scoreboard: { total: number; success: number; partial: number; failure: number };
}

export function integratedFlightNumber(name: string, description: string | null): number | null {
  const trimmed = name.trim();
  const ift = trimmed.match(/integrated flight test(?:\s+(\d+))?$/i);
  if (ift) return ift[1] ? Number(ift[1]) : /maiden/i.test(description ?? "") ? 1 : 1;
  const explicit = trimmed.match(/starship flight\s+(\d+)/i) || trimmed.match(/\bflight\s+(\d+)\b/i);
  if (explicit) return Number(explicit[1]);
  return null;
}

export function isIntegratedStarship(launch: LaunchSummary): boolean {
  if (launch.vehicle.family !== "starship" || launch.prototype) return false;
  if (!["Success", "Failure", "Partial Failure"].includes(launch.status.abbrev)) return false;
  return integratedFlightNumber(launch.name, launch.missionDescription) != null;
}

export function classifyRecovery(text: string | null, success: boolean | null): Recovery {
  const summary = text?.trim() || null;
  const body = summary ?? "";
  if (/caught|catch by the launch pad|chopstick|mechazilla/i.test(body)) return { kind: "catch", summary };
  if (/returned to (its |the )?launch site/i.test(body) && success !== false) return { kind: "returned", summary };
  if (/lost during ascent|no landing attempt|launch failure|was lost|failed to|did not|landing burn .*failed/i.test(body) || success === false) {
    if (/soft splashdown|soft landing/i.test(body) && success === true) return { kind: "splashdown", summary };
    return { kind: "lost", summary };
  }
  if (/splash\s?down|soft landing|gulf of mexico|indian ocean|pacific ocean/i.test(body) || success === true) {
    return { kind: "splashdown", summary };
  }
  return { kind: "unknown", summary };
}

export function statedOrbit(text: string | null, name: string | null, abbrev: string | null): StarshipOrbit {
  const body = text ?? "";
  const number = (pattern: RegExp) => {
    const match = body.match(pattern);
    return match ? Number(match[1]) : null;
  };
  return {
    name,
    abbrev,
    apogeeKm: number(/apogee of\s*~?\s*([\d.]+)\s*km/i),
    perigeeKm: number(/perigee of\s*~?\s*([\d.]+)\s*km/i),
    inclinationDeg: number(/inclination of\s*~?\s*([\d.]+)\s*(?:deg|°)?/i),
    statedAltitudeKm: number(/altitude\s+(?:of\s+|approximately\s+|approx\.?\s+)?~?\s*([\d.]+)\s*km/i),
  };
}

function arc(lat: number, lon: number, bearingDeg: number, distanceKm: number, peakKm: number): TrackPoint[] {
  const steps = 80;
  const points: TrackPoint[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const f = i / steps;
    const pos = destinationPoint(lat, lon, bearingDeg, (distanceKm / 6371) * f);
    points.push({
      lat: pos.lat,
      lon: pos.lon,
      altKm: Math.sin(Math.PI * f) * peakKm,
      tSec: Math.round(f * 40 * 60),
    });
  }
  return points;
}

export function starshipTrack(detail: LaunchDetail, orbit: StarshipOrbit): { points: TrackPoint[]; note: string } {
  const ship = detail.spacecraft?.landingDescription ?? "";
  const booster = detail.boosters[0]?.landing?.description ?? "";
  const profile = `${detail.missionDescription ?? ""}\n${detail.failreason ?? ""}`;
  const blob = `${ship}\n${booster}\n${profile}`;
  const lostEarly = /lost during ascent|was lost|destroyed|flight termination|\bfts\b|launch failure|no landing attempt|failed to separate/i.test(
    `${ship}\n${detail.failreason ?? ""}`,
  );
  const indian = /indian ocean/i.test(blob);
  const pacific = /pacific/i.test(ship);
  const home = /returned to (its |the )?launch site/i.test(ship);
  const leo = (detail.orbitAbbrev ?? "").toUpperCase() === "LEO" || /low earth orbit|orbits around the planet/i.test(profile);
  const peak = orbit.apogeeKm ?? orbit.statedAltitudeKm ?? (lostEarly ? 40 : 200);
  const note =
    "Approximate. Drawn from the pad and the landing zone named in the Launch Library record, not from a published ephemeris.";

  if (!Number.isFinite(detail.pad.latitude) || !Number.isFinite(detail.pad.longitude)) {
    return { points: [], note: "Pad coordinates are missing, so no track is drawn." };
  }

  if (leo && !lostEarly) {
    const orbital = approximateTrajectory({ ...detail, vehicle: { ...detail.vehicle, family: "starship" } });
    const where = home ? " The ship record says it came back to the launch site." : pacific ? " The ship record names a Pacific splashdown." : indian ? " The ship record names the Indian Ocean." : "";
    return {
      points: orbital.points,
      note: `Approximate. One revolution from the published orbit type and a standard launch azimuth.${where} Not a SpaceX trajectory product.`,
    };
  }

  const reachedDownrange = /re-?entry|over the indian|over the pacific|soft splash|soft landing/i.test(ship);
  if (lostEarly && !reachedDownrange) {
    const km = Number(blob.match(/(\d+)\s*km off/)?.[1] ?? 700);
    return {
      points: arc(detail.pad.latitude, detail.pad.longitude, 98, Math.max(km, 80), peak),
      note: `${note} The ship record says the flight ended early, so the arc stops short of the planned splash zone.`,
    };
  }

  if (indian) {
    return { points: arc(detail.pad.latitude, detail.pad.longitude, 98, 150 * 111.2, Math.max(peak, 150)), note };
  }

  if (pacific) {
    return { points: arc(detail.pad.latitude, detail.pad.longitude, 100, 130 * 111.2, Math.max(peak, 150)), note };
  }

  const fallback = approximateTrajectory(detail);
  return { points: fallback.points, note: `${note} ${fallback.note}` };
}

export function toStarshipFlight(detail: LaunchDetail): StarshipFlightRecord | null {
  const flightNumber = integratedFlightNumber(detail.name, detail.missionDescription);
  if (flightNumber == null) return null;
  const narrative = `${detail.missionDescription ?? ""}\n${detail.failreason ?? ""}`;
  const orbit = statedOrbit(narrative, detail.orbit, detail.orbitAbbrev);
  const track = starshipTrack(detail, orbit);
  const outcomeSummary = (detail.failreason || detail.missionDescription || detail.status.name).replace(/\s+/g, " ").trim();
  return {
    id: detail.id,
    slug: detail.slug,
    flightNumber,
    name: detail.name,
    net: detail.net,
    netPrecision: detail.netPrecision,
    status: reconcileStarshipStatus(flightNumber, detail.status),
    padId: detail.pad.id,
    padName: detail.pad.name,
    locationName: detail.pad.locationName,
    latitude: detail.pad.latitude,
    longitude: detail.pad.longitude,
    boosterSerial: detail.boosters[0]?.serial ?? null,
    shipSerial: detail.spacecraft?.serial ?? detail.spacecraft?.name ?? null,
    profile: detail.missionDescription,
    outcomeSummary: outcomeSummary.length > 280 ? `${outcomeSummary.slice(0, 279).trim()}…` : outcomeSummary,
    boosterRecovery: classifyRecovery(detail.boosters[0]?.landing?.description ?? null, detail.boosters[0]?.landing?.success ?? null),
    shipReentry: classifyRecovery(detail.spacecraft?.landingDescription ?? null, detail.spacecraft?.landingSuccess ?? null),
    orbit,
    track: track.points,
    trajectoryNote: track.note,
    approximate: true,
    overflown: countriesAlong(track.points),
  };
}

export function scoreboard(flights: StarshipFlightRecord[]): StarshipRegistry["scoreboard"] {
  return {
    total: flights.length,
    success: flights.filter((flight) => flight.status.abbrev === "Success").length,
    partial: flights.filter((flight) => flight.status.abbrev === "Partial Failure").length,
    failure: flights.filter((flight) => flight.status.abbrev === "Failure").length,
  };
}
