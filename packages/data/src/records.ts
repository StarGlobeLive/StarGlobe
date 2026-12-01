import { isFinished } from "./schedule";
import type { Article, Catalog, LaunchSummary, Launcher } from "./types";

export interface YearCount {
  year: string;
  count: number;
}

export interface NamedCount {
  name: string;
  count: number;
}

export interface Records {
  total: number;
  success: number;
  failure: number;
  partial: number;
  successRate: number;
  byYear: YearCount[];
  byPad: NamedCount[];
  byFamily: NamedCount[];
  topBoosters: Launcher[];
  starshipFlights: number;
  starshipSuccess: number;
  starshipPartial: number;
  starshipFailure: number;
  catchMentions: number;
  fastestBooster: { serial: string; flights: number; configName: string } | null;
  busiestYear: YearCount | null;
}

export function buildRecords(catalog: Pick<Catalog, "launches" | "launchers">): Records {
  const past = catalog.launches.filter((launch) => isFinished(launch) && !launch.prototype);
  const success = past.filter((launch) => launch.status.abbrev === "Success").length;
  const failure = past.filter((launch) => launch.status.abbrev === "Failure").length;
  const partial = past.filter((launch) => launch.status.abbrev === "Partial Failure").length;
  const years = new Map<string, number>();
  const pads = new Map<string, number>();
  const families = new Map<string, number>();
  for (const launch of past) {
    const year = launch.net.slice(0, 4);
    years.set(year, (years.get(year) ?? 0) + 1);
    pads.set(launch.pad.name, (pads.get(launch.pad.name) ?? 0) + 1);
    families.set(launch.vehicle.fullName, (families.get(launch.vehicle.fullName) ?? 0) + 1);
  }
  const byYear = [...years.entries()]
    .map(([year, count]) => ({ year, count }))
    .sort((a, b) => a.year.localeCompare(b.year));
  const starship = past.filter((launch) => launch.vehicle.family === "starship");
  const catchMentions = starship.filter((launch) => /catch|caught|pad arms/i.test(launch.missionDescription ?? "")).length;
  const fleet = catalog.launchers.filter((launcher) => launcher.family !== "other" && launcher.flights > 0);
  const top = fleet.slice().sort((a, b) => b.flights - a.flights);
  const busiest = byYear.slice().sort((a, b) => b.count - a.count)[0] ?? null;
  return {
    total: past.length,
    success,
    failure,
    partial,
    successRate: past.length ? success / past.length : 0,
    byYear,
    byPad: [...pads.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
    byFamily: [...families.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    topBoosters: top.slice(0, 12),
    starshipFlights: starship.length,
    starshipSuccess: starship.filter((launch) => launch.status.abbrev === "Success").length,
    starshipPartial: starship.filter((launch) => launch.status.abbrev === "Partial Failure").length,
    starshipFailure: starship.filter((launch) => launch.status.abbrev === "Failure").length,
    catchMentions,
    fastestBooster: top[0]
      ? { serial: top[0].serial, flights: top[0].flights, configName: top[0].configName }
      : null,
    busiestYear: busiest,
  };
}

export function starshipTimeline(launches: LaunchSummary[], articles: Article[]) {
  const flights = launches
    .filter((launch) => launch.vehicle.family === "starship")
    .map((launch) => ({ kind: "flight" as const, at: launch.net, launch }));
  const posts = articles.map((article) => ({ kind: "news" as const, at: article.publishedAt, article }));
  return [...flights, ...posts].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
