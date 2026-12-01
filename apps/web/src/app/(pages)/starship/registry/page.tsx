import { groupSites } from "@starglobe/data";
import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { RegistryView } from "@/components/registry-view";
import type { SiteModel } from "@/components/globe/types";
import { getCatalog } from "@/lib/catalog";
import { loadStarshipRegistry } from "@starglobe/data/server";

export const metadata: Metadata = {
  title: "Starship flight registry",
  description: "Every integrated Starship flight in Launch Library 2, with booster and ship outcomes and an approximate track.",
};

export default async function StarshipRegistryPage() {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 60 * 60 * 6 });
  const [registry, catalog] = await Promise.all([loadStarshipRegistry(), getCatalog()]);
  const sites: SiteModel[] = groupSites(catalog.launches).map((site) => ({ ...site, spacexLaunches: 0 }));
  const { scoreboard } = registry;
  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <p className="font-mono text-[10px] tracking-[0.28em] text-flare">STARSHIP FLIGHT REGISTRY</p>
      <h1 className="mt-2 text-4xl tracking-tight">Integrated flights</h1>
      <p className="mt-2 max-w-3xl text-sm text-mist">
        Flown Starship test flights from Launch Library, excluding hopper prototypes. Recovery words are classified from the landing sentences in that record. Tracks are approximate.
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["Flights", scoreboard.total],
          ["Successes", scoreboard.success],
          ["Partials", scoreboard.partial],
          ["Failures", scoreboard.failure],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-2xl border border-flare/30 p-3">
            <p className="font-mono text-[10px] tracking-[0.16em] text-flare">{label}</p>
            <p className="num mt-1 text-3xl">{value}</p>
          </div>
        ))}
      </div>
      <div className="mt-6">
        <RegistryView flights={registry.flights} sites={sites} source={registry.source} />
      </div>
    </main>
  );
}
