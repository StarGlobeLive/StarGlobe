import type { LaunchSummary } from "./types";
import type { ReplayProfile } from "./replay";
import { starshipHub } from "./starship-hub";
import { integratedFlightNumber } from "./starship-registry";

/** Auto-camera shots, in the order a Starship flight passes through them. */
export type CameraShot = "pad" | "chase" | "staging" | "boostback" | "catch" | "coast" | "reentry" | "belly" | "ship-catch";

export const SHOT_LABEL: Record<CameraShot, string> = {
  pad: "PAD",
  chase: "ASCENT CHASE",
  staging: "HOT STAGING",
  boostback: "BOOSTBACK",
  catch: "BOOSTER CATCH",
  coast: "COAST",
  reentry: "RE-ENTRY",
  belly: "BELLY-FLOP",
  "ship-catch": "SHIP CATCH",
};

function eventAt(profile: ReplayProfile, ids: string[]): number | null {
  for (const id of ids) {
    const found = profile.events.find((event) => event.id === id);
    if (found) return found.tSec;
  }
  return null;
}

/**
 * Which auto-camera shot belongs to a replay/live time.
 * Before liftoff, or before liftoff is confirmed, the camera stays on the pad.
 */
export function autoCameraShot(profile: ReplayProfile, t: number, confirmed = true): CameraShot {
  if (!confirmed || t < 0) return "pad";
  const starship = profile.id.startsWith("starship");
  if (t < profile.separationSec - 6) return "chase";
  if (t < profile.separationSec + 14) return "staging";
  if (t < profile.boosterEndSec + 6) return t > profile.boosterEndSec - 45 ? "catch" : "boostback";
  const reentry = eventAt(profile, ["reentry"]);
  const flip = eventAt(profile, ["flip"]);
  const end = eventAt(profile, ["ship-end"]) ?? profile.durationSec;
  if (!starship) return t < profile.durationSec - 40 ? "coast" : "belly";
  if (reentry !== null && t >= reentry) {
    if (t >= end - 22) return "ship-catch";
    if (flip !== null && t >= flip) return "belly";
    return "reentry";
  }
  if (t < (reentry ?? profile.durationSec - 160)) return "coast";
  return "belly";
}

/** Label for a shot; booster/ship endings that are splashdowns say so. */
export function shotLabel(profile: ReplayProfile, shot: CameraShot): string {
  if (shot === "catch" && profile.boosterReturn !== "catch" && profile.boosterReturn !== "pad") return "BOOSTER SPLASHDOWN";
  if (shot === "ship-catch") {
    const end = profile.events.find((event) => event.id === "ship-end");
    if (end && !/catch/i.test(end.label)) return "SHIP SPLASHDOWN";
  }
  if (shot === "staging" && !profile.id.startsWith("starship")) return "STAGE SEP";
  return SHOT_LABEL[shot];
}

export interface TimelineChip {
  id: string;
  label: string;
  /** Replay-clock seconds to jump to. */
  tSec: number;
  /** Mission time shown on the chip, e.g. "T+00:02:21", or null. */
  met: string | null;
  /** True when the time is the illustrative replay timing rather than a SpaceX timeline entry. */
  estimated: boolean;
}

