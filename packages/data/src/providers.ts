import type { LaunchSummary } from "./types";

const SHORT: Record<string, string> = {
  "United Launch Alliance": "ULA",
  "Indian Space Research Organization": "ISRO",
  "Indian Space Research Organisation": "ISRO",
  "China Aerospace Science and Technology Corporation": "CASC",
  "China Aerospace Science and Industry Corporation": "CASIC",
  "Russian Federal Space Agency (ROSCOSMOS)": "Roscosmos",
  "Russian Space Forces": "Russian Space Forces",
  "Japan Aerospace Exploration Agency": "JAXA",
  "Mitsubishi Heavy Industries": "MHI",
  "Northrop Grumman Innovation Systems": "Northrop Grumman",
  "Northrop Grumman Space Systems": "Northrop Grumman",
  "Korea Aerospace Research Institute": "KARI",
  "Rocket Lab Ltd": "Rocket Lab",
  "Rocket Lab USA": "Rocket Lab",
  "National Aeronautics and Space Administration": "NASA",
  "European Space Agency": "ESA",
  "Firefly Aerospace": "Firefly",
  "Galactic Energy": "Galactic Energy",
  "Beijing Interstellar Glory Space Technology Ltd.": "iSpace",
  "LandSpace": "LandSpace",
  "Chinese Academy of Sciences Space": "CAS Space",
  "Space Exploration Technologies Corp.": "SpaceX",
};

export function providerShort(name: string | null | undefined): string {
  const value = (name ?? "").trim();
  if (!value) return "Other";
  return SHORT[value] ?? value;
}

export interface ProviderGroup {
  provider: string;
  upcoming: LaunchSummary[];
  recent: LaunchSummary[];
}

function finished(launch: LaunchSummary) {
  return ["Success", "Failure", "Partial Failure"].includes(launch.status.abbrev) || /success|fail/i.test(launch.status.name ?? "");
}

/** Group launches by launch service provider. SpaceX first, then by number of launches. */
export function groupByProvider(launches: LaunchSummary[], now: number, recentDays = 45): ProviderGroup[] {
  const map = new Map<string, ProviderGroup>();
  const seen = new Set<string>();
  for (const launch of launches) {
    if (seen.has(launch.id)) continue;
    seen.add(launch.id);
    const t = Date.parse(launch.net);
    if (!Number.isFinite(t)) continue;
    const provider = providerShort(launch.provider);
    let group = map.get(provider);
    if (!group) {
      group = { provider, upcoming: [], recent: [] };
      map.set(provider, group);
    }
    const isPast = finished(launch) || (now > 0 && t < now - 3 * 3600 * 1000);
    if (!isPast) group.upcoming.push(launch);
    else if (now <= 0 || t > now - recentDays * 86400000) group.recent.push(launch);
  }
  const groups = [...map.values()].filter((group) => group.upcoming.length + group.recent.length > 0);
  for (const group of groups) {
    group.upcoming.sort((a, b) => Date.parse(a.net) - Date.parse(b.net));
    group.recent.sort((a, b) => Date.parse(b.net) - Date.parse(a.net));
  }
  return groups.sort((a, b) => {
    if (a.provider === "SpaceX") return -1;
    if (b.provider === "SpaceX") return 1;
    return b.upcoming.length + b.recent.length - (a.upcoming.length + a.recent.length) || a.provider.localeCompare(b.provider);
  });
}
