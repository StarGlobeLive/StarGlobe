"use client";

import { formatWhen, type StarshipFlightRecord } from "@starglobe/data";
import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import type { SiteModel } from "@/components/globe/types";

const GlobeCanvas = dynamic(() => import("./globe/globe-canvas").then((mod) => mod.GlobeCanvas), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-ink" />,
});

const recoveryLabel: Record<string, string> = {
  catch: "Catch",
  splashdown: "Splashdown",
  lost: "Lost",
  returned: "Returned to site",
  unknown: "Not stated",
};

function focusOf(lat: number, lon: number): [number, number, number] {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lon + 180) * Math.PI) / 180;
  return [-Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)];
}

export function RegistryView({
  flights,
  sites,
  source,
}: {
  flights: StarshipFlightRecord[];
  sites: SiteModel[];
  source: string;
}) {
  const [selectedId, setSelectedId] = useState(flights.find((item) => item.flightNumber === 11)?.id ?? flights[flights.length - 1]?.id ?? "");
  const flight = flights.find((item) => item.id === selectedId) ?? flights[0];
  const siteId = useMemo(() => {
    if (!flight) return null;
    return (
      sites.find((site) => site.pads.some((pad) => pad.id === flight.padId))?.id ??
      sites.find((site) => /starbase|boca/i.test(flight.locationName) && site.name === "Starbase")?.id ??
      null
    );
  }, [flight, sites]);
  const tones = useMemo(() => {
    const map: Record<string, "red" | "cyan"> = {};
    for (const site of sites) map[site.id] = site.name === "Starbase" ? "red" : "cyan";
    return map;
  }, [sites]);

  if (!flight) return <p className="text-mist">No integrated Starship flights are in the Launch Library record.</p>;

  const orbitBits = [
    flight.orbit.name,
    flight.orbit.apogeeKm != null ? `apogee ${flight.orbit.apogeeKm} km` : null,
    flight.orbit.perigeeKm != null ? `perigee ${flight.orbit.perigeeKm} km` : null,
    flight.orbit.inclinationDeg != null ? `inclination ${flight.orbit.inclinationDeg}°` : null,
    flight.orbit.statedAltitudeKm != null ? `stated altitude ${flight.orbit.statedAltitudeKm} km` : null,
  ].filter(Boolean);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="relative h-[68vh] min-h-[420px] overflow-hidden rounded-3xl border border-flare/30">
        <GlobeCanvas
          sites={sites}
          tones={tones}
          selected={siteId}
          focus={focusOf(flight.latitude, flight.longitude)}
          trackLaunch={null}
          trackPoints={flight.track}
          onSelect={() => undefined}
        />
        <div className="pointer-events-none absolute inset-x-3 bottom-3 rounded-2xl border border-flare/40 bg-[#14060a]/85 p-3 text-sm backdrop-blur">
          <p className="font-mono text-[10px] tracking-[0.2em] text-flare">FLIGHT {flight.flightNumber} · APPROXIMATE</p>
          <p className="mt-1 text-white/80">{flight.trajectoryNote}</p>
          <p className="mt-2 text-mist">
            Orbit: {orbitBits.join(" · ") || "Launch Library did not publish apogee, perigee, or inclination."}
          </p>
          <p className="mt-1 text-mist">
            Over land: {flight.overflown.length ? flight.overflown.map((country) => country.name).join(", ") : "none on this approximate track"}
          </p>
        </div>
      </div>
      <div className="max-h-[68vh] space-y-2 overflow-y-auto pr-1">
        <p className="font-mono text-[10px] tracking-[0.16em] text-mist">{source === "live" ? "Live Launch Library" : "Launch Library snapshot"}</p>
        {flights.map((item) => {
          const active = item.id === flight.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              className={`w-full rounded-2xl border p-3 text-left ${active ? "border-flare bg-flare/10" : "border-white/10"}`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-lg text-flare">Flight {item.flightNumber}</span>
                <span className="font-mono text-[10px] uppercase tracking-wide text-mist">{item.status.abbrev}</span>
              </div>
              <p className="text-xs text-mist">
                {formatWhen(item)} · {item.padName}
              </p>
              <p className="mt-1 text-sm">
                {item.boosterSerial ?? "Booster not listed"} · {item.shipSerial ?? "Ship not listed"}
              </p>
              <p className="mt-1 text-xs text-white/75">
                Booster {recoveryLabel[item.boosterRecovery.kind]} · Ship {recoveryLabel[item.shipReentry.kind]}
              </p>
              <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-mist">{item.outcomeSummary}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
