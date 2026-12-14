import hub from "../snapshot/starship-hub.json";
import { reconcileStarshipStatus } from "./flight-log";

/** Photo with its free licence (Wikimedia Commons). `src`/`thumb` are paths on the StarGlobe website. */
export interface HubImage {
  src: string;
  thumb: string;
  width: number;
  height: number;
  title: string;
  credit: string;
  license: string;
  licenseUrl: string | null;
  sourceUrl: string | null;
}

export interface HubLink {
  label: string;
  url: string;
}

export type HubOutcome = "success" | "partial" | "failure";

/** One integrated Starship flight test, built by scripts/build-starship-hub.py from SpaceX + Launch Library 2. */
export interface HubFlight {
  flightNumber: number;
  name: string;
  llName: string;
  slug: string;
  net: string;
  booster: string | null;
  ship: string | null;
  pad: string;
  site: string;
  status: string;
  outcome: HubOutcome;
  outcomeNote: string;
  objectives: string[];
  firsts: string[];
  boosterFate: string;
  shipFate: string;
  /** SpaceX's own post-flight narrative, paragraph by paragraph. */
  summary: string[];
  /** SpaceX's published flight timeline (hh:mm:ss after liftoff); only on newer mission pages. */
  timeline: { t: string; event: string }[];
  webcasts: HubLink[];
  images: HubImage[];
  sources: HubLink[];
}

export interface StarshipHub {
  generatedAt: string;
  flights: HubFlight[];
  gallery: HubImage[];
  imageCount: number;
}

const rawHub = hub as StarshipHub;
/** Hub outcomes follow the flight log's per-stage verdict (e.g. Flight 2 is a failure, not "partial"). */
export const starshipHub: StarshipHub = {
  ...rawHub,
  flights: rawHub.flights.map((flight) => {
    const fixed = reconcileStarshipStatus(flight.flightNumber, { abbrev: flight.status, name: flight.status });
    if (fixed.abbrev === flight.status) return flight;
    return { ...flight, status: fixed.abbrev, outcome: fixed.abbrev === "Failure" ? "failure" : flight.outcome };
  }),
};

export function hubScore(flights: HubFlight[] = starshipHub.flights) {
  const score = { flights: flights.length, success: 0, partial: 0, failure: 0 };
  for (const flight of flights) score[flight.outcome] += 1;
  return score;
}

export const OUTCOME_LABEL: Record<HubOutcome, string> = { success: "Success", partial: "Partial", failure: "Failure" };

/** Make a hub image path absolute (the app loads photos from the website). */
export function hubImageUrl(path: string, base = "https://star-globe.vercel.app") {
  return /^https?:/.test(path) ? path : `${base.replace(/\/$/, "")}${path}`;
}

export type MilestoneKind = "hop" | "test" | "license" | "flight" | "catch" | "pad" | "vehicle";

export interface Milestone {
  date: string;
  /** "day" or "month" when only the month is certain. */
  precision: "day" | "month";
  title: string;
  detail: string;
  kind: MilestoneKind;
  source: HubLink;
}

const WIKI_STARSHIP: HubLink = { label: "Wikipedia: SpaceX Starship", url: "https://en.wikipedia.org/wiki/SpaceX_Starship" };
const FAA: HubLink = { label: "FAA: SpaceX Starship", url: "https://www.faa.gov/space/stakeholder_engagement/spacex_starship" };
const sx = (n: number): HubLink => ({ label: "SpaceX mission page", url: `https://www.spacex.com/launches/${n === 1 ? "starship-flight-test" : `starship-flight-${n}`}/` });

