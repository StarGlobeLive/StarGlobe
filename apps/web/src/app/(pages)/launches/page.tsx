import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { LaunchBrowser } from "@/components/launch-browser";
import { getCatalog } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Launches",
  description: "Every SpaceX launch in the Launch Library record, from Falcon 1 to the next Starship flight.",
};

export default async function LaunchesPage() {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 60 * 60 * 6 });
  const catalog = await getCatalog();
  const now = Date.now();
  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <p className="font-mono text-[10px] tracking-[0.28em] text-cyan">MANIFEST</p>
      <h1 className="mt-2 text-4xl tracking-tight">Launches</h1>
      <p className="mt-2 max-w-2xl text-mist">
        {catalog.launches.length} SpaceX flights on file. Upcoming rows lead with the ones that have a real clock time. Year-only entries stay in the list, labeled as a window rather than a countdown.
      </p>
      <div className="mt-6">
        <LaunchBrowser launches={catalog.launches} now={now} />
      </div>
    </main>
  );
}
