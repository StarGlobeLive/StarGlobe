"use client";

import {
  approximateTrajectory,
  formatWhen,
  missionShortName,
  nextFromSite,
  pickNextLaunch,
  vehicleHue,
  type LaunchSummary,
} from "@starglobe/data";
import { countriesAlong } from "@starglobe/data/overflight";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Countdown } from "@/components/countdown";
import { ShareBar } from "@/components/share-bar";
import { StatusPill } from "@/components/status-pill";
import { Ticker } from "@/components/ticker";
import { VisibilityPanel } from "@/components/visibility-panel";
import { Button } from "@/components/ui/button";
import { useScreenLabels } from "./label-bus";
import type { SiteModel } from "./types";

function focusOf(site: SiteModel): [number, number, number] {
  const phi = ((90 - site.latitude) * Math.PI) / 180;
  const theta = ((site.longitude + 180) * Math.PI) / 180;
  return [-Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)];
}

const GlobeCanvas = dynamic(() => import("./globe-canvas").then((mod) => mod.GlobeCanvas), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-ink" />,
});

function coord(value: number, positive: string, negative: string) {
  const hemi = value >= 0 ? positive : negative;
  return `${Math.abs(value).toFixed(3)}° ${hemi}`;
}

export function GlobeExperience({
  sites,
  launches,
  fetchedAt,
  source,
}: {
  sites: SiteModel[];
  launches: LaunchSummary[];
  fetchedAt: string;
  source: "live" | "snapshot";
}) {
  const [now, setNow] = useState<number | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [showTrack, setShowTrack] = useState(true);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);
  const clock = now ?? Date.parse(fetchedAt);
  const next = pickNextLaunch(launches, clock);
  const site = sites.find((item) => item.id === selected) ?? null;
  const siteNext = site ? nextFromSite(site, launches, clock) : null;
  const tracked = showTrack ? siteNext ?? next : null;
  const tones = useMemo(() => {
    const map: Record<string, "red" | "cyan"> = {};
    for (const item of sites) {
      const upcoming = nextFromSite(item, launches, clock);
      map[item.id] = upcoming && vehicleHue(upcoming.vehicle.family) === "red" ? "red" : "cyan";
    }
    return map;
  }, [sites, launches, clock]);
  const focus = site ? focusOf(site) : null;
  const labels = useScreenLabels();
  const overflown = useMemo(() => {
    if (!tracked || !Number.isFinite(tracked.pad.latitude)) return [];
    return countriesAlong(approximateTrajectory(tracked).points);
  }, [tracked]);
  const trackPoints = useMemo(() => (tracked ? approximateTrajectory(tracked).points : []), [tracked]);

  return (
    <div className="absolute inset-0">
      <GlobeCanvas
        sites={sites}
        tones={tones}
        selected={selected}
        focus={focus}
        trackLaunch={tracked}
        onSelect={(id) => setSelected(id || null)}
      />
      <div className="pointer-events-none absolute inset-0">
        {labels.map((label) => (
          <button
            key={label.id}
            type="button"
            className="pointer-events-auto absolute font-mono text-[10px] tracking-[0.18em]"
            style={{
              left: label.x,
              top: label.y,
              transform: "translate(10px, -50%)",
              opacity: label.visible ? 1 : 0,
              color: label.hot ? "#ff6677" : "#b7f6ff",
            }}
            onClick={() => setSelected(label.id)}
          >
            {label.name}
          </button>
        ))}
        <div className="pointer-events-none absolute inset-4 hidden md:block">
          <span className="absolute left-0 top-14 h-8 w-8 border-l border-t border-cyan/40" />
          <span className="absolute right-0 top-14 h-8 w-8 border-r border-t border-cyan/40" />
          <span className="absolute bottom-10 left-0 h-8 w-8 border-b border-l border-cyan/40" />
          <span className="absolute bottom-10 right-0 h-8 w-8 border-b border-r border-cyan/40" />
        </div>
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_50%,rgba(3,6,12,0.72)_100%)]" />
        {next ? (
          <section className="pointer-events-auto absolute left-3 top-16 w-[min(100%-1.5rem,22rem)] rounded-3xl border border-cyan/20 bg-[#07111d]/75 p-4 backdrop-blur-md md:left-6 md:top-20">
            <p className="font-mono text-[10px] tracking-[0.28em] text-cyan/80">NEXT LAUNCH</p>
            <h1 className={`mt-1 text-2xl leading-tight ${vehicleHue(next.vehicle.family) === "red" ? "text-flare" : "text-white"}`}>
              {missionShortName(next.name)}
            </h1>
            <p className="mt-1 text-sm text-mist">
              {next.pad.name} · {formatWhen(next)}
            </p>
            <Countdown net={next.net} precision={next.netPrecision} className="mt-3" />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <StatusPill abbrev={next.status.abbrev} />
              <Button asChild size="sm" variant="ghost">
                <Link href={`/launches/${next.slug}`}>Mission file</Link>
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  const match = sites.find((item) => item.pads.some((pad) => pad.id === next.pad.id));
                  if (match) setSelected(match.id);
                }}
              >
                Fly to pad
              </Button>
            </div>
          </section>
        ) : null}
        {site ? (
          <section className="pointer-events-auto absolute inset-x-3 bottom-12 rounded-3xl border border-cyan/25 bg-[#071018]/82 p-4 backdrop-blur-xl md:inset-x-auto md:right-6 md:bottom-16 md:w-[400px]">
            <p className="font-mono text-[10px] tracking-[0.28em] text-cyan/80">LAUNCH SITE</p>
            <h2 className="mt-1 text-4xl tracking-tight">{site.name}</h2>
            <p className="text-cyan">{site.region}</p>
            <p className="mt-3 text-sm leading-relaxed text-white/75">{site.description}</p>
            <p className="mt-3 font-mono text-xs text-white/55">
              {coord(site.latitude, "N", "S")}, {coord(site.longitude, "E", "W")}
            </p>
            <p className="mt-1 text-xs text-mist">{site.spacexLaunches} SpaceX flights logged from these pads</p>
            <p className="mt-4 font-mono text-[10px] tracking-[0.22em] text-white/45">NEXT FROM THIS SITE</p>
            {siteNext ? (
              <Link href={`/launches/${siteNext.slug}`} className={`mt-1 block text-lg ${vehicleHue(siteNext.vehicle.family) === "red" ? "text-flare" : "text-cyan"}`}>
                {missionShortName(siteNext.name)} · {formatWhen(siteNext)}
              </Link>
            ) : (
              <p className="mt-1 text-sm text-mist">Nothing dated from this site.</p>
            )}
            {overflown.length ? (
              <p className="mt-3 text-xs leading-relaxed text-mist">
                Approximate track crosses {overflown.map((country) => country.name).join(", ")}.
              </p>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="ghost" onClick={() => setShowTrack((value) => !value)}>
                {showTrack ? "Hide track" : "Show track"}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSelected(null)}>
                Close
              </Button>
            </div>
            {tracked ? (
              <div className="mt-3">
                <VisibilityPanel track={trackPoints} />
                <p className="mt-2 text-[11px] leading-relaxed text-white/45">Tracks are approximate, drawn from orbit type and a standard launch azimuth.</p>
              </div>
            ) : null}
          </section>
        ) : null}
        <p className="absolute bottom-12 left-3 hidden max-w-xs text-[10px] leading-relaxed text-white/40 md:block">
          {source === "live" ? "Live Launch Library feed" : "Cached Launch Library snapshot"} · {fetchedAt.slice(0, 16).replace("T", " ")} UTC
          <br />
          Unofficial. Not affiliated with SpaceX.
        </p>
      </div>
      <div className="absolute inset-x-0 bottom-0 z-20">
        <Ticker launches={launches} />
      </div>
    </div>
  );
}
