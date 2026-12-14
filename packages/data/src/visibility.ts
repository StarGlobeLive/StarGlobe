import { haversineKm } from "./math";
import type { TrackPoint } from "./types";
import { t } from "./i18n";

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
      headline: t("No track to compare"),
      detail: t("This launch does not have an approximate ground track yet."),
    };
  }
  const horizon = horizonKm(bestAlt);
  let level: VisibilityLevel = "unlikely";
  if (ascentDistanceKm < 280) level = "likely";
  else if (minDistanceKm < Math.min(horizon * 0.9, 1700)) level = "possible";

  const headline =
    level === "likely"
      ? t("Likely visible from where you are")
      : level === "possible"
        ? t("Possibly visible if the sky is clear")
        : t("Unlikely to be visible from where you are");

  const detail =
    level === "likely"
      ? t("The approximate ascent passes about {km} km from you. Plumes and the first-stage burn are often seen inside a few hundred kilometres.", { km: Math.round(ascentDistanceKm) })
      : level === "possible"
        ? t("The closest point on the approximate track is {km} km away. At {alt} km altitude the geometric horizon is about {horizon} km, so a bright upper stage could clear your local horizon.", { km: Math.round(minDistanceKm), alt: Math.round(bestAlt), horizon: Math.round(horizon) })
        : t("The approximate track stays about {km} km away, beyond the roughly {horizon} km horizon of this altitude.", { km: Math.round(minDistanceKm), horizon: Math.round(horizon) });

  return { level, minDistanceKm, ascentDistanceKm, horizonKm: horizon, headline, detail };
}
