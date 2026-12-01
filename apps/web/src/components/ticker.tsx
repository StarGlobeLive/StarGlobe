"use client";

import { formatWhen, missionShortName, tickerLaunches, vehicleHue, type LaunchSummary } from "@starglobe/data";
import Link from "next/link";
import { useEffect, useState } from "react";

export function Ticker({ launches }: { launches: LaunchSummary[] }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 30000);
    return () => window.clearInterval(id);
  }, []);
  const items = tickerLaunches(launches, now ?? Date.parse("2026-11-30T23:00:00Z"));
  if (!items.length) return null;
  const row = [...items, ...items];
  return (
    <div className="pointer-events-auto overflow-hidden border-t border-cyan/15 bg-ink/80 backdrop-blur">
      <div className="ticker-track flex w-max gap-8 py-2 pr-8">
        {row.map((launch, index) => {
          const hue = vehicleHue(launch.vehicle.family);
          return (
            <Link key={`${launch.id}-${index}`} href={`/launches/${launch.slug}`} className="flex items-baseline gap-3 text-sm">
              <span className={hue === "red" ? "text-flare" : "text-cyan"}>{missionShortName(launch.name)}</span>
              <span className="font-mono text-xs text-mist">{formatWhen(launch)}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
