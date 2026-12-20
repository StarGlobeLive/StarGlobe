import { isFinished } from "./schedule";
import type { LaunchSummary, TrackPoint, VehicleFamily } from "./types";

export type ReplayProfileId = "falcon-9-rtls" | "falcon-9-asds" | "falcon-heavy" | "starship-catch" | "starship-double-catch" | "starship-splash";

export interface ReplayKeyframe {
  tSec: number;
  altKm: number;
  /** Illustrative speed along the flight, kilometres per hour. */
  speedKmh: number;
}

export interface ReplayEvent {
  id: string;
  tSec: number;
  label: string;
  callout: string;
}

export interface ReplayProfile {
  id: ReplayProfileId;
  label: string;
  accent: "cyan" | "red";
  durationSec: number;
  separationSec: number;
  boosterEndSec: number;
  boosterReturn: "pad" | "ship" | "catch" | "splash";
  keyframes: ReplayKeyframe[];
  events: ReplayEvent[];
}

export interface ReplaySample {
  tSec: number;
  altKm: number;
  speedKmh: number;
  speedMs: number;
  event: ReplayEvent | null;
  flash: boolean;
  separated: boolean;
  legs: boolean;
  boosterFlame: boolean;
  reentry: boolean;
  flip: boolean;
  caught: boolean;
}

const FALCON_ASCENT: ReplayKeyframe[] = [
  { tSec: 0, altKm: 0, speedKmh: 0 },
  { tSec: 30, altKm: 3, speedKmh: 700 },
  { tSec: 68, altKm: 12, speedKmh: 1450 },
  { tSec: 120, altKm: 42, speedKmh: 4300 },
  { tSec: 155, altKm: 72, speedKmh: 7900 },
  { tSec: 170, altKm: 90, speedKmh: 8600 },
  { tSec: 240, altKm: 150, speedKmh: 14000 },
  { tSec: 420, altKm: 210, speedKmh: 23000 },
  { tSec: 520, altKm: 240, speedKmh: 27200 },
  { tSec: 560, altKm: 250, speedKmh: 27500 },
];

function falconEvents(touchdown: string, touchSec: number, landingSec: number): ReplayEvent[] {
  return [
    { id: "liftoff", tSec: 0, label: "Liftoff", callout: "Liftoff" },
    { id: "max-q", tSec: 68, label: "Max-Q", callout: "Maximum dynamic pressure" },
    { id: "meco", tSec: 155, label: "MECO", callout: "Main engine cutoff" },
    { id: "sep", tSec: 160, label: "Stage sep", callout: "Stage separation" },
    { id: "ses", tSec: 168, label: "SES-1", callout: "Second-stage ignition" },
    { id: "fairing", tSec: 200, label: "Fairing", callout: "Fairing separation" },
    { id: "boostback", tSec: 175, label: "Boostback", callout: "Boostback burn" },
    { id: "entry", tSec: touchSec - 70, label: "Entry", callout: "Entry burn" },
    { id: "landing-burn", tSec: landingSec, label: "Landing burn", callout: "Landing burn" },
    { id: "legs", tSec: landingSec + 12, label: "Legs", callout: "Landing legs deploy" },
    { id: "touchdown", tSec: touchSec, label: "Touchdown", callout: touchdown },
    { id: "seco", tSec: 520, label: "SECO", callout: "Second engine cutoff" },
    { id: "orbit", tSec: 545, label: "Orbit", callout: "Payload deployment" },
  ];
}

const FALCON_RTLS: ReplayProfile = {
  id: "falcon-9-rtls",
  label: "Falcon 9 return to launch site",
  accent: "cyan",
  durationSec: 560,
  separationSec: 160,
  boosterEndSec: 470,
  boosterReturn: "pad",
  keyframes: FALCON_ASCENT,
  events: falconEvents("Touchdown on the landing pad", 470, 448),
};

const FALCON_ASDS: ReplayProfile = {
  id: "falcon-9-asds",
  label: "Falcon 9 droneship",
  accent: "cyan",
  durationSec: 560,
  separationSec: 160,
  boosterEndSec: 510,
  boosterReturn: "ship",
  keyframes: FALCON_ASCENT,
  events: falconEvents("Touchdown on the droneship", 510, 486),
};

