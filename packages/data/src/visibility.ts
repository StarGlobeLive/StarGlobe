import { haversineKm } from "./math";
import type { TrackPoint } from "./types";

export type VisibilityLevel = "likely" | "possible" | "unlikely";

export interface VisibilityReport {
  level: VisibilityLevel;
  minDistanceKm: number;
  ascentDistanceKm: number;
  horizonKm: number;
  headline: string;
  detail: string;
}

function horizonKm(altKm: number): number {
  return 3.57 * Math.sqrt(Math.max(0, altKm) * 1000);
}

export function assessVisibility(lat: number, lon: number, track: TrackPoint[]): VisibilityReport {
  let minDistanceKm = Infinity;
  let ascentDistanceKm = Infinity;
  let bestAlt = 0;
  for (const point of track) {
    const distance = haversineKm(lat, lon, point.lat, point.lon);
    if (distance < minDistanceKm) {
      minDistanceKm = distance;
      bestAlt = point.altKm;
    }
    if (point.tSec <= 8 * 60 && distance < ascentDistanceKm) ascentDistanceKm = distance;
  }
  if (!Number.isFinite(minDistanceKm)) {
    return {
      level: "unlikely",
      minDistanceKm: 0,
      ascentDistanceKm: 0,
      horizonKm: 0,
      headline: "No track to compare",
      detail: "This launch does not have an approximate ground track yet.",
    };
  }
  const horizon = horizonKm(bestAlt);
  let level: VisibilityLevel = "unlikely";
  if (ascentDistanceKm < 280) level = "likely";
  else if (minDistanceKm < Math.min(horizon * 0.9, 1700)) level = "possible";

  const headline =
    level === "likely"
      ? "Likely visible from where you are"
      : level === "possible"
        ? "Possibly visible if the sky is clear"
        : "Unlikely to be visible from where you are";

  const detail =
    level === "likely"
      ? `The approximate ascent passes about ${Math.round(ascentDistanceKm)} km from you. Plumes and the first-stage burn are often seen inside a few hundred kilometres.`
      : level === "possible"
        ? `The closest point on the approximate track is ${Math.round(minDistanceKm)} km away. At ${Math.round(bestAlt)} km altitude the geometric horizon is about ${Math.round(horizon)} km, so a bright upper stage could clear your local horizon.`
        : `The approximate track stays about ${Math.round(minDistanceKm)} km away, beyond the roughly ${Math.round(horizon)} km horizon of this altitude.`;

  return { level, minDistanceKm, ascentDistanceKm, horizonKm: horizon, headline, detail };
}
