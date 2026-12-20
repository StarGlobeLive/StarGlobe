import { wrapLon } from "./math";
import type { HubLink } from "./starship-hub";
import type { LaunchSummary, TrackPoint } from "./types";

/**
 * Flight Log: every integrated Starship flight test, with a replayable approximate ground track.
 *
 * Facts (dates, vehicles, results, key moments) were checked on 13 Dec 2026 against
 * Wikipedia "List of Starship launches" and the SpaceX mission pages; Flight 14/15 orbit figures
 * (262 x 275 km and 276 x 278 km, 30.5 deg inclination) come from satellite-tracking reports
 * (NASASpaceflight / NSS coverage). Ground tracks are ILLUSTRATIVE: built from a simple orbit model
 * through the published end points, not from SpaceX trajectory data.
 */

export type StageResult = "caught" | "splashdown" | "catch-aborted" | "lost" | "precluded";

export interface KeyMoment {
  /** Time after liftoff, "T+mm:ss" style, when published; otherwise null. */
  t: string | null;
  label: string;
  /** "good" (achieved), "bad" (failure), or "info". */
  tone: "good" | "bad" | "info";
}

export interface FlightLogEntry {
  flightNumber: number;
  /** UTC launch time. */
  date: string;
  booster: string;
  ship: string;
  block: 1 | 2 | 3;
  pad: "Pad 1" | "Pad 2";
  payload: string;
  /** Launch outcome as listed by Wikipedia "List of Starship launches". */
  launchOutcome: "Success" | "Failure";
  boosterResult: StageResult;
  boosterNote: string;
  shipResult: StageResult;
  shipNote: string;
  /** How far the flight got, in plain words. */
  reached: string;
  keyMoments: KeyMoment[];
  summary: string;
  replay: FlightReplaySpec;
  sources: HubLink[];
}

/** Inputs for the illustrative track. Times are real seconds after liftoff. */
export interface FlightReplaySpec {
  kind: "suborbital" | "orbital";
  /** Real time the ship's flight ended (loss, splashdown or catch). */
  endSec: number;
  /** Real time of ship engine cutoff and of atmospheric entry (nominal anchors for the replay clock). */
  secoSec: number;
  entrySec: number;
  /** Ship stays attached to the booster (Flight 1). */
  noSeparation?: boolean;
  /** Peak altitude of a short flight, km. */
  peakKm?: number;
  /** Orbital flights: inclination and where the ship came down. */
  inclinationDeg?: number;
  landing?: { lat: number; lon: number; label: string };
}

export interface ReplayHint {
  /** End of the ship's replay, replay-clock seconds (the nominal replay runs 0..860 s). */
  endSec: number;
  boosterReturn: "catch" | "splash" | "lost" | "none";
  shipEnd: "splash" | "catch" | "lost";
  shipEndLabel: string;
  peakKm?: number;
}

const WIKI: HubLink = { label: "Wikipedia: List of Starship launches", url: "https://en.wikipedia.org/wiki/List_of_Starship_launches" };
const sx = (n: number): HubLink => ({ label: "SpaceX Flight " + n + " page", url: "https://www.spacex.com/launches/" + (n === 1 ? "starship-flight-test" : "starship-flight-" + n) + "/" });
const NSF: HubLink = { label: "NASASpaceflight", url: "https://www.nasaspaceflight.com/" };

const SUB = (endSec = 3990, more: Partial<FlightReplaySpec> = {}): FlightReplaySpec => ({ kind: "suborbital", endSec, secoSec: 537, entrySec: 2850, ...more });

export const STARBASE_PAD = { lat: 25.997, lon: -97.157 };

