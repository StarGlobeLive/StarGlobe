import { buildRecords } from "@starglobe/data";
import type { Metadata } from "next";
import { getCatalog } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Records",
  description: "SpaceX launch cadence, success rate, busiest pads, and the most-flown boosters.",
};

export default async function RecordsPage() {
  const catalog = await getCatalog();
  const records = buildRecords(catalog);
  const peak = Math.max(...records.byYear.map((row) => row.count), 1);
  const site = process.env.NEXT_PUBLIC_SITE_URL || "http://127.0.0.1:4317";
  const snippet = `<iframe src="${site}/embed" title="StarGlobe next launch" width="360" height="196" style="border:0;border-radius:18px;background:#03060c"></iframe>`;
  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <p className="font-mono text-[10px] tracking-[0.28em] text-cyan">CADENCE</p>
      <h1 className="mt-2 text-4xl tracking-tight">Records</h1>
      <p className="mt-2 max-w-2xl text-mist">
        Counts exclude prototype hops. A success is Launch Library's "Success" status. The busiest booster is the serial with the highest flight count in the launcher list.
      </p>
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["Orbital flights", records.total],
          ["Success rate", `${Math.round(records.successRate * 1000) / 10}%`],
          ["Busiest year", records.busiestYear ? `${records.busiestYear.year} · ${records.busiestYear.count}` : "—"],
          ["Most flown", records.fastestBooster ? `${records.fastestBooster.serial} · ${records.fastestBooster.flights}` : "—"],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-2xl border border-cyan/20 p-4">
            <p className="font-mono text-[10px] tracking-[0.16em] text-cyan">{label}</p>
            <p className="num mt-2 text-2xl">{value}</p>
          </div>
        ))}
      </div>
      <section className="mt-8">
        <h2 className="text-xl">Launches by year</h2>
        <div className="mt-4 space-y-2">
          {records.byYear.map((row) => (
            <div key={row.year} className="grid grid-cols-[52px_1fr_36px] items-center gap-3 text-sm">
              <span className="font-mono text-mist">{row.year}</span>
              <span className="h-3 overflow-hidden rounded-full bg-white/5">
                <span className="block h-full rounded-full bg-cyan" style={{ width: `${(row.count / peak) * 100}%` }} />
              </span>
              <span className="num text-right">{row.count}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="mt-8 grid gap-6 md:grid-cols-2">
        <div>
          <h2 className="text-xl">Pads</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {records.byPad.map((pad) => (
              <li key={pad.name} className="flex justify-between gap-4 border-b border-white/10 py-2">
                <span>{pad.name}</span>
                <span className="num text-cyan">{pad.count}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="text-xl">Most flown cores</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {records.topBoosters.map((booster) => (
              <li key={booster.id} className="flex justify-between gap-4 border-b border-white/10 py-2">
                <span className={booster.family === "starship" ? "text-flare" : ""}>
                  {booster.serial}
                  <span className="block text-xs text-mist">{booster.configName}</span>
                </span>
                <span className="num">{booster.flights}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="mt-10 rounded-3xl border border-cyan/20 p-5">
        <h2 className="text-xl">Embed the next launch</h2>
        <p className="mt-2 text-sm text-mist">Drop this iframe on any page. It reads the same cached feed as the site.</p>
        <pre className="mt-3 overflow-x-auto rounded-2xl bg-black/40 p-3 font-mono text-xs text-cyan">{snippet}</pre>
      </section>
    </main>
  );
}
