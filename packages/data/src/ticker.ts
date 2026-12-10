import { countdownParts, formatWhen, pad2 } from "./format";
import type { LaunchSummary } from "./types";

export interface TickerInfo {
  /** "T-00:17:33:49" when the time is precise; null for coarse dates. */
  digits: string | null;
  /** Gracefully shown when only a date or month is known, e.g. "NET DEC 2026". */
  when: string | null;
  operator: string;
  rocket: string;
  mission: string;
  payload: string;
}

function coarseLabel(launch: LaunchSummary): string {
  const text = formatWhen(launch).trim();
  const m = /^NET\s+([A-Za-z]+)\s+(\d{4})$/.exec(text);
  if (m) return `NET ${m[1]!.slice(0, 3).toUpperCase()} ${m[2]}`;
  const upper = text.toUpperCase();
  return /^(NET|Q\d|FIRST|SECOND|FISCAL|AROUND)/.test(upper) ? upper : `NET ${upper}`;
}

/** Everything the start-screen "NEXT LAUNCH" ticker shows for one launch. */
export function tickerInfo(launch: LaunchSummary, now: number): TickerInfo {
  const parts = countdownParts(launch.net, now, launch.netPrecision);
  let digits: string | null = null;
  let when: string | null = null;
  if (!Number.isFinite(parts.totalSec)) when = "DATE PENDING";
  else if (parts.coarse) when = coarseLabel(launch);
  else digits = `T${parts.past ? "+" : "-"}${pad2(parts.days)}:${pad2(parts.hours)}:${pad2(parts.minutes)}:${pad2(parts.seconds)}`;
  const mission = launch.name.includes("|") ? launch.name.split("|").slice(1).join(" · ").trim() : launch.missionName || launch.name;
  const real = (value: string | null | undefined) => {
    const text = (value ?? "").trim();
    return text && !/^(n\/?a|unknown|tbd|tba|—|–|-|none)$/i.test(text) ? text : null;
  };
  const parts3 = [real(launch.missionType), real(launch.orbitAbbrev) ?? real(launch.orbit), real(launch.customers[0])];
  const payload = [...new Set(parts3.filter((value): value is string => value !== null))].join(" · ");
  return { digits, when, operator: launch.provider, rocket: launch.vehicle.name, mission, payload };
}