export const flightLog: FlightLogEntry[] = [
  {
    flightNumber: 1, date: "2023-04-20T13:33:09Z", booster: "B7", ship: "S24", block: 1, pad: "Pad 1", payload: "None",
    launchOutcome: "Failure", boosterResult: "lost", boosterNote: "Several engines out; the stack spun out and was destroyed by the flight termination system.",
    shipResult: "precluded", shipNote: "Never separated; destroyed with the booster.",
    reached: "About 39 km altitude, about 4 minutes of flight",
    keyMoments: [
      { t: "T+0:00", label: "First liftoff of the full stack (several Raptors already out)", tone: "info" },
      { t: null, label: "Loss of thrust-vector control; the stack tumbled before stage separation", tone: "bad" },
      { t: null, label: "Flight termination commanded; vehicle broke up over the Gulf", tone: "bad" },
      { t: null, label: "Pad heavily damaged, leading to the water-cooled steel deflector", tone: "info" },
    ],
    summary: "The first integrated launch cleared the pad, SpaceX's main goal, but engines failed during ascent, the stack never separated and it was terminated over the Gulf of Mexico.",
    replay: SUB(240, { noSeparation: true, peakKm: 39 }),
    sources: [WIKI, sx(1)],
  },
  {
    flightNumber: 2, date: "2023-11-18T13:02:50Z", booster: "B9", ship: "S25", block: 1, pad: "Pad 1", payload: "None",
    launchOutcome: "Failure", boosterResult: "lost", boosterNote: "Broke up during the boostback burn.",
    shipResult: "lost", shipNote: "Lost near the end of its burn after a propellant vent led to a fire; flight termination system.",
    reached: "Space (about 150 km), just short of engine cutoff",
    keyMoments: [
      { t: null, label: "All 33 booster Raptors ran the full ascent burn", tone: "good" },
      { t: null, label: "First hot-staging separation", tone: "good" },
      { t: null, label: "Booster lost during boostback", tone: "bad" },
      { t: null, label: "Ship lost near the end of its burn (fire, loss of comms, FTS)", tone: "bad" },
    ],
    summary: "Introduced hot staging and the pad's water deluge. Both stages got through separation; the booster broke up during boostback and the ship was lost shortly before engine cutoff.",
    replay: SUB(480),
    sources: [WIKI, sx(2)],
  },
  {
    flightNumber: 3, date: "2024-03-14T13:25:00Z", booster: "B10", ship: "S28", block: 1, pad: "Pad 1", payload: "None (payload-door and propellant-transfer demos)",
    launchOutcome: "Success", boosterResult: "lost", boosterNote: "Only three engines lit for the landing burn; lost a few hundred metres above the Gulf.",
    shipResult: "lost", shipNote: "Rolled out of control and lost during re-entry over the Indian Ocean.",
    reached: "Planned coast trajectory, lost during re-entry",
    keyMoments: [
      { t: null, label: "First full-duration ship ascent burn", tone: "good" },
      { t: null, label: "Payload-door test and in-flight propellant-transfer demo", tone: "good" },
      { t: null, label: "Planned in-space Raptor relight skipped", tone: "info" },
      { t: null, label: "Ship lost during re-entry", tone: "bad" },
    ],
    summary: "The ship reached its planned trajectory and ran its in-space tests, then lost attitude control and broke up during re-entry. The booster was lost during its landing burn.",
    replay: SUB(2950),
    sources: [WIKI, sx(3)],
  },
  {
    flightNumber: 4, date: "2024-06-06T12:50:00Z", booster: "B11", ship: "S29", block: 1, pad: "Pad 1", payload: "None",
    launchOutcome: "Success", boosterResult: "splashdown", boosterNote: "Controlled soft splashdown in the Gulf of Mexico (on a 'virtual tower').",
    shipResult: "splashdown", shipNote: "Controlled splashdown in the Indian Ocean despite severe forward-flap damage.",
    reached: "Full flight to a soft Indian Ocean splashdown",
    keyMoments: [
      { t: null, label: "One booster Raptor lost shortly after liftoff", tone: "info" },
      { t: null, label: "First soft booster splashdown", tone: "good" },
      { t: null, label: "Ship survived re-entry with a badly burned flap", tone: "good" },
      { t: null, label: "First ship landing burn and splashdown", tone: "good" },
    ],
    summary: "Both stages came down under control for the first time; the ship's landing burn put it in the water about 6 km from the target point.",
    replay: SUB(),
    sources: [WIKI, sx(4)],
  },
  {
    flightNumber: 5, date: "2024-10-13T12:25:00Z", booster: "B12", ship: "S30", block: 1, pad: "Pad 1", payload: "None",
    launchOutcome: "Success", boosterResult: "caught", boosterNote: "Returned to the launch site and was caught by the tower's chopstick arms.",
    shipResult: "splashdown", shipNote: "Precise splashdown on target in the Indian Ocean.",
    reached: "Full flight; booster caught, ship on target",
    keyMoments: [
      { t: null, label: "First flight with no engine failures", tone: "good" },
      { t: null, label: "First Super Heavy catch by the tower", tone: "good" },
      { t: null, label: "Ship re-entry and landing flip", tone: "good" },
      { t: "T+1:05:40", label: "Ship splashdown on target", tone: "good" },
    ],
    summary: "Booster 12 flew back to Starbase and was caught by Mechazilla on the first try; Ship 30 flew a precise re-entry to its Indian Ocean target.",
    replay: SUB(3940),
    sources: [WIKI, sx(5)],
  },
  {
    flightNumber: 6, date: "2024-11-19T22:00:00Z", booster: "B13", ship: "S31", block: 1, pad: "Pad 1", payload: "Plush banana (zero-g indicator)",
    launchOutcome: "Success", boosterResult: "catch-aborted", boosterNote: "Catch called off after tower health checks; soft splashdown in the Gulf.",
    shipResult: "splashdown", shipNote: "Controlled splashdown in the Indian Ocean, the first in daylight.",
    reached: "Full flight; in-space Raptor relight",
    keyMoments: [
      { t: null, label: "Booster catch aborted, diverted to the Gulf", tone: "info" },
      { t: null, label: "First in-space Raptor relight", tone: "good" },
      { t: null, label: "Steeper re-entry with tiles deliberately removed", tone: "info" },
      { t: null, label: "First daylight ship splashdown", tone: "good" },
    ],
    summary: "Last Block 1 ship. The booster skipped its catch and splashed down; the ship relit a Raptor in space and splashed down in the Indian Ocean.",
    replay: SUB(),
    sources: [WIKI, sx(6)],
  },
  {
    flightNumber: 7, date: "2025-01-16T22:37:00Z", booster: "B14", ship: "S33", block: 2, pad: "Pad 1", payload: "10 Starlink simulators",
    launchOutcome: "Failure", boosterResult: "caught", boosterNote: "Caught by the tower.",
    shipResult: "lost", shipNote: "Propellant leak and fire in the aft section; lost about 8.5 minutes in, debris over the Caribbean.",
    reached: "Most of the ascent burn (about 8.5 minutes)",
    keyMoments: [
      { t: null, label: "First Block 2 ship", tone: "info" },
      { t: null, label: "Second booster catch (Booster 14)", tone: "good" },
      { t: null, label: "Ship engines shut down early, telemetry lost", tone: "bad" },
    ],
    summary: "Booster 14 was caught. A propellant leak larger than the ship could handle caused engine shutdowns and the loss of Ship 33 during its ascent burn.",
    replay: SUB(510),
    sources: [WIKI, sx(7)],
  },
  {
    flightNumber: 8, date: "2025-03-06T23:30:00Z", booster: "B15", ship: "S34", block: 2, pad: "Pad 1", payload: "4 Starlink simulators",
    launchOutcome: "Failure", boosterResult: "caught", boosterNote: "Caught by the tower despite engines that failed to relight for boostback.",
    shipResult: "lost", shipNote: "Several Raptors lost late in the ascent burn; lost about 9.5 minutes in.",
    reached: "Most of the ascent burn (about 9.5 minutes)",
    keyMoments: [
      { t: null, label: "Third booster catch (Booster 15)", tone: "good" },
      { t: null, label: "Energetic event in the ship's aft section", tone: "bad" },
      { t: null, label: "Ship lost control and telemetry", tone: "bad" },
    ],
    summary: "A repeat of Flight 7's result: the booster was caught, the ship was lost near the end of its burn.",
    replay: SUB(560),
    sources: [WIKI, sx(8)],
  },
  {
    flightNumber: 9, date: "2025-05-27T23:36:28Z", booster: "B14-2", ship: "S35", block: 2, pad: "Pad 1", payload: "8 Starlink simulators (not deployed)",
    launchOutcome: "Failure", boosterResult: "lost", boosterNote: "First reflown booster; lost at the start of its landing burn over the Gulf.",
    shipResult: "lost", shipNote: "Payload door failed to open; leaks caused loss of attitude control; broke up during re-entry.",
    reached: "Engine cutoff and coast; lost on re-entry",
    keyMoments: [
      { t: null, label: "First reuse of a Super Heavy (Booster 14)", tone: "good" },
      { t: null, label: "Ship reached engine cutoff", tone: "good" },
      { t: null, label: "Payload door stuck; simulators not deployed", tone: "bad" },
      { t: null, label: "Fuel leak, loss of control, broke up on re-entry", tone: "bad" },
    ],
    summary: "Booster 14 flew again but was lost at landing-burn start. Ship 35 made it to engine cutoff for the first time on Block 2, then leaks cost it attitude control.",
    replay: SUB(2900),
    sources: [WIKI, sx(9)],
  },
  {
    flightNumber: 10, date: "2025-08-26T23:30:00Z", booster: "B16", ship: "S37", block: 2, pad: "Pad 1", payload: "8 Starlink simulators",
    launchOutcome: "Success", boosterResult: "splashdown", boosterNote: "Planned engine-out landing test, splashdown in the Gulf.",
    shipResult: "splashdown", shipNote: "Controlled splashdown within a few metres of its Indian Ocean target despite engine-bay damage.",
    reached: "Full flight; every major objective met",
    keyMoments: [
      { t: "T+2:38", label: "Hot staging", tone: "info" },
      { t: "T+8:57", label: "Ship engine cutoff", tone: "good" },
      { t: "T+18:27", label: "First payload deployment (8 Starlink simulators)", tone: "good" },
      { t: "T+37:48", label: "In-space Raptor relight", tone: "good" },
      { t: "T+1:06:30", label: "Ship splashdown", tone: "good" },
    ],
    summary: "After three ship losses, Flight 10 hit every objective: payload deployment, a Raptor relight and a precise splashdown.",
    replay: SUB(3990, { secoSec: 537, entrySec: 2849 }),
    sources: [WIKI, sx(10)],
  },
  {
    flightNumber: 11, date: "2025-10-13T23:23:00Z", booster: "B15-2", ship: "S38", block: 2, pad: "Pad 1", payload: "8 Starlink simulators",
    launchOutcome: "Success", boosterResult: "splashdown", boosterNote: "Reflown Booster 15 flew the V3-style landing burn and splashed down off Texas.",
    shipResult: "splashdown", shipNote: "Landed on target in the Indian Ocean.",
    reached: "Full flight; last V2 flight and last launch from Pad 1",
    keyMoments: [
      { t: "T+8:58", label: "Ship engine cutoff", tone: "good" },
      { t: "T+18:28", label: "8 Starlink simulators deployed", tone: "good" },
      { t: "T+37:49", label: "In-space Raptor relight", tone: "good" },
      { t: "T+1:06:25", label: "Ship splashdown", tone: "good" },
    ],
    summary: "The final Block 2 flight and the last from the original pad. Booster 15 flew for the second time with 24 reused engines.",
    replay: SUB(3985, { entrySec: 2863 }),
    sources: [WIKI, sx(11)],
  },
  {
    flightNumber: 12, date: "2026-05-22T22:30:00Z", booster: "B19", ship: "S39", block: 3, pad: "Pad 2", payload: "20 Starlink simulators + 2 modified Starlink V3",
    launchOutcome: "Success", boosterResult: "lost", boosterNote: "Only 20 of 33 engines relit for boostback and one for landing; hit the Gulf at high speed.",
    shipResult: "splashdown", shipNote: "Lost one Raptor Vacuum but reached cutoff, deployed all payloads and splashed down in the Indian Ocean.",
    reached: "Full ship flight; booster lost",
    keyMoments: [
      { t: "T+0:00", label: "First V3 Starship, first Raptor 3 and first launch from Pad 2", tone: "info" },
      { t: "T+8:11", label: "Ship engine cutoff despite an engine out", tone: "good" },
      { t: "T+17:37", label: "Payload deployment (22 satellites)", tone: "good" },
      { t: null, label: "In-space relight skipped", tone: "info" },
      { t: "T+1:05:26", label: "Ship splashdown", tone: "good" },
    ],
    summary: "Block 3 debut. The ship completed its mission on engine-out capability; two functional Starlinks photographed it in space. The booster could not relight enough engines.",
    replay: SUB(3926, { secoSec: 491, entrySec: 2867 }),
    sources: [WIKI, sx(12)],
  },
  {
    flightNumber: 13, date: "2026-07-24T22:51:00Z", booster: "B20", ship: "S40", block: 3, pad: "Pad 2", payload: "20 Starlink V3",
    launchOutcome: "Success", boosterResult: "lost", boosterNote: "Lit 10 of 13 landing engines, lost more, and hit the water at high speed.",
    shipResult: "splashdown", shipNote: "Soft splashdown and tip-over that the ship survived; later shipped back to Starbase.",
    reached: "Full ship flight; first Starlink V3 deployment",
    keyMoments: [
      { t: "T+8:05", label: "Ship engine cutoff", tone: "good" },
      { t: "T+16:40", label: "First Starlink V3 satellites deployed (20)", tone: "good" },
      { t: "T+38:58", label: "In-space Raptor relight", tone: "good" },
      { t: "T+1:05:21", label: "Ship splashdown, survived tipping over", tone: "good" },
    ],
    summary: "First real Starlink V3 satellites (on a re-entering trajectory, as planned). Ship 40 survived in the water, was towed to Christmas Island and shipped back to Texas.",
    replay: SUB(3921, { secoSec: 485, entrySec: 2850 }),
    sources: [WIKI, sx(13)],
  },
  {
    flightNumber: 14, date: "2026-09-28T12:48:59Z", booster: "B21", ship: "S41", block: 3, pad: "Pad 2", payload: "26 Starlink V3",
    launchOutcome: "Success", boosterResult: "splashdown", boosterNote: "Controlled splashdown in the Gulf.",
    shipResult: "splashdown", shipNote: "Controlled splashdown in the Pacific north of Hawaii after just under two orbits.",
    reached: "Orbit (about 262 x 275 km, 30.5 deg)",
    keyMoments: [
      { t: "T+25:17", label: "Orbital insertion burn: first Starship in orbit", tone: "good" },
      { t: "T+34:07", label: "26 Starlink V3 satellites deployed", tone: "good" },
      { t: "T+8:52:37", label: "First deorbit burn", tone: "good" },
      { t: "T+9:50:30", label: "Splashdown in the Pacific", tone: "good" },
    ],
    summary: "Starship's first orbital mission and first operational payload. One Raptor Vacuum shut down early, but the ship made orbit; the planned six-orbit mission was cut to just under two.",
    replay: { kind: "orbital", endSec: 35430, secoSec: 491, entrySec: 34136, inclinationDeg: 30.5, landing: { lat: 25, lon: -157.5, label: "Pacific, north of Hawaii (approximate)" } },
    sources: [WIKI, sx(14), NSF],
  },
  {
    flightNumber: 15, date: "2026-11-13T22:47:36Z", booster: "B22", ship: "S42", block: 3, pad: "Pad 2", payload: "26 Starlink V3",
    launchOutcome: "Success", boosterResult: "catch-aborted", boosterNote: "Boostback cut short on low propellant; diverted to an offshore Gulf splashdown.",
    shipResult: "caught", shipNote: "Returned from orbit after about 22.5 hours and was caught by the Pad 2 tower.",
    reached: "Orbit (about 276 x 278 km, 30.5 deg), back to Starbase",
    keyMoments: [
      { t: "T+26:10", label: "Orbital insertion burn", tone: "good" },
      { t: "T+35:01", label: "26 Starlink V3 satellites deployed", tone: "good" },
      { t: "T+21:35:57", label: "Deorbit burn", tone: "good" },
      { t: "T+22:32:34", label: "First ship caught by the tower", tone: "good" },
    ],
    summary: "The longest Starship flight so far, about 14 orbits. Ship 42 became the first upper stage caught by the tower; the booster could not attempt its catch.",
    replay: { kind: "orbital", endSec: 81154, secoSec: 489, entrySec: 79846, inclinationDeg: 30.5, landing: { lat: STARBASE_PAD.lat, lon: STARBASE_PAD.lon, label: "Starbase Pad 2 tower" } },
    sources: [WIKI, sx(15), NSF],
  },
];

