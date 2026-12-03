import { haversineKm } from "./math";

export interface ClusterSite {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
}

export interface SiteCluster<T extends ClusterSite> {
  id: string;
  label: string;
  latitude: number;
  longitude: number;
  members: T[];
}

export function shortSiteName(name: string): string {
  if (name === "Starbase") return "STARBASE TX";
  if (name === "Vandenberg") return "VANDENBERG";
  if (name === "Kennedy Space Center") return "LC-39A";
  if (name === "Cape Canaveral") return "SLC-40";
  if (name === "Omelek Island") return "OMELEK";
  return name.toUpperCase();
}

function clusterLabel(members: ClusterSite[]): string {
  const blob = members.map((member) => member.name).join(" ");
  if (/cape canaveral/i.test(blob) && /kennedy/i.test(blob)) return "FLORIDA (CAPE / KSC)";
  if (members.length === 1) return shortSiteName(members[0]!.name);
  return members.map((member) => shortSiteName(member.name)).join(" / ");
}

/** Group pads that sit on top of each other at world zoom. Cape and KSC are one Florida cluster. */
export function clusterSites<T extends ClusterSite>(sites: T[], km = 120): SiteCluster<T>[] {
  const used = new Set<number>();
  const clusters: SiteCluster<T>[] = [];
  for (let i = 0; i < sites.length; i += 1) {
    if (used.has(i)) continue;
    used.add(i);
    const seed = sites[i]!;
    const members: T[] = [seed];
    for (let j = i + 1; j < sites.length; j += 1) {
      if (used.has(j)) continue;
      const other = sites[j]!;
      if (haversineKm(seed.latitude, seed.longitude, other.latitude, other.longitude) <= km) {
        used.add(j);
        members.push(other);
      }
    }
    const latitude = members.reduce((sum, member) => sum + member.latitude, 0) / members.length;
    const longitude = members.reduce((sum, member) => sum + member.longitude, 0) / members.length;
    clusters.push({
      id: members.map((member) => member.id).sort().join("+"),
      label: clusterLabel(members),
      latitude,
      longitude,
      members,
    });
  }
  return clusters;
}