const FALCON_HEAVY: ReplayProfile = {
  id: "falcon-heavy",
  label: "Falcon Heavy side boosters",
  accent: "cyan",
  durationSec: 580,
  separationSec: 150,
  boosterEndSec: 480,
  boosterReturn: "pad",
  keyframes: [
    { tSec: 0, altKm: 0, speedKmh: 0 },
    { tSec: 65, altKm: 11, speedKmh: 1400 },
    { tSec: 140, altKm: 55, speedKmh: 6200 },
    { tSec: 185, altKm: 90, speedKmh: 10000 },
    { tSec: 260, altKm: 160, speedKmh: 16000 },
    { tSec: 500, altKm: 230, speedKmh: 26000 },
    { tSec: 580, altKm: 260, speedKmh: 28000 },
  ],
  events: [
    { id: "liftoff", tSec: 0, label: "Liftoff", callout: "Liftoff" },
    { id: "max-q", tSec: 65, label: "Max-Q", callout: "Maximum dynamic pressure" },
    { id: "meco", tSec: 148, label: "MECO", callout: "Side booster engine cutoff" },
    { id: "sep", tSec: 150, label: "Stage sep", callout: "Side boosters separate" },
    { id: "ses", tSec: 190, label: "SES-1", callout: "Second-stage ignition" },
    { id: "boostback", tSec: 165, label: "Boostback", callout: "Side booster boostback burn" },
    { id: "entry", tSec: 410, label: "Entry", callout: "Side booster entry burn" },
    { id: "landing-burn", tSec: 458, label: "Landing burn", callout: "Landing burn" },
    { id: "legs", tSec: 468, label: "Legs", callout: "Landing legs deploy" },
    { id: "touchdown", tSec: 480, label: "Touchdown", callout: "Side boosters touch down at the pad" },
    { id: "seco", tSec: 540, label: "SECO", callout: "Second engine cutoff" },
    { id: "orbit", tSec: 565, label: "Orbit", callout: "Payload deployment" },
  ],
};

const STARSHIP_KEYS: ReplayKeyframe[] = [
  { tSec: 0, altKm: 0, speedKmh: 0 },
  { tSec: 60, altKm: 8, speedKmh: 1100 },
  { tSec: 165, altKm: 68, speedKmh: 5600 },
  { tSec: 200, altKm: 95, speedKmh: 9000 },
  { tSec: 480, altKm: 160, speedKmh: 22000 },
  { tSec: 540, altKm: 180, speedKmh: 26500 },
  { tSec: 700, altKm: 110, speedKmh: 24000 },
  { tSec: 800, altKm: 35, speedKmh: 7000 },
  { tSec: 840, altKm: 2, speedKmh: 400 },
  { tSec: 860, altKm: 0, speedKmh: 0 },
];

function starshipDoubleCatch(): ReplayProfile {
  return {
    id: "starship-double-catch",
    label: "Starship double catch",
    accent: "red",
    durationSec: 860,
    separationSec: 168,
    boosterEndSec: 420,
    boosterReturn: "catch",
    keyframes: STARSHIP_KEYS,
    events: [
      { id: "liftoff", tSec: 0, label: "Liftoff", callout: "Liftoff" },
      { id: "max-q", tSec: 62, label: "Max-Q", callout: "Maximum dynamic pressure" },
      { id: "hot-staging", tSec: 165, label: "Hot staging", callout: "Hot staging" },
      { id: "sep", tSec: 168, label: "Stage sep", callout: "Booster separates" },
      { id: "meco", tSec: 170, label: "Booster MECO", callout: "Booster engine cutoff" },
      { id: "boostback", tSec: 185, label: "Boostback", callout: "Booster boostback burn" },
      { id: "catch", tSec: 420, label: "Booster catch", callout: "Booster caught by Pad 2 chopsticks" },
      { id: "seco", tSec: 510, label: "SECO · Orbit", callout: "Ship engine cutoff in orbit" },
      { id: "deploy", tSec: 580, label: "Starlink V3", callout: "Starlink V3 payload deployment" },
      { id: "reentry", tSec: 700, label: "Re-entry", callout: "Ship orbital re-entry plasma" },
      { id: "flip", tSec: 800, label: "Flip", callout: "Ship landing flip maneuver" },
      { id: "landing-burn", tSec: 825, label: "Landing burn", callout: "Ship landing burn" },
      { id: "ship-end", tSec: 855, label: "Ship catch", callout: "Ship caught by Pad 2 chopsticks" },
    ],
  };
}

