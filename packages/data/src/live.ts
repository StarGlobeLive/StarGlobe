import type { LaunchSummary } from "./types";
import type { ReplayProfile } from "./replay";

/** Live Launch mode runs from T-60 s to T+10 min around a precise NET. */
export const LIVE_START_SEC = -60;
export const LIVE_END_SEC = 600;
/** Pre-launch Mission Control banner activates 3 hours before T-0. */
export const PRELAUNCH_START_SEC = -3 * 3600;
/** Multi-orbit Starship missions stay in Orbital Mission Control for up to 24 hours after T-0. */
export const ORBITAL_END_SEC = 24 * 3600;
/** Default Starship orbital mission duration (22.5 hours, ~15 orbits, matching Flight 15/16). */
export const ORBITAL_MISSION_SEC = 81_000;
/** Simulations start a short terminal count before T-0. */
export const SIM_START_SEC = -12;

export type LivePhase = "prelaunch" | "ascent" | "orbital";

export type LiveMilestoneId = "terminal" | "ignition" | "liftoff" | "max-q" | "hot-staging" | "meco" | "sep" | "landing" | "orbit" | "deploy" | "ship-catch";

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
  if (maxQ !== null) list.push({ id: "max-q", tSec: maxQ, label: "MAX-Q", haptic: "light" });
  const hotStage = eventSec(profile, ["hot-staging"]);
  if (hotStage !== null) list.push({ id: "hot-staging", tSec: hotStage, label: "HOT-STAGING", haptic: "medium" });
  const meco = eventSec(profile, ["meco"]);
  if (meco !== null) list.push({ id: "meco", tSec: meco, label: "MECO", haptic: null });
  list.push({ id: "sep", tSec: profile.separationSec, label: "STAGE SEP", haptic: "medium" });
  const land = eventSec(profile, ["catch", "touchdown"]) ?? profile.boosterEndSec;
  list.push({
    id: "landing",
    tSec: land,
    label: caught ? "BOOSTER CAUGHT" : splash ? "BOOSTER SPLASHDOWN" : "BOOSTER LANDING",
    haptic: caught ? "heavy" : "medium",
    banner: caught ? "BOOSTER CAUGHT" : splash ? "BOOSTER SPLASHDOWN" : "BOOSTER LANDED",
  });
  const seco = eventSec(profile, ["seco"]) ?? profile.durationSec - 20;
  list.push({ id: "orbit", tSec: seco, label: "SECO · ORBIT", haptic: "medium", banner: "MISSION IN ORBIT" });
  const deploy = eventSec(profile, ["deploy"]);
  if (deploy !== null) list.push({ id: "deploy", tSec: deploy, label: "STARLINK V3 DEPLOY", haptic: "light", banner: "STARLINK V3 DEPLOY" });
  if (profile.id === "starship-double-catch") {
    const shipEnd = eventSec(profile, ["ship-end"]) ?? profile.durationSec - 5;
    list.push({ id: "ship-catch", tSec: shipEnd, label: "SHIP CAUGHT", haptic: "heavy", banner: "DOUBLE CATCH COMPLETE" });
  }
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

/** True when a launch is an orbital multi-orbit Starship flight (Flight 15+ or explicitly orbital/double-catch). */
export function isOrbitalStarship(launch: Pick<LaunchSummary, "name" | "missionDescription" | "vehicle">): boolean {
  if (launch.vehicle?.family !== "starship") return false;
  const flight = /flight\s*(\d+)/i.exec(launch.name);
  const num = flight ? Number(flight[1]) : 0;
  if (num >= 15) return true;
  const blob = `${launch.name} ${launch.missionDescription ?? ""}`.toLowerCase();
  return blob.includes("double catch") || blob.includes("starlink") || blob.includes("orbital");
}

/** Which of the 3 Mission Control phases a launch is in right now, or null if outside all windows. */
export function livePhaseAt(
  launch: Pick<LaunchSummary, "net" | "netPrecision" | "status" | "name" | "missionDescription" | "vehicle">,
  now = Date.now(),
): LivePhase | null {
  if (!hasPreciseNet(launch)) return null;
  const abbrev = launch.status?.abbrev ?? "";
  if (abbrev === "Failure" || abbrev === "Partial Failure" || abbrev === "TBD" || abbrev === "TBC" || abbrev === "Hold") return null;
  const t = liveTSec(launch, now);
  if (t >= PRELAUNCH_START_SEC && t < LIVE_START_SEC) return "prelaunch";
  if (t >= LIVE_START_SEC && t <= LIVE_END_SEC) return "ascent";
  if (t > LIVE_END_SEC && t <= ORBITAL_END_SEC && abbrev !== "Success" && isOrbitalStarship(launch)) return "orbital";
  return null;
}