function parseMet(value: string): number | null {
  const m = value.trim().match(/^(\d+):(\d{2}):(\d{2})$/);
  if (!m) return null;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

function hubTimeline(launch: Pick<LaunchSummary, "name" | "missionDescription" | "vehicle">) {
  if (launch.vehicle.family !== "starship") return [];
  const n = integratedFlightNumber(launch.name, launch.missionDescription ?? null);
  if (n === null) return [];
  return starshipHub.flights.find((flight) => flight.flightNumber === n)?.timeline ?? [];
}

const CHIP_RULES: { id: string; label: string; replayIds: string[]; match: RegExp; skip?: RegExp }[] = [
  { id: "liftoff", label: "Liftoff", replayIds: ["liftoff"], match: /^liftoff/i },
  { id: "max-q", label: "Max-Q", replayIds: ["max-q"], match: /max q/i },
  { id: "meco", label: "MECO", replayIds: ["meco"], match: /meco/i, skip: /hot/i },
  { id: "hot-staging", label: "Hot staging", replayIds: ["hot-staging"], match: /hot-staging/i },
  { id: "sep", label: "Stage sep", replayIds: ["sep"], match: /stage separation/i },
  { id: "boostback", label: "Boostback", replayIds: ["boostback"], match: /boostback burn start/i },
  { id: "booster-end", label: "Booster end", replayIds: ["catch", "touchdown"], match: /landing burn shutdown|catch|splashdown/i, skip: /starship/i },
  { id: "seco", label: "SECO", replayIds: ["seco"], match: /engine cutoff/i, skip: /super heavy|booster/i },
  { id: "deploy", label: "Deploy", replayIds: ["deploy", "orbit"], match: /payload deploy.*start|payload deploy demo start/i },
  { id: "reentry", label: "Re-entry", replayIds: ["reentry", "entry"], match: /starship entry|entry/i },
  { id: "flip", label: "Flip", replayIds: ["flip"], match: /flip/i },
  { id: "ship-end", label: "Ship end", replayIds: ["ship-end"], match: /landing burn shutdown|splashdown/i, skip: /super heavy/i },
];

/**
 * Key-event chips for the replay slider. The jump time is always the replay clock (the replay is compressed),
 * while the displayed mission time comes from SpaceX's published timeline when the hub has one for that flight.
 * Events without a published time are marked estimated.
 */
export function replayTimelineChips(
  profile: ReplayProfile,
  launch: Pick<LaunchSummary, "name" | "missionDescription" | "vehicle">,
): TimelineChip[] {
  const timeline = hubTimeline(launch);
  const chips: TimelineChip[] = [];
  for (const rule of CHIP_RULES) {
    const replayT = rule.id === "liftoff" ? 0 : eventAt(profile, rule.replayIds);
    if (replayT === null || replayT > profile.durationSec + 0.5) continue;
    if (rule.id === "sep" && profile.events.some((event) => event.id === "hot-staging")) continue;
    if (rule.id === "meco" && profile.id.startsWith("starship") && profile.events.some((event) => event.id === "hot-staging")) {
      // Starship profiles list booster MECO after hot staging; keep it only if no hot-staging chip exists.
    }
    const published = timeline.find((item) => rule.match.test(item.event) && !(rule.skip && rule.skip.test(item.event)));
    let label = rule.label;
    const replayEvent = profile.events.find((event) => rule.replayIds.includes(event.id));
    if (rule.id === "booster-end") label = replayEvent && /catch/i.test(replayEvent.label) ? "Booster catch" : profile.boosterReturn === "catch" ? "Booster catch" : "Booster splashdown";
    if (rule.id === "ship-end") label = replayEvent && /catch/i.test(replayEvent.label) ? "Ship catch" : "Ship splashdown";
    if (rule.id === "deploy" && replayEvent && !/deploy|orbit|starlink/i.test(replayEvent.label + replayEvent.id)) continue;
    chips.push({
      id: rule.id,
      label,
      tSec: Math.max(0, Math.min(profile.durationSec, replayT)),
      met: published ? published.t : null,
      estimated: !published,
    });
  }
  return chips.sort((a, b) => a.tSec - b.tSec);
}

/** Clamp a scrub position to the replay range. Live mode never scrubs past the current live time. */
export function clampScrub(profile: ReplayProfile, tSec: number, liveNow: number | null = null): number {
  const max = liveNow === null ? profile.durationSec : Math.min(profile.durationSec, liveNow);
  const min = liveNow === null ? 0 : Math.min(0, liveNow);
  return Math.max(min, Math.min(max, tSec));
}

export function formatMet(tSec: number): string {
  const whole = Math.max(0, Math.floor(tSec));
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  const pad = (v: number) => String(v).padStart(2, "0");
  return `T+${pad(h)}:${pad(m)}:${pad(s)}`;
}

/** Plasma intensity 0..1: rises from re-entry, peaks before the flip, fades out before the flip. */
export function plasmaIntensity(profile: ReplayProfile, t: number): number {
  const start = eventAt(profile, ["reentry"]);
  if (start === null) return 0;
  const flip = eventAt(profile, ["flip"]) ?? (eventAt(profile, ["ship-end"]) ?? profile.durationSec) - 40;
  if (t < start || t >= flip) return 0;
  const span = Math.max(1, flip - start);
  const u = (t - start) / span;
  const rise = Math.min(1, u / 0.35);
  const fade = u < 0.7 ? 1 : Math.max(0, 1 - (u - 0.7) / 0.3);
  const s = (x: number) => x * x * (3 - 2 * x);
  return s(rise) * s(fade);
}

export { parseMet };
