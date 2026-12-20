import { missionShortName } from "./format";
import type { LaunchSummary } from "./types";

export const SITE_URL = "https://star-globe.vercel.app";
export const X_HANDLE = "@StarGlobeLive";

/** Public launch page, used by every Share button and by the OG card. */
export function launchShareUrl(launch: Pick<LaunchSummary, "slug">, base = SITE_URL): string {
  return base.replace(/\/$/, "") + "/launches/" + launch.slug;
}

export function launchShareText(launch: Pick<LaunchSummary, "name" | "pad">): string {
  return missionShortName(launch.name) + " from " + launch.pad.name + ". Track it live on StarGlobe " + X_HANDLE;
}

/** "T-2d 04h 13m" style label at a moment in time; "T+…" after liftoff. */
export function tMinusLabel(net: string, now: number): string {
  const t = Date.parse(net);
  if (!Number.isFinite(t)) return "";
  const diff = Math.round((t - now) / 1000);
  const sign = diff >= 0 ? "T-" : "T+";
  let s = Math.abs(diff);
  const d = Math.floor(s / 86400);
  s -= d * 86400;
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  if (d > 0) return sign + d + "d " + pad(h) + "h " + pad(m) + "m";
  return sign + pad(h) + "h " + pad(m) + "m";
}

export function replayShareUrl(launch: Pick<LaunchSummary, "slug">, base = SITE_URL): string {
  return launchShareUrl(launch, base) + "?replay=1";
}

export function xIntentUrl(text: string, url?: string): string {
  const params = new URLSearchParams({ text });
  if (url) params.set("url", url);
  return "https://x.com/intent/tweet?" + params.toString();
}

export interface ScorecardItem {
  id: string;
  label: string;
  state: "done" | "planned" | "failed";
}

/** 5-point Starship mission scorecard for live & post-flight sharing. */
export function missionScorecard(launch: Pick<LaunchSummary, "name" | "status" | "vehicle" | "missionDescription">): ScorecardItem[] {
  const abbrev = launch.status?.abbrev ?? "TBD";
  const failed = abbrev === "Failure" || abbrev === "Partial Failure";
  const success = abbrev === "Success";
  const isStarship = launch.vehicle?.family === "starship";
  const blob = `${launch.name} ${launch.missionDescription ?? ""}`.toLowerCase();
  const doubleCatch = isStarship && (/flight\s*(1[6-9]|[2-9]\d)/i.test(launch.name) || blob.includes("double catch"));

  if (!isStarship) {
    const s = success ? "done" : failed ? "failed" : "planned";
    return [
      { id: "liftoff", label: "Liftoff", state: success || failed ? "done" : "planned" },
      { id: "meco", label: "MECO & Sep", state: s },
      { id: "landing", label: "Booster Landing", state: s },
      { id: "orbit", label: "Payload Orbit", state: s },
    ];
  }
  const s = success ? "done" : failed ? "failed" : "planned";
  return [
    { id: "liftoff", label: "Liftoff", state: success || failed ? "done" : "planned" },
    { id: "hot-stage", label: "Hot-Stage", state: s },
    { id: "booster", label: "Booster Catch", state: s },
    { id: "payload", label: "Starlink V3", state: s },
    { id: "ship", label: doubleCatch ? "Ship Catch" : "Ship Landing", state: s },
  ];
}

export function sightingShareText(launchName: string, cityName: string, peakDeg: number): string {
  return `${missionShortName(launchName)} could pass up to ${Math.round(peakDeg)}° above ${cityName}! Track it live on StarGlobe ${X_HANDLE}`;
}
