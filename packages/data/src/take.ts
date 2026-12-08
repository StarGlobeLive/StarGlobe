import { isUpcoming } from "./schedule";
import type { Article, LaunchDetail, LaunchSummary } from "./types";

/**
 * "StarGlobe take": a short editorial note (2–4 sentences) on why a launch matters and what to watch.
 * Built from Launch Library fields with templates; notable missions get hand-written notes below.
 */
const CURATED: { match: RegExp; upcoming?: string; flown?: string }[] = [
  {
    match: /starship.*flight 16|flight 16.*starship/i,
    upcoming:
      "Flight 16 follows the first ship catch on Flight 15, so the big question is repeatability: can SpaceX catch a ship from orbit again, and bring the booster home after Booster 22's early boostback cut-off? Every clean catch moves Starship closer to rapid reuse, propellant transfer and the lunar lander.",
  },
  {
    match: /artemis/i,
    upcoming: "An Artemis mission. Starship is the planned lunar lander for NASA's crewed Moon landings, so every Artemis milestone and every Starship test feed the same timeline.",
  },
  { match: /crew-\d+|crew dragon|ax-\d|axiom|polaris|fram2/i, upcoming: "A crewed Dragon flight: people on board, so the focus is a clean ascent, a smooth docking or free-flight, and a safe splashdown." },
];

function boosterLine(detail: LaunchDetail | null | undefined) {
  const booster = detail?.boosters?.[0];
  if (!booster) return null;
  const flight = booster.flightNumber ?? (booster.flights != null ? booster.flights + 1 : null);
  const landing = booster.landing;
  let where = "";
  if (landing?.attempt) {
    const type = (landing.type ?? "").toUpperCase();
    if (type.includes("ASDS")) where = ` and land on the droneship${landing.location ? ` ${landing.location}` : ""}`;
    else if (type.includes("RTLS")) where = ` and return to ${landing.location ?? "a landing zone"}`;
    else if (type.includes("TOWER") || type.includes("CATCH")) where = " and be caught by the launch tower";
    else if (landing.location) where = ` and land at ${landing.location}`;
  } else if (landing && !landing.attempt) {
    where = ", expended (no landing attempt)";
  }
  if (flight && flight > 1) return `Booster ${booster.serial} is on flight ${flight}${where}.`;
  if (flight === 1) return `Booster ${booster.serial} makes its first flight${where}.`;
  return `Booster ${booster.serial} flies this mission${where}.`;
}

function whyLine(launch: LaunchSummary) {
  const name = `${launch.name} ${launch.missionName}`;
  const type = (launch.missionType ?? "").toLowerCase();
  const orbit = launch.orbitAbbrev ?? launch.orbit ?? "";
  if (launch.vehicle.family === "starship") return "A Starship flight: every test pushes the largest rocket ever built towards full reuse, orbital refilling and Mars.";
  if (/starlink/i.test(name)) return `Another Starlink batch${orbit ? ` to ${orbit}` : ""}: these routine flights fund Starship and keep the booster reuse record climbing.`;
  if (launch.dragon) return "A Dragon mission to orbit, the workhorse for crew and cargo to the space station.";
  if (/gto|geo|geostationary/i.test(orbit)) return `A ${type || "satellite"} payload bound for a high geostationary transfer orbit, the most demanding job for the upper stage.`;
  if (/sso|polar|sun-synchronous/i.test(orbit)) return `A ${type || "satellite"} mission to a sun-synchronous polar orbit, flying north or south along the coast.`;
  if (/lunar|moon|tli|heliocentric|mars/i.test(`${orbit} ${name}`)) return "A deep-space mission leaving Earth orbit: one of the rarer, high-energy launches of the year.";
  if (type.includes("government") || type.includes("national")) return "A government or national-security payload, so expect fewer public details than usual.";
  if (type) return `A ${type.toLowerCase()} mission${orbit ? ` to ${orbit}` : ""} for ${launch.customers[0] ?? launch.provider}.`;
  return `A ${launch.vehicle.name} launch${orbit ? ` to ${orbit}` : ""}.`;
}

function watchLine(launch: LaunchSummary, upcoming: boolean) {
  const family = launch.vehicle.family;
  if (!upcoming) {
    const status = launch.status.abbrev;
    if (status === "Success") return "Status: the launch was reported a success.";
    if (status === "Failure" || status === "Partial Failure") return `Status: ${launch.status.name.toLowerCase()}; check the mission file for what went wrong.`;
    return null;
  }
  if (family === "starship") return "Watch for hot staging around 2.5 minutes, the booster's boostback and return, then the ship's coast, payload deploy and re-entry glow.";
  if (family === "falcon-9" || family === "falcon-heavy") return "Watch for max-Q about a minute in, stage separation near 2.5 minutes, then the booster's entry and landing burns.";
  if (launch.netPrecision !== "SEC" && launch.netPrecision !== "MIN") return "The date is still approximate (NET), so expect it to move.";
  return null;
}

export function starglobeTake(launch: LaunchSummary, detail?: LaunchDetail | null, now = Date.now()): string {
  const upcoming = isUpcoming(launch, now);
  const name = `${launch.name} ${launch.missionName}`;
  const curated = CURATED.find((item) => item.match.test(name));
  const parts: string[] = [];
  const hand = curated ? (upcoming ? curated.upcoming : curated.flown) : undefined;
  parts.push(hand ?? whyLine(launch));
  const booster = boosterLine(detail);
  if (booster && launch.vehicle.family !== "starship") parts.push(booster);
  const watch = watchLine(launch, upcoming);
  if (watch) parts.push(watch);
  if (upcoming && launch.probability != null && launch.probability >= 0) parts.push(`Weather: ${launch.probability}% chance of favourable conditions.`);
  return parts.slice(0, 4).join(" ");
}

/** Spaceflight News API v4 query for SpaceX / Starship / Mars stories (no API key). */
export const SPACE_NEWS_URL = "https://api.spaceflightnewsapi.net/v4/articles/?limit=40&ordering=-published_at&search=SpaceX";
export const STARSHIP_NEWS_URL = "https://api.spaceflightnewsapi.net/v4/articles/?limit=30&ordering=-published_at&search=Starship";
export const MARS_NEWS_URL = "https://api.spaceflightnewsapi.net/v4/articles/?limit=20&ordering=-published_at&title_contains=Mars";

const RELEVANT = /spacex|starship|super heavy|falcon|dragon|starlink|starbase|raptor|musk|mars/i;

/** Merge, de-duplicate and keep SpaceX / Starship / Mars stories, newest first. */
export function mergeSpaceNews(lists: Article[][], limit = 50): Article[] {
  const map = new Map<number, Article>();
  for (const list of lists) for (const article of list) if (!map.has(article.id) && RELEVANT.test(`${article.title} ${article.summary}`)) map.set(article.id, article);
  return [...map.values()].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)).slice(0, limit);
}

export function isStarshipStory(article: Article) {
  return /starship|super heavy|starbase|raptor/i.test(`${article.title} ${article.summary}`);
}

export function isMarsStory(article: Article) {
  return /\bmars\b|martian/i.test(`${article.title} ${article.summary}`);
}

export const MISSION_TO_MARS = {
  url: "https://www.spacex.com/humanspaceflight/mars/",
  title: "Mission to Mars",
  summary:
    "SpaceX's stated goal is to make life multiplanetary. Starship is designed to carry 100+ tonnes to Mars after refilling with propellant in Earth orbit, landing on Mars and later making its own methane and oxygen there for the trip home. Earth and Mars line up for a transfer roughly every 26 months, so the first uncrewed ships aim at one of those windows, with crewed flights to follow.",
};
