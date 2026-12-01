import { formatWhen, missionShortName, pickNextLaunch, vehicleHue } from "@starglobe/data";
import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Countdown } from "@/components/countdown";
import { getCatalog } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Embed",
  robots: { index: false, follow: false },
};

export default async function EmbedPage() {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 60 * 60 * 6 });
  const catalog = await getCatalog();
  const next = pickNextLaunch(catalog.launches);
  if (!next) {
    return <main className="grid h-dvh place-items-center bg-ink p-4 text-mist">No upcoming launch on the board.</main>;
  }
  const hue = vehicleHue(next.vehicle.family);
  return (
    <main className="flex h-dvh flex-col justify-between bg-ink p-4">
      <p className="font-mono text-[10px] tracking-[0.28em] text-cyan">STARGLOBE · NEXT LAUNCH</p>
      <div>
        <h1 className={`text-2xl leading-tight ${hue === "red" ? "text-flare" : "text-white"}`}>{missionShortName(next.name)}</h1>
        <p className="mt-1 text-sm text-mist">
          {next.vehicle.fullName} · {next.pad.name}
        </p>
        <Countdown net={next.net} precision={next.netPrecision} className="mt-3 text-3xl" />
        <p className="mt-2 font-mono text-xs text-mist">{formatWhen(next)}</p>
      </div>
      <a href={`/launches/${next.slug}`} className="text-sm text-cyan">
        Open the mission file
      </a>
    </main>
  );
}