export interface MissionControlState {
  launch: LaunchSummary;
  phase: LivePhase;
  tSec: number;
}

/** Soonest launch active in any of the 3 Mission Control phases (ascent > orbital > prelaunch). */
export function pickMissionControlLaunch(
  launches: LaunchSummary[],
  now = Date.now(),
  dismissed: ReadonlySet<string> = new Set(),
): MissionControlState | null {
  const rank: Record<LivePhase, number> = { ascent: 0, orbital: 1, prelaunch: 2 };
  let best: MissionControlState | null = null;
  for (const launch of launches) {
    if (dismissed.has(launch.id)) continue;
    const phase = livePhaseAt(launch, now);
    if (!phase) continue;
    const tSec = liveTSec(launch, now);
    if (
      !best ||
      rank[phase] < rank[best.phase] ||
      (rank[phase] === rank[best.phase] && Date.parse(launch.net) < Date.parse(best.launch.net))
    ) {
      best = { launch, phase, tSec };
    }
  }
  return best;
}

export interface OrbitalProgress {
  orbitNumber: number;
  totalOrbits: number;
  phaseLabel: string;
  nextEventLabel: string;
  nextEventInSec: number;
  progressPct: number;
}

/** Live orbital mission breakdown for Phase 3 (T+10m to T+24h) multi-orbit Starship flights. */
export function orbitalMissionProgress(tSec: number, totalSec = ORBITAL_MISSION_SEC): OrbitalProgress {
  const period = 88.5 * 60; // ~88.5 min LEO period
  const totalOrbits = Math.max(1, Math.round(totalSec / period));
  const clamped = Math.max(0, Math.min(totalSec, tSec));
  const orbitNumber = Math.min(totalOrbits, Math.max(1, Math.floor(clamped / period) + 1));
  const progressPct = Math.round((clamped / totalSec) * 100);
  const deploySec = 35 * 60;
  const reentrySec = Math.max(deploySec + 600, totalSec - 1300);
  if (clamped < deploySec) {
    return { orbitNumber, totalOrbits, phaseLabel: "ORBITAL INSERTION", nextEventLabel: "Starlink V3 deploy window", nextEventInSec: Math.max(0, deploySec - clamped), progressPct };
  }
  if (clamped < reentrySec) {
    return { orbitNumber, totalOrbits, phaseLabel: `ORBIT ${orbitNumber} OF ${totalOrbits}`, nextEventLabel: "Ship re-entry burn", nextEventInSec: Math.max(0, reentrySec - clamped), progressPct };
  }
  return { orbitNumber, totalOrbits, phaseLabel: "RE-ENTRY & CATCH", nextEventLabel: "Pad 2 tower catch", nextEventInSec: Math.max(0, totalSec - clamped), progressPct };
}

// ---------- Liftoff confirmation (holds, recycles, late liftoff) ----------
// Starship Flight 16 (21 Dec 2026) held at T-60 s for about four minutes, but the app kept counting on the
// scheduled NET and played liftoff about three minutes early. The live clock now never crosses T-0 until the
// launch status confirms liftoff.

export type LiveGate = "counting" | "hold" | "awaiting" | "flying" | "scrubbed";

/** Statuses that mean the rocket has left the pad. */
const LIFTOFF_CONFIRMED = new Set(["In Flight", "Success", "Failure", "Partial Failure"]);
/** Statuses that mean the attempt is off (scrub / no confirmed time). */
const SCRUBBED = new Set(["TBC", "TBD"]);

export function liftoffConfirmed(launch: Pick<LaunchSummary, "status">): boolean {
  return LIFTOFF_CONFIRMED.has(launch.status?.abbrev ?? "");
}

