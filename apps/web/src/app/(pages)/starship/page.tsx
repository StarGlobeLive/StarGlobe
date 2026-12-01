import { buildRecords, formatWhen, missionShortName, starshipTimeline } from "@starglobe/data";
import type { Metadata } from "next";
import Link from "next/link";
import { StatusPill } from "@/components/status-pill";
import { getCatalog } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Starship",
  description: "Every Starship flight, the scoreboard, and the latest public updates.",
};

export default async function StarshipPage() {
  const catalog = await getCatalog();
  const records = buildRecords(catalog);
  const flights = catalog.launches.filter((launch) => launch.vehicle.family === "starship");
  const timeline = starshipTimeline(flights, catalog.starshipNews);
  const tiles = [
    ["Flights", records.starshipFlights],
    ["Successes", records.starshipSuccess],
    ["Partial", records.starshipPartial],
    ["Failures", records.starshipFailure],
    ["Catch notes", records.catchMentions],
  ];
  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <p className="font-mono text-[10px] tracking-[0.28em] text-flare">STARSHIP HUB</p>
      <h1 className="mt-2 text-4xl tracking-tight text-flare md:text-6xl">The red rocket</h1>
      <p className="mt-3 max-w-2xl text-mist">
        Hops, flight tests, and the V3 campaign, scored from Launch Library mission records. Catch notes count flights whose public description mentions a tower catch or pad-arm attempt. They are not a separate telemetry feed.
      </p>
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        {tiles.map(([label, value]) => (
          <div key={String(label)} className="rounded-2xl border border-flare/30 bg-flare/5 p-4">
            <p className="font-mono text-[10px] tracking-[0.18em] text-flare">{label}</p>
            <p className="num mt-2 text-3xl">{value}</p>
          </div>
        ))}
      </div>
      <ol className="mt-10 space-y-4">
        {timeline.map((item) =>
          item.kind === "flight" ? (
            <li key={item.launch.id} className="rounded-2xl border border-white/10 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill abbrev={item.launch.status.abbrev} />
                <span className="font-mono text-xs text-mist">{formatWhen(item.launch)}</span>
                {item.launch.prototype ? <span className="font-mono text-[10px] text-mist">PROTOTYPE</span> : null}
              </div>
              <Link href={`/launches/${item.launch.slug}`} className="mt-2 block text-xl text-flare">
                {missionShortName(item.launch.name)}
              </Link>
              <p className="mt-1 text-sm text-mist">{item.launch.pad.name}</p>
              {item.launch.missionDescription ? (
                <p className="mt-2 line-clamp-4 text-sm leading-relaxed text-white/75">{item.launch.missionDescription}</p>
              ) : null}
            </li>
          ) : (
            <li key={`news-${item.article.id}`} className="rounded-2xl border border-cyan/15 p-4">
              <p className="font-mono text-[10px] tracking-[0.18em] text-cyan">
                {item.article.newsSite} · {item.article.publishedAt.slice(0, 10)}
              </p>
              <a href={item.article.url} target="_blank" rel="noreferrer" className="mt-2 block text-lg hover:text-cyan">
                {item.article.title}
              </a>
              <p className="mt-1 line-clamp-3 text-sm text-mist">{item.article.summary}</p>
            </li>
          ),
        )}
      </ol>
    </main>
  );
}
