"use client";

import { formatWhen, isFinished, isUpcoming, missionShortName, vehicleHue, type LaunchSummary, type VehicleFamily } from "@starglobe/data";
import Link from "next/link";
import { useMemo, useState } from "react";
import { StatusPill } from "@/components/status-pill";

const FAMILIES: { id: "all" | VehicleFamily; label: string }[] = [
  { id: "all", label: "All" },
  { id: "starship", label: "Starship" },
  { id: "falcon-9", label: "Falcon 9" },
  { id: "falcon-heavy", label: "Falcon Heavy" },
  { id: "falcon-1", label: "Falcon 1" },
];

export function LaunchBrowser({ launches, now }: { launches: LaunchSummary[]; now: number }) {
  const [mode, setMode] = useState<"upcoming" | "past" | "all">("upcoming");
  const [family, setFamily] = useState<(typeof FAMILIES)[number]["id"]>("all");
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(40);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return launches
      .filter((launch) => {
        if (mode === "upcoming" && !isUpcoming(launch, now)) return false;
        if (mode === "past" && !isFinished(launch)) return false;
        if (family !== "all" && launch.vehicle.family !== family) return false;
        if (!needle) return true;
        return `${launch.name} ${launch.pad.name} ${launch.missionName}`.toLowerCase().includes(needle);
      })
      .slice()
      .sort((a, b) => (mode === "past" ? Date.parse(b.net) - Date.parse(a.net) : Date.parse(a.net) - Date.parse(b.net)));
  }, [launches, mode, family, query]);

  return (
    <div>
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-2">
          {(["upcoming", "past", "all"] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => {
                setMode(item);
                setShown(40);
              }}
              className={`rounded-full px-3 py-1 text-sm capitalize ${mode === item ? "bg-white text-ink" : "bg-white/5 text-mist"}`}
            >
              {item}
            </button>
          ))}
        </div>
        <input
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setShown(40);
          }}
          placeholder="Search mission, pad, payload"
          className="h-10 rounded-full border border-cyan/20 bg-black/30 px-4 text-sm outline-none placeholder:text-mist/70 focus:border-cyan"
        />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {FAMILIES.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFamily(item.id)}
            className={`rounded-full border px-3 py-1 font-mono text-[11px] tracking-wide ${family === item.id ? "border-cyan text-cyan" : "border-white/10 text-mist"}`}
          >
            {item.label}
          </button>
        ))}
      </div>
      <p className="mt-4 font-mono text-xs text-mist">{filtered.length} flights</p>
      <ul className="mt-2 divide-y divide-white/10">
        {filtered.slice(0, shown).map((launch) => (
          <li key={launch.id}>
            <Link href={`/launches/${launch.slug}`} className="grid gap-2 py-4 md:grid-cols-[160px_1fr_auto] md:items-center">
              <time className="font-mono text-xs text-mist">{formatWhen(launch)}</time>
              <span>
                <span className={`block text-lg ${vehicleHue(launch.vehicle.family) === "red" ? "text-flare" : "text-white"}`}>
                  {missionShortName(launch.name)}
                </span>
                <span className="text-sm text-mist">
                  {launch.vehicle.fullName} · {launch.pad.name}
                </span>
              </span>
              <StatusPill abbrev={launch.status.abbrev} />
            </Link>
          </li>
        ))}
      </ul>
      {shown < filtered.length ? (
        <button type="button" className="mt-4 text-sm text-cyan" onClick={() => setShown((value) => value + 40)}>
          Show more
        </button>
      ) : null}
      {!filtered.length ? <p className="mt-8 text-mist">No flights match that filter.</p> : null}
    </div>
  );
}