/**
 * Launch Library lists Flight 2 as a "Partial Failure" while the flight log (Wikipedia, per-stage results: booster
 * lost in boostback, ship lost before engine cutoff) calls it a failure. The flight log wins everywhere so the hub,
 * registry and log agree.
 */
export function reconcileStarshipStatus<T extends { abbrev: string; name: string }>(flightNumber: number, status: T): T {
  const entry = flightLog.find((flight) => flight.flightNumber === flightNumber);
  if (!entry || status.abbrev === entry.launchOutcome) return status;
  if (entry.launchOutcome === "Failure" && status.abbrev === "Partial Failure") return { ...status, abbrev: "Failure", name: "Launch Failure" };
  return status;
}

/** The next flight, as listed on Wikipedia on 13 Dec 2026 (no-earlier-than date). */
export const nextFlightNote = {
  flightNumber: 16,
  net: "2026-12-20",
  booster: "B23",
  ship: "S43",
  note: "Go for 20 Dec 2026 at 21:01:29 UTC from Starbase Pad 2: Starlink 31-3 (24 Starlink V3), attempting the first-ever full double catch of both Booster 23 and Ship 43 on a 22.5-hour / 14+ orbit mission.",
  source: WIKI,
};

export const flightLogSources: HubLink[] = [WIKI, { label: "SpaceX launches", url: "https://www.spacex.com/launches/" }, NSF];

