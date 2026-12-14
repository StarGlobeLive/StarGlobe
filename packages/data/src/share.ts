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
