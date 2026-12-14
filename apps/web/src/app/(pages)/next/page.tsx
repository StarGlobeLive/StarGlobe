import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Countdown } from "@/components/countdown";
import { ShareBar } from "@/components/share-bar";
import { getNextLaunchCard } from "@/lib/launch-card";
import { getCatalog } from "@/lib/catalog";
import { pickNextLaunch } from "@starglobe/data";

export const metadata: Metadata = {
  title: "Next SpaceX launch countdown",
  description: "Countdown to the next SpaceX launch, with the mission, rocket and pad. Share it from StarGlobe.",
  openGraph: { title: "Next SpaceX launch · StarGlobe", description: "Live countdown to the next SpaceX launch." },
};

export default function NextPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-3xl px-4 py-16 text-mist">Loading the next launch…</main>}>
      <NextBody />
    </Suspense>
  );
}

async function NextBody() {
  const [card, catalog] = await Promise.all([getNextLaunchCard(), getCatalog()]);
  const launch = card ? catalog.launches.find((item) => item.slug === card.slug) ?? pickNextLaunch(catalog.launches) : null;
  if (!card || !launch) return <main className="mx-auto max-w-3xl px-4 py-16 text-mist">No upcoming launch on the board.</main>;
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <p className="font-mono text-xs tracking-[0.24em] text-cyan">NEXT LAUNCH</p>
      <h1 className={"mt-3 text-4xl tracking-tight md:text-5xl " + (card.red ? "text-flare" : "text-white")}>{card.title}</h1>
      <p className="mt-2 text-mist">
        {card.rocket} · {card.pad}
      </p>
      <Countdown net={launch.net} precision={launch.netPrecision} className="mt-4" />
      <p className="mt-2 font-mono text-xs text-mist">NET {card.when}</p>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Link href={"/launches/" + card.slug} className="rounded-full border border-cyan/60 px-4 py-2 text-sm text-cyan hover:bg-cyan/10">
          Open the mission file
        </Link>
        <ShareBar launch={launch} />
      </div>
    </main>
  );
}