/** What the live clock should do for a real launch right now. */
export function liveGate(launch: Pick<LaunchSummary, "status" | "net" | "netPrecision">, now = Date.now()): LiveGate {
  const abbrev = launch.status?.abbrev ?? "";
  if (liftoffConfirmed(launch)) return "flying";
  if (SCRUBBED.has(abbrev)) return "scrubbed";
  if (abbrev === "Hold") return "hold";
  return liveTSec(launch, now) >= 0 ? "awaiting" : "counting";
}

/** Per-launch memory the client keeps while watching a live launch. */
export interface LiftoffWatch {
  id: string;
  /** Latest NET seen while liftoff was not yet confirmed. */
  lastNetMs: number;
  /** When the clock first reached T-0 (or a Hold was reported) without confirmation; null if never. */
  heldSinceMs: number | null;
  /** Set once, when liftoff is confirmed: the time the ascent timeline is anchored to. */
  liftoffMs: number | null;
}

export function newLiftoffWatch(launch: Pick<LaunchSummary, "id" | "net">): LiftoffWatch {
  return { id: launch.id, lastNetMs: Date.parse(launch.net), heldSinceMs: null, liftoffMs: null };
}

/** Awaiting shorter than this is treated as normal status-reporting lag, so the timeline stays on the NET. */
export const CONFIRM_GRACE_MS = 45_000;

/**
 * Update the watch with the latest launch data. Returns the same object when nothing changed.
 * Anchor rules once liftoff is confirmed:
 * - NET moved later after a hold/awaiting period and that NET has passed -> anchor to the new NET (actual T-0).
 * - No hold seen, or confirmation within CONFIRM_GRACE_MS -> anchor to the NET.
 * - Otherwise (held, NET not corrected) -> anchor to the confirmation time, so the animation is never ahead of the real flight.
 */
export function updateLiftoffWatch(watch: LiftoffWatch, launch: Pick<LaunchSummary, "id" | "net" | "status" | "netPrecision">, now = Date.now()): LiftoffWatch {
  if (watch.liftoffMs !== null) return watch;
  const gate = liveGate(launch, now);
  const netMs = Date.parse(launch.net);
  if (gate === "flying") {
    let liftoffMs: number;
    const movedLater = Number.isFinite(netMs) && netMs > watch.lastNetMs + 20_000;
    if (movedLater && netMs <= now + 5_000) liftoffMs = netMs;
    else if (watch.heldSinceMs === null || now - watch.heldSinceMs <= CONFIRM_GRACE_MS) liftoffMs = Number.isFinite(netMs) ? Math.min(netMs, now) : now;
    else liftoffMs = now;
    return { ...watch, liftoffMs };
  }
  let heldSinceMs = watch.heldSinceMs;
  if ((gate === "hold" || gate === "awaiting") && heldSinceMs === null) heldSinceMs = now;
  // A recycle to a later time ends the awaiting state until the new NET arrives.
  if (gate === "counting" && Number.isFinite(netMs) && netMs > now + 90_000) heldSinceMs = null;
  const lastNetMs = gate === "counting" && Number.isFinite(netMs) ? netMs : watch.lastNetMs;
  if (heldSinceMs === watch.heldSinceMs && lastNetMs === watch.lastNetMs) return watch;
  return { ...watch, heldSinceMs, lastNetMs };
}

/** Seconds on the live clock, honouring holds: never runs past T-0 until liftoff is confirmed. */
export function gatedLiveTSec(watch: LiftoffWatch, launch: Pick<LaunchSummary, "net" | "status" | "netPrecision">, now = Date.now()): number {
  if (watch.liftoffMs !== null) return (now - watch.liftoffMs) / 1000;
  const gate = liveGate(launch, now);
  const raw = liveTSec(launch, now);
  if (gate === "hold" && watch.heldSinceMs !== null) return Math.min(-0.05, (watch.heldSinceMs - Date.parse(launch.net)) / 1000);
  if (gate === "awaiting" || gate === "hold" || gate === "scrubbed") return Math.min(raw, -0.05);
  return raw;
}

/** True when the launch is inside the final window where clients should poll live status quickly. */
export function inTerminalWindow(launch: Pick<LaunchSummary, "net">, now = Date.now(), beforeSec = 20 * 60, afterSec = 30 * 60): boolean {
  const t = liveTSec(launch, now);
  return Number.isFinite(t) && t >= -beforeSec && t <= afterSec;
}
