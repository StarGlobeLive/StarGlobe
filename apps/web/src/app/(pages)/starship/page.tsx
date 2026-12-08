import { starshipHub } from "@starglobe/data";
import type { Metadata } from "next";
import Link from "next/link";
import { StarshipHubClient } from "@/components/app-globe/starship-hub-client";
import { getCatalog } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Starship hub",
  description: `Every Starship flight test (${starshipHub.flights.length} so far) with objectives, outcomes, booster and ship fate, official webcasts, credited photos, upcoming flights and key events.`,
};

export default async function StarshipPage() {
  const catalog = await getCatalog();
  const launches = catalog.launches.filter((launch) => launch.vehicle.family === "starship");
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <p className="font-mono text-[10px] tracking-[0.28em] text-flare">STARSHIP HUB</p>
      <h1 className="mt-2 text-4xl tracking-tight text-flare md:text-6xl">The red rocket</h1>
      <p className="mt-3 max-w-2xl text-mist">
        Every integrated flight test from Flight 1 to Flight {starshipHub.flights.length}: what it tried, what happened, the booster and ship fate, official SpaceX webcasts and credited photos. Plus upcoming flights and key events.{" "}
        <Link href="/engineering" className="text-cyan underline">
          Engineering
        </Link>{" "}
        ·{" "}
        <Link href="/starship/registry" className="text-cyan underline">
          Flight registry
        </Link>
      </p>
      <div className="mt-8">
        <StarshipHubClient launches={launches} />
      </div>
    </main>
  );
}