/** Development steps and key events, oldest first. Only well-documented dates are listed. */
export const starshipMilestones: Milestone[] = [
  { date: "2019-07-25", precision: "day", kind: "hop", title: "Starhopper first free hop", detail: "A single Raptor lifted the 'Starhopper' test vehicle about 20 m at Boca Chica.", source: WIKI_STARSHIP },
  { date: "2019-08-27", precision: "day", kind: "hop", title: "Starhopper 150 m hop", detail: "Final Starhopper flight: up to ~150 m and a landing on a nearby pad.", source: WIKI_STARSHIP },
  { date: "2020-08-04", precision: "day", kind: "hop", title: "SN5 150 m hop", detail: "First full-diameter stainless-steel Starship prototype to fly.", source: WIKI_STARSHIP },
  { date: "2020-09-03", precision: "day", kind: "hop", title: "SN6 150 m hop", detail: "Repeat of the SN5 hop with a second prototype.", source: WIKI_STARSHIP },
  { date: "2020-12-09", precision: "day", kind: "hop", title: "SN8 high-altitude flight", detail: "Three Raptors, ~12.5 km ascent, the first 'belly-flop' and flip. Lost on landing (low header-tank pressure).", source: WIKI_STARSHIP },
  { date: "2021-02-02", precision: "day", kind: "hop", title: "SN9 high-altitude flight", detail: "Belly-flop repeated; an engine failed to relight for the flip and the vehicle was lost on landing.", source: WIKI_STARSHIP },
  { date: "2021-03-03", precision: "day", kind: "hop", title: "SN10 lands, then explodes", detail: "First landing of a high-altitude prototype; a hard touchdown led to an explosion minutes later.", source: WIKI_STARSHIP },
  { date: "2021-03-30", precision: "day", kind: "hop", title: "SN11 lost in fog", detail: "Vehicle broke up during the landing burn.", source: WIKI_STARSHIP },
  { date: "2021-05-05", precision: "day", kind: "hop", title: "SN15 lands intact", detail: "First fully successful high-altitude flight and landing, with many upgrades over SN8–SN11.", source: WIKI_STARSHIP },
  { date: "2021-08-06", precision: "day", kind: "vehicle", title: "First full stack", detail: "Booster 4 and Ship 20 stacked on the orbital launch mount for the first time.", source: WIKI_STARSHIP },
  { date: "2023-02-09", precision: "day", kind: "test", title: "Booster 7 static fire", detail: "First full Super Heavy static fire: 31 of 33 Raptors ran.", source: WIKI_STARSHIP },
  { date: "2023-04-14", precision: "day", kind: "license", title: "First FAA launch licence", detail: "FAA licences the first integrated flight test.", source: FAA },
  { date: "2023-04-20", precision: "day", kind: "flight", title: "Flight 1", detail: "First integrated launch; the stack did not separate and was terminated.", source: sx(1) },
  { date: "2023-07", precision: "month", kind: "pad", title: "Water-cooled steel deflector", detail: "A steel water-deluge plate is installed under the launch mount after Flight 1 damaged the pad.", source: WIKI_STARSHIP },
  { date: "2023-11-15", precision: "day", kind: "license", title: "FAA licence for Flight 2", detail: "Licence issued after the Flight 1 mishap investigation and corrective actions.", source: FAA },
  { date: "2023-11-18", precision: "day", kind: "flight", title: "Flight 2: hot staging", detail: "First hot-stage separation and first Starship in space.", source: sx(2) },
  { date: "2024-03-14", precision: "day", kind: "flight", title: "Flight 3: full-duration ship burn", detail: "Payload-door and propellant-transfer demos in space.", source: sx(3) },
  { date: "2024-06-06", precision: "day", kind: "flight", title: "Flight 4: both stages splash down", detail: "First soft splashdowns of the booster and the ship.", source: sx(4) },
  { date: "2024-10-13", precision: "day", kind: "catch", title: "First booster catch", detail: "Booster 12 is caught by the launch tower's chopsticks on Flight 5.", source: sx(5) },
  { date: "2024-11-19", precision: "day", kind: "flight", title: "Flight 6: Raptor relight in space", detail: "First in-space Raptor relight.", source: sx(6) },
  { date: "2025-01-16", precision: "day", kind: "vehicle", title: "First Block 2 ship", detail: "Ship 33 debuts the V2 design on Flight 7; Booster 14 is caught.", source: sx(7) },
  { date: "2025-05-27", precision: "day", kind: "vehicle", title: "First booster reflight", detail: "Booster 14 flies again on Flight 9.", source: sx(9) },
  { date: "2025-08-26", precision: "day", kind: "flight", title: "First payload deployment", detail: "Flight 10 deploys eight Starlink simulators.", source: sx(10) },
  { date: "2025-10-13", precision: "day", kind: "pad", title: "Last V2 flight and last Pad 1 launch", detail: "Flight 11 closes out the V2 era from the original pad.", source: sx(11) },
  { date: "2026-05-22", precision: "day", kind: "vehicle", title: "First V3 Starship and Raptor 3, first Pad 2 launch", detail: "Flight 12 debuts the third-generation vehicle from the new pad.", source: sx(12) },
  { date: "2026-07-24", precision: "day", kind: "flight", title: "First Starlink V3 satellites", detail: "Flight 13 deploys 20 Starlink V3 satellites.", source: sx(13) },
  { date: "2026-09-28", precision: "day", kind: "flight", title: "First orbital flight", detail: "Flight 14 reaches orbit, deploys 26 Starlink V3 satellites and performs the first deorbit burn.", source: sx(14) },
  { date: "2026-11-14", precision: "day", kind: "catch", title: "First ship catch", detail: "Ship 42 returns from orbit and is caught by the Pad 2 tower after Flight 15.", source: sx(15) },
];