// ---------- Illustrative ground track ----------

const DEG = Math.PI / 180;
const EARTH_ROT = 7.2921159e-5;
const PERIOD = 88.5 * 60;
/** Replay clock anchors (replay seconds) for liftoff, ship cutoff, entry and the end of a full flight. */
const R_SECO = 540;
const R_ENTRY = 700;
const R_END = 860;

/** Real seconds after liftoff -> replay-clock seconds (the long coast is compressed). */
export function realToReplay(spec: FlightReplaySpec, real: number): number {
  const fullEnd = spec.kind === "orbital" ? spec.endSec : 3990;
  if (real <= spec.secoSec) return (real / spec.secoSec) * R_SECO;
  if (real <= spec.entrySec) return R_SECO + ((real - spec.secoSec) / Math.max(1, spec.entrySec - spec.secoSec)) * (R_ENTRY - R_SECO);
  return Math.min(R_END, R_ENTRY + ((real - spec.entrySec) / Math.max(1, fullEnd - spec.entrySec)) * (R_END - R_ENTRY));
}

/** Angle flown along the orbit plane, with a slow start (ascent) and a slow finish (re-entry). */
function effective(spec: FlightReplaySpec, t: number): number {
  const ramp = spec.secoSec;
  if (t <= ramp) return (t * t) / (2 * ramp);
  if (t <= spec.entrySec) return t - ramp / 2;
  return spec.entrySec - ramp / 2 + (t - spec.entrySec) * 0.5;
}

