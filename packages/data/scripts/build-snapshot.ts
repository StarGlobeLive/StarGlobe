import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { dedupeLaunches, normalizeArticle, normalizeLaunch, normalizeLauncher } from "../src/normalize";
import { isUpcoming } from "../src/schedule";
import type { Catalog, LaunchSummary } from "../src/types";

const here = path.dirname(fileURLToPath(import.meta.url));
const rawDir = process.env.STARGLOBE_RAW || "/tmp/sg-probe/raw";
const catalogPath = path.join(here, "../snapshot/catalog.json");
const fallbackPath = path.join(here, "../src/fallback.ts");

function read(name: string): unknown[] {
  return JSON.parse(fs.readFileSync(path.join(rawDir, name), "utf8")) as unknown[];
}

const launches = dedupeLaunches(
  [...read("upcoming.json"), ...read("previous.json")]
    .map(normalizeLaunch)
    .filter((launch): launch is LaunchSummary => Boolean(launch))
    .filter((launch) => launch.provider === "SpaceX"),
);

const catalog: Catalog = {
  fetchedAt: new Date().toISOString(),
  source: "snapshot",
  launches,
  launchers: read("launchers.json")
    .map(normalizeLauncher)
    .filter((launcher): launcher is NonNullable<typeof launcher> => Boolean(launcher))
    .sort((a, b) => b.flights - a.flights),
  news: read("news_spacex.json")
    .slice(0, 40)
    .map(normalizeArticle)
    .filter((article): article is NonNullable<typeof article> => Boolean(article)),
  starshipNews: read("news_starship.json")
    .slice(0, 40)
    .map(normalizeArticle)
    .filter((article): article is NonNullable<typeof article> => Boolean(article)),
};

fs.writeFileSync(catalogPath, JSON.stringify(catalog));
const upcoming = launches.filter((launch) => isUpcoming(launch, Date.parse("2026-11-30T23:00:00Z"))).slice(0, 16);
const fallback = `import type { LaunchSummary } from "./types";

export const fallbackFetchedAt = ${JSON.stringify(catalog.fetchedAt)};
export const fallbackUpcoming: LaunchSummary[] = ${JSON.stringify(upcoming, null, 2)};
`;
fs.writeFileSync(fallbackPath, fallback);
console.log(
  `snapshot launches ${catalog.launches.length} boosters ${catalog.launchers.length} news ${catalog.news.length} bytes ${fs.statSync(catalogPath).size}`,
);
