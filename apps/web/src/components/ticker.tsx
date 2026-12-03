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
  return (
    <div className="hud-glass pointer-events-auto relative flex overflow-hidden border-t border-cyan/20">
      <span className="relative z-10 shrink-0 self-center px-3 font-mono text-[10px] tracking-[0.22em] text-cyan">NEXT</span>
      <div className="ticker-mask min-w-0 flex-1 overflow-hidden">
        <div className="ticker-track flex w-max py-2.5">
          <TickerRow items={items} />
          <TickerRow items={items} hidden />
        </div>
      </div>
    </div>
  );
}

function TickerRow({ items, hidden = false }: { items: LaunchSummary[]; hidden?: boolean }) {
  return (
    <div className="flex gap-8 pr-8" aria-hidden={hidden || undefined}>
      {items.map((launch) => {
        const hue = vehicleHue(launch.vehicle.family);
        return (
          <Link key={`${launch.id}-${hidden ? "b" : "a"}`} href={`/launches/${launch.slug}`} className="flex items-baseline gap-3 text-[15px]">
            <span className={hue === "red" ? "text-flare" : "text-cyan"}>{missionShortName(launch.name)}</span>
            <span className="font-mono text-[13px] text-mist">{formatWhen(launch)}</span>
          </Link>
        );
      })}
    </div>
  );
}