function orbitPoint(lat0: number, lon0: number, inclDeg: number, angle: number, t: number, ascending: boolean) {
  const inc = inclDeg * DEG;
  let u0 = Math.asin(Math.max(-1, Math.min(1, Math.sin(lat0 * DEG) / Math.sin(inc))));
  if (!ascending) u0 = Math.PI - u0;
  const node = Math.atan2(Math.cos(inc) * Math.sin(u0), Math.cos(u0));
  const u = u0 + angle;
  const lat = Math.asin(Math.max(-1, Math.min(1, Math.sin(inc) * Math.sin(u)))) / DEG;
  const lon = wrapLon((lon0 * DEG - node + Math.atan2(Math.cos(inc) * Math.sin(u), Math.cos(u)) - EARTH_ROT * t) / DEG);
  return { lat, lon };
}

/** Ship ground track for a logged flight; tSec is on the replay clock (0..860 s). */
export function flightLogTrack(entry: FlightLogEntry): TrackPoint[] {
  const spec = entry.replay;
  const pad = STARBASE_PAD;
  const points: TrackPoint[] = [];
  const omega = (2 * Math.PI) / PERIOD;
  if (spec.kind === "suborbital") {
    // Due east from Starbase (about 26 deg inclination), descending toward the Indian Ocean.
    const incl = 26.6;
    const steps = Math.max(12, Math.min(120, Math.round(spec.endSec / 30)));
    for (let k = 0; k <= steps; k += 1) {
      const t = (spec.endSec * k) / steps;
      const angle = spec.noSeparation ? (t / spec.endSec) * 0.006 : effective(spec, t) * omega;
      const p = orbitPoint(pad.lat, pad.lon, incl, angle, t, false);
      points.push({ lat: p.lat, lon: p.lon, altKm: 0, tSec: Math.round(realToReplay(spec, t) * 10) / 10 });
    }
    // A ship lost in flight ends up in the air, not on the water.
    if (entry.shipResult === "lost" || entry.shipResult === "precluded") points[points.length - 1]!.altKm = spec.peakKm ?? 80;
    return points;
  }
  // Orbital: first revolution forward from the pad, then the final approach traced back from the landing point.
  const incl = spec.inclinationDeg ?? 30;
  const land = spec.landing ?? pad;
  const firstRev = Math.min(PERIOD, spec.entrySec);
  for (let k = 0; k <= 70; k += 1) {
    const t = (firstRev * k) / 70;
    const p = orbitPoint(pad.lat, pad.lon, incl, effective(spec, t) * omega, t, false);
    points.push({ lat: p.lat, lon: p.lon, altKm: 0, tSec: realToReplay(spec, t) });
  }
  const tail = Math.min(PERIOD * 0.8, spec.endSec - firstRev - 600);
  const tailStart = spec.endSec - tail;
  // The descent reaches the landing site heading east, before its highest latitude (ascending).
  const endAngle = effective(spec, spec.endSec);
  const tailPoints: TrackPoint[] = [];
  for (let k = 0; k <= 70; k += 1) {
    const t = tailStart + (tail * k) / 70;
    const back = (endAngle - effective(spec, t)) * omega;
    const p = orbitPoint(land.lat, land.lon, incl, -back, -(spec.endSec - t), true);
    tailPoints.push({ lat: p.lat, lon: p.lon, altKm: 0, tSec: realToReplay(spec, t) });
  }
  // Bridge the omitted orbits with a short interpolation so the line stays continuous.
  const a = points[points.length - 1]!;
  const b = tailPoints[0]!;
  let dLon = wrapLon(b.lon - a.lon);
  if (dLon < 0) dLon += 360;
  for (let k = 1; k < 24; k += 1) {
    const f = k / 24;
    points.push({ lat: a.lat + (b.lat - a.lat) * f, lon: wrapLon(a.lon + dLon * f), altKm: 0, tSec: a.tSec + (b.tSec - a.tSec) * f });
  }
  return points.concat(tailPoints).map((p) => ({ ...p, tSec: Math.round(p.tSec * 10) / 10 }));
}

