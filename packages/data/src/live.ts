import type { LaunchSummary } from "./types";
import type { ReplayProfile } from "./replay";

/** Live Launch mode runs from T-60 s to T+10 min around a precise NET. */
export const LIVE_START_SEC = -60;
export const LIVE_END_SEC = 600;
/** Simulations start a short terminal count before T-0. */
export const SIM_START_SEC = -12;

export type LiveMilestoneId = "terminal" | "ignition" | "liftoff" | "max-q" | "meco" | "sep" | "landing" | "orbit";

export interface LiveMilestone {
  id: LiveMilestoneId;
  tSec: number;
  label: string;
  /** Haptic strength on mobile when the moment passes. */
  haptic: "light" | "heavy" | "medium" | null;
  /** Celebration banner shown on screen, if any. */
  banner?: string;
}

const PRECISE = new Set(["SEC", "MIN", "SECOND", "MINUTE"]);

/** True when the launch time is known to the minute or better. */
export function hasPreciseNet(launch: Pick<LaunchSummary, "netPrecision" | "net">): boolean {
  const precision = String(launch.netPrecision ?? "").toUpperCase();
  return PRECISE.has(precision) && Number.isFinite(Date.parse(launch.net));
}

/** Seconds from T-0 (negative before liftoff). */
export function liveTSec(launch: Pick<LaunchSummary, "net">, now = Date.now()): number {
  return (now - Date.parse(launch.net)) / 1000;
}

/** The soonest precise-time launch that is inside its live window right now, skipping dismissed ids. */
export function pickLiveLaunch(launches: LaunchSummary[], now = Date.now(), dismissed: ReadonlySet<string> = new Set()): LaunchSummary | null {
  let best: LaunchSummary | null = null;
  let bestT = Infinity;
  for (const launch of launches) {
    if (dismissed.has(launch.id) || !hasPreciseNet(launch)) continue;
    const abbrev = launch.status?.abbrev ?? "";
    if (abbrev === "Failure" || abbrev === "Partial Failure" || abbrev === "TBD" || abbrev === "Hold") continue;
    const t = liveTSec(launch, now);
    if (t < LIVE_START_SEC || t > LIVE_END_SEC) continue;
    const net = Date.parse(launch.net);
    if (net < bestT) {
      bestT = net;
      best = launch;
    }
  }
  return best;
}

function eventSec(profile: ReplayProfile, ids: string[]): number | null {
  for (const id of ids) {
    const found = profile.events.find((event) => event.id === id);
    if (found) return found.tSec;
  }
  return null;
}

/** HUD callouts for a live or simulated flight, in time order. */
export function liveMilestones(profile: ReplayProfile): LiveMilestone[] {
  const caught = profile.boosterReturn === "catch";
  const splash = profile.boosterReturn === "splash";
  const list: LiveMilestone[] = [
    { id: "terminal", tSec: LIVE_START_SEC, label: "TERMINAL COUNT", haptic: null },
    { id: "ignition", tSec: -3, label: "IGNITION", haptic: null },
    { id: "liftoff", tSec: 0, label: "LIFTOFF", haptic: "heavy" },
  ];
  const maxQ = eventSec(profile, ["max-q"]);
  if (maxQ !== null) list.push({ id: "max-q", tSec: maxQ, label: "MAX-Q", haptic: null });
  const meco = eventSec(profile, ["meco"]);
  if (meco !== null) list.push({ id: "meco", tSec: meco, label: "MECO", haptic: null });
  list.push({ id: "sep", tSec: profile.separationSec, label: "STAGE SEP", haptic: "medium" });
  const land = eventSec(profile, ["catch", "touchdown"]) ?? profile.boosterEndSec;
  list.push({
    id: "landing",
    tSec: land,
    label: caught ? "BOOSTER CAUGHT" : splash ? "BOOSTER SPLASHDOWN" : "BOOSTER LANDING",
    haptic: "medium",
    banner: caught ? "BOOSTER CAUGHT" : splash ? "BOOSTER SPLASHDOWN" : "BOOSTER LANDED",
  });
  const seco = eventSec(profile, ["seco"]) ?? profile.durationSec - 20;
  list.push({ id: "orbit", tSec: seco, label: "SECO · ORBIT", haptic: "medium", banner: "MISSION IN ORBIT" });
  return list.sort((a, b) => a.tSec - b.tSec);
}

/** The latest milestone already passed at tSec. */
export function liveMilestoneAt(profile: ReplayProfile, tSec: number): LiveMilestone | null {
  let current: LiveMilestone | null = null;
  for (const item of liveMilestones(profile)) if (tSec >= item.tSec) current = item;
  return current;
}

/**
 * Cinematic pace for simulations: real time through T+15 s, then a smooth ramp
 * so a whole Falcon flight lands in roughly 45 to 60 seconds.
 */
export function simRate(tSec: number, durationSec = 560): number {
  if (tSec < 15) return 1;
  const cruise = Math.min(40, Math.max(12, durationSec / 22));
  const x = Math.min(1, (tSec - 15) / 30);
  return 1 + (cruise - 1) * x * x * (3 - 2 * x);
}

/** T-00:00:12 / T+00:02:35 style clock that handles both sides of T-0. */
export function formatLiveClock(tSec: number): string {
  const sign = tSec < 0 ? "-" : "+";
  const whole = tSec < 0 ? Math.ceil(-tSec) : Math.floor(tSec);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const seconds = whole % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return `T${sign}${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}