function starship(catchBooster: boolean): ReplayProfile {
  return {
    id: catchBooster ? "starship-catch" : "starship-splash",
    label: catchBooster ? "Starship booster catch" : "Starship splashdown",
    accent: "red",
    durationSec: 860,
    separationSec: 168,
    boosterEndSec: 420,
    boosterReturn: catchBooster ? "catch" : "splash",
    keyframes: STARSHIP_KEYS,
    events: [
      { id: "liftoff", tSec: 0, label: "Liftoff", callout: "Liftoff" },
      { id: "max-q", tSec: 62, label: "Max-Q", callout: "Maximum dynamic pressure" },
      { id: "hot-staging", tSec: 165, label: "Hot staging", callout: "Hot staging" },
      { id: "sep", tSec: 168, label: "Stage sep", callout: "Booster separates" },
      { id: "meco", tSec: 170, label: "Booster MECO", callout: "Booster engine cutoff" },
      { id: "boostback", tSec: 185, label: "Boostback", callout: "Booster boostback burn" },
      catchBooster
        ? { id: "catch", tSec: 420, label: "Catch", callout: "Booster catch by the tower chopsticks" }
        : { id: "touchdown", tSec: 420, label: "Splash", callout: "Booster splashdown" },
      { id: "coast", tSec: 500, label: "Coast", callout: "Ship coast" },
      { id: "seco", tSec: 540, label: "Cutoff", callout: "Ship engine cutoff" },
      { id: "reentry", tSec: 700, label: "Re-entry", callout: "Re-entry plasma glow" },
      { id: "flip", tSec: 800, label: "Flip", callout: "Flip maneuver" },
      { id: "landing-burn", tSec: 825, label: "Landing burn", callout: "Landing burn" },
      { id: "ship-end", tSec: 855, label: "Splashdown", callout: "Ship splashdown" },
    ],
  };
}

export function replayKind(launch: Pick<LaunchSummary, "name" | "missionDescription" | "vehicle">): ReplayProfileId {
  const family: VehicleFamily = launch.vehicle.family;
  const blob = `${launch.name} ${launch.missionDescription ?? ""}`.toLowerCase();
  if (family === "starship") {
    const flight = /flight\s*(\d+)/i.exec(launch.name);
    const number = flight ? Number(flight[1]) : 0;
    if (blob.includes("double catch") || blob.includes("both stages") || number >= 16) return "starship-double-catch";
    if (blob.includes("catch") || number >= 5) return "starship-catch";
    return "starship-splash";
  }
  if (family === "falcon-heavy") return "falcon-heavy";
  if (blob.includes("rtls") || blob.includes("return to launch site") || blob.includes("landing zone")) return "falcon-9-rtls";
  return "falcon-9-asds";
}

/** Flight Log replay: the standard Starship profile cut to how the flight really ended. */
function starshipFromHint(hint: NonNullable<LaunchSummary["replayHint"]>): ReplayProfile {
  const base = starship(hint.boosterReturn === "catch");
  const end = Math.max(30, Math.min(base.durationSec, hint.endSec));
  const events = base.events
    .filter((event) => event.tSec < end - 4 && event.id !== "ship-end")
    .filter((event) => hint.boosterReturn !== "none" || !["hot-staging", "sep", "meco", "boostback", "touchdown", "catch"].includes(event.id))
    .map((event) =>
      event.id === "touchdown" && hint.boosterReturn === "lost"
        ? { ...event, label: "Booster lost", callout: "Booster lost before a controlled splashdown" }
        : event,
    );
  events.push({ id: "ship-end", tSec: end, label: hint.shipEnd === "catch" ? "Catch" : hint.shipEnd === "splash" ? "Splashdown" : "End", callout: hint.shipEndLabel });
  let keyframes = base.keyframes.filter((frame) => frame.tSec < end);
  if (hint.peakKm != null) {
    const scale = hint.peakKm / Math.max(1, Math.max(...keyframes.map((frame) => frame.altKm)));
    keyframes = keyframes.map((frame) => ({ ...frame, altKm: frame.altKm * Math.min(1, scale) }));
  }
  const last = keyframes[keyframes.length - 1]!;
  const landed = hint.shipEnd !== "lost" && end >= base.durationSec - 1;
  keyframes.push({ tSec: end, altKm: landed ? 0 : hint.peakKm ?? last.altKm, speedKmh: landed ? 0 : last.speedKmh });
  return {
    ...base,
    label: hint.shipEnd === "catch" ? "Starship ship catch" : base.label,
    durationSec: end,
    separationSec: hint.boosterReturn === "none" ? end + 1 : base.separationSec,
    boosterReturn: hint.boosterReturn === "catch" ? "catch" : "splash",
    keyframes,
    events,
  };
}