export function flightLogHint(entry: FlightLogEntry): ReplayHint {
  const spec = entry.replay;
  const boosterReturn: ReplayHint["boosterReturn"] = spec.noSeparation
    ? "none"
    : entry.boosterResult === "caught"
      ? "catch"
      : entry.boosterResult === "lost"
        ? "lost"
        : "splash";
  const shipEnd: ReplayHint["shipEnd"] = entry.shipResult === "caught" ? "catch" : entry.shipResult === "splashdown" ? "splash" : "lost";
  const shipEndLabel =
    shipEnd === "catch" ? "Ship caught by the tower" : shipEnd === "splash" ? (spec.landing ? "Splashdown: " + spec.landing.label : "Ship splashdown") : spec.noSeparation ? "Flight terminated" : "Ship lost";
  return { endSec: Math.round(realToReplay(spec, spec.endSec)), boosterReturn, shipEnd, shipEndLabel, peakKm: spec.peakKm };
}

const BLOCK_NAME = { 1: "Block 1", 2: "Block 2", 3: "Block 3" } as const;

/** A LaunchSummary the globe can replay: carries its own track and replay hint. */
export function flightLogLaunch(entry: FlightLogEntry): LaunchSummary {
  return {
    id: "flight-log-" + entry.flightNumber,
    slug: "starship-flight-" + entry.flightNumber,
    name: "Starship | Flight " + entry.flightNumber,
    missionName: "Flight " + entry.flightNumber,
    missionDescription: entry.summary,
    missionType: "Test Flight",
    orbit: entry.replay.kind === "orbital" ? "Low Earth Orbit" : "Transatmospheric",
    orbitAbbrev: entry.replay.kind === "orbital" ? "LEO" : "SUB",
    status: entry.launchOutcome === "Success" ? { id: 3, name: "Launch Successful", abbrev: "Success" } : { id: 4, name: "Launch Failure", abbrev: "Failure" },
    net: entry.date,
    netPrecision: "SEC",
    windowStart: entry.date,
    windowEnd: entry.date,
    probability: null,
    webcastLive: false,
    image: null,
    infographic: null,
    hashtag: null,
    provider: "SpaceX",
    customers: ["SpaceX"],
    vehicle: { configId: null, name: "Starship", fullName: "Starship " + BLOCK_NAME[entry.block], family: "starship", variant: BLOCK_NAME[entry.block] },
    pad: {
      id: entry.pad === "Pad 1" ? -1 : -2,
      name: entry.pad === "Pad 1" ? "Orbital Launch Pad 1" : "Orbital Launch Pad 2",
      locationName: "Starbase, Texas, USA",
      countryCode: "USA",
      latitude: STARBASE_PAD.lat,
      longitude: STARBASE_PAD.lon,
      description: null,
      mapImage: null,
      wikiUrl: null,
      infoUrl: null,
      totalLaunchCount: null,
    },
    prototype: false,
    dragon: false,
    customTrack: flightLogTrack(entry),
    replayHint: flightLogHint(entry),
  };
}

export const STAGE_RESULT_LABEL: Record<StageResult, string> = {
  caught: "Caught",
  splashdown: "Splashdown",
  "catch-aborted": "Catch aborted",
  lost: "Lost",
  precluded: "Not separated",
};
