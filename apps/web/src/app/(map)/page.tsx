import { isFinished, isUpcoming, groupSites, launchesFromSite } from "@starglobe/data";
import { cacheLife } from "next/cache";
import { GlobeExperience } from "@/components/globe/globe-experience";
import type { SiteModel } from "@/components/globe/types";
import { getCatalog } from "@/lib/catalog";

export default async function GlobePage() {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 60 * 60 * 6 });
  const catalog = await getCatalog();
  const sites: SiteModel[] = groupSites(catalog.launches).map((site) => ({
    ...site,
    spacexLaunches: launchesFromSite(site, catalog.launches).filter((launch) => isFinished(launch) && !launch.prototype).length,
  }));
  const launches = catalog.launches.filter((launch) => isUpcoming(launch) || launch.status.abbrev === "In Flight");
  return <GlobeExperience sites={sites} launches={launches} fetchedAt={catalog.fetchedAt} source={catalog.source} />;
}