export function replayProfileFor(launch: Pick<LaunchSummary, "name" | "missionDescription" | "vehicle"> & { replayHint?: LaunchSummary["replayHint"] }): ReplayProfile {
  if (launch.replayHint && launch.vehicle.family === "starship") return starshipFromHint(launch.replayHint);
  const id = replayKind(launch);
  if (id === "falcon-9-rtls") return FALCON_RTLS;
  if (id === "falcon-heavy") return FALCON_HEAVY;
  if (id === "starship-double-catch") return starshipDoubleCatch();
  if (id === "starship-catch") return starship(true);
  if (id === "starship-splash") return starship(false);
  return FALCON_ASDS;
}

export function replayCaption(launch: Pick<LaunchSummary, "status">): "Preview flight path" | "Replay" {
  return isFinished(launch as LaunchSummary) ? "Replay" : "Preview flight path";
}

function smooth(t: number) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

export function sampleReplay(profile: ReplayProfile, tSec: number): ReplaySample {
  const t = Math.min(profile.durationSec, Math.max(0, tSec));
  const frames = profile.keyframes;
  let index = 1;
  while (index < frames.length && frames[index]!.tSec < t) index += 1;
  const left = frames[Math.max(0, index - 1)]!;
  const right = frames[Math.min(frames.length - 1, index)]!;
  const span = Math.max(1e-6, right.tSec - left.tSec);
  const blend = smooth((t - left.tSec) / span);
  const altKm = left.altKm + (right.altKm - left.altKm) * blend;
  const speedKmh = left.speedKmh + (right.speedKmh - left.speedKmh) * blend;
  const event = [...profile.events].reverse().find((item) => t >= item.tSec && t - item.tSec < 8) ?? null;
  const passed = (id: string) => profile.events.some((item) => item.id === id && t >= item.tSec);
  const flameIds = ["boostback", "entry", "landing-burn"];
  const boosterFlame = profile.events.some((item) => flameIds.includes(item.id) && t >= item.tSec && t - item.tSec < 28);
  return {
    tSec: t,
    altKm,
    speedKmh,
    speedMs: speedKmh / 3.6,
    event,
    flash: event ? t - event.tSec < 1.6 : false,
    separated: t >= profile.separationSec,
    legs: passed("legs"),
    boosterFlame,
    reentry: passed("reentry") && !passed("ship-end"),
    flip: passed("flip") && !passed("ship-end"),
    caught: passed("catch"),
  };
}

export function formatReplayClock(tSec: number): string {
  const whole = Math.max(0, Math.floor(tSec));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const seconds = whole % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return `T+${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

export function trackPointAt(points: TrackPoint[], tSec: number): { lat: number; lon: number; altKm: number } {
  if (!points.length) return { lat: 0, lon: 0, altKm: 0 };
  const first = points[0]!;
  const last = points[points.length - 1]!;
  if (tSec <= first.tSec) return { lat: first.lat, lon: first.lon, altKm: first.altKm };
  if (tSec >= last.tSec) return { lat: last.lat, lon: last.lon, altKm: last.altKm };
  let index = 1;
  while (index < points.length && points[index]!.tSec < tSec) index += 1;
  const left = points[index - 1]!;
  const right = points[index]!;
  const span = Math.max(1e-6, right.tSec - left.tSec);
  const blend = (tSec - left.tSec) / span;
  return {
    lat: left.lat + (right.lat - left.lat) * blend,
    lon: left.lon + (right.lon - left.lon) * blend,
    altKm: left.altKm + (right.altKm - left.altKm) * blend,
  };
}

/** Where the booster is between separation and landing. 0 = just separated, 1 = down. */
export function boosterProgress(profile: ReplayProfile, tSec: number): number {
  if (tSec <= profile.separationSec) return 0;
  const span = Math.max(1, profile.boosterEndSec - profile.separationSec);
  return Math.min(1, (tSec - profile.separationSec) / span);
}
