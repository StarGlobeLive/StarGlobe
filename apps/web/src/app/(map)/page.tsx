import { isUpcoming, slimLaunch } from "@starglobe/data";
import { cacheLife } from "next/cache";
import { AppExperience } from "@/components/app-globe/app-experience";
import { getCatalog, getWorldLaunches } from "@/lib/catalog";

export default async function GlobePage() {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 60 * 60 * 6 });
  const [catalog, world] = await Promise.all([getCatalog(), getWorldLaunches()]);
  const launches = catalog.launches
    .filter((launch) => isUpcoming(launch) || launch.status.abbrev === "In Flight")
    .map((launch) => slimLaunch(launch, true));
  const worldLaunches = world.launches
    .filter((launch) => Date.parse(launch.net) > Date.parse(catalog.fetchedAt) - 45 * 86400000)
    .slice(0, 160)
    .map((launch) => slimLaunch(launch, false));
  return <AppExperience launches={launches} world={worldLaunches} />;
}
