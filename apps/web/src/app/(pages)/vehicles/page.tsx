import { missionShortName } from "@starglobe/data";
import type { Metadata } from "next";
import Link from "next/link";
import { VEHICLE_PROFILES } from "@/content/vehicles";
import { getCatalog } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Vehicles and parts",
  description: "Falcon 9, Falcon Heavy, Dragon, Starship, Merlin, Raptor, and the booster fleet with reuse counts.",
};

export default async function VehiclesPage() {
  const catalog = await getCatalog();
  const dragons = catalog.launches.filter((launch) => launch.dragon).slice(0, 8);
  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <p className="font-mono text-[10px] tracking-[0.28em] text-cyan">FLEET</p>
      <h1 className="mt-2 text-4xl tracking-tight">Vehicles and parts</h1>
      <p className="mt-3 max-w-2xl text-mist">
        Reuse counts come from Launch Library launcher records. Engine notes are StarGlobe's own summary of the public design, not a SpaceX specification sheet.
      </p>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {VEHICLE_PROFILES.map((profile) => (
          <article key={profile.slug} id={profile.slug} className="rounded-3xl border border-white/10 p-5">
            <p className="font-mono text-[10px] tracking-[0.2em] text-cyan">{profile.kicker}</p>
            <h2 className="mt-1 text-2xl">{profile.name}</h2>
            <p className="mt-2 text-sm leading-relaxed text-white/75">{profile.summary}</p>
          </article>
        ))}
      </div>
      {dragons.length ? (
        <section className="mt-8">
          <h2 className="text-xl">Recent Dragon flights</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {dragons.map((launch) => (
              <li key={launch.id}>
                <Link className="text-cyan" href={`/launches/${launch.slug}`}>
                  {missionShortName(launch.name)}
                </Link>
                <span className="text-mist"> · {launch.net.slice(0, 10)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section className="mt-10">
        <h2 className="text-xl">Boosters</h2>
        <p className="mt-1 text-sm text-mist">{catalog.launchers.length} Falcon and Starship cores with a serial number.</p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="font-mono text-[10px] tracking-[0.16em] text-mist">
              <tr>
                <th className="py-2">Serial</th>
                <th>Vehicle</th>
                <th>Status</th>
                <th>Flights</th>
                <th>Last launch</th>
              </tr>
            </thead>
            <tbody>
              {catalog.launchers.map((launcher) => (
                <tr key={launcher.id} className="border-t border-white/10">
                  <td className={`py-2 ${launcher.family === "starship" ? "text-flare" : "text-cyan"}`}>{launcher.serial}</td>
                  <td>{launcher.configName}</td>
                  <td className="capitalize">{launcher.status}</td>
                  <td className="num">{launcher.flights}</td>
                  <td className="text-mist">{launcher.lastLaunch?.slice(0, 10) ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
