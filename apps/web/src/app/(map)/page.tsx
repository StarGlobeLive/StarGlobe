import { formatWhen, isUpcoming } from "@starglobe/data";
import { starshipRegistrySnapshot } from "@starglobe/data/registry";
import { cacheLife } from "next/cache";
import { AppExperience, type FlightCard } from "@/components/app-globe/app-experience";
import { getCatalog, getWorldLaunches } from "@/lib/catalog";

export default async function GlobePage() {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 60 * 60 * 6 });
  const [catalog, world] = await Promise.all([getCatalog(), getWorldLaunches()]);
  const launches = catalog.launches.filter((launch) => isUpcoming(launch) || launch.status.abbrev === "In Flight");
  const flights: FlightCard[] = starshipRegistrySnapshot.flights
    .slice()
    .sort((a, b) => b.flightNumber - a.flightNumber)
    .slice(0, 12)
    .map((flight) => ({
      slug: flight.slug,
      flightNumber: flight.flightNumber,
      when: formatWhen(flight),
      padName: flight.padName,
      status: flight.status.abbrev,
      booster: flight.boosterSerial,
      ship: flight.shipSerial,
      boosterRecovery: flight.boosterRecovery.kind,
      shipReentry: flight.shipReentry.kind,
    }));
  const worldLaunches = world.launches.filter((launch) => Date.parse(launch.net) > Date.parse(catalog.fetchedAt) - 45 * 86400000).slice(0, 160);
  return <AppExperience launches={launches} flights={flights} world={worldLaunches} />;
}
