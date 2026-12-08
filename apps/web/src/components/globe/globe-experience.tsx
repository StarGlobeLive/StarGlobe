"use client";

import {
  approximateTrajectory,
  countdownParts,
  formatWhen,
  missionShortName,
  pad2,
  nextFromSite,
  pickNextLaunch,
  replayProfileFor,
  vehicleHue,
  type LaunchSummary,
} from "@starglobe/data";
import { countriesAlong } from "@starglobe/data/overflight";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Countdown } from "@/components/countdown";
import { ShareBar } from "@/components/share-bar";
import { StatusPill } from "@/components/status-pill";
import { Ticker } from "@/components/ticker";
import { VisibilityPanel } from "@/components/visibility-panel";
import { Button } from "@/components/ui/button";
import { useScreenLabels } from "./label-bus";
import { armReplay, stopReplay } from "./replay-clock";
import { ReplayHud } from "./replay-hud";
import type { SiteModel } from "./types";

function compactCountdown(net: string, precision: string, now: number) {
  const parts = countdownParts(net, now, precision);
  if (parts.coarse) return parts.past ? "passed" : `${parts.days}d`;
  const sign = parts.past ? "T+" : "T-";
  if (parts.days > 0) return `${sign}${parts.days}d ${pad2(parts.hours)}:${pad2(parts.minutes)}:${pad2(parts.seconds)}`;
  return `${sign}${pad2(parts.hours)}:${pad2(parts.minutes)}:${pad2(parts.seconds)}`;
}

function placeLabel(
  x: number,
  y: number,
  blocks: { left: number; top: number; right: number; bottom: number }[],
  keep: boolean,
) {
  const width = typeof window === "undefined" ? 390 : window.innerWidth;
  const height = typeof window === "undefined" ? 800 : window.innerHeight;
  const hits = blocks.find((block) => x > block.left - 8 && x < block.right - 4 && y > block.top - 8 && y < block.bottom + 4);
  if (hits && !keep) return null;
  let nextX = Math.min(Math.max(x, 8), width - 150);
  let nextY = Math.min(Math.max(y, 68), height - 58);
  if (hits) nextY = Math.min(hits.bottom + 18, height - 58);
  return { x: nextX, y: nextY };
}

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
  const [aimId, setAimId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [showTrack, setShowTrack] = useState(true);
  const [showOrbits, setShowOrbits] = useState(false);
  const [replayOf, setReplayOf] = useState<LaunchSummary | null>(null);
  const [reduce, setReduce] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const cardRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const [blocks, setBlocks] = useState<{ left: number; top: number; right: number; bottom: number }[]>([]);
  useEffect(() => {
    const quiet = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setReduce(quiet);
    setCardOpen(!quiet);
    const slug = new URLSearchParams(window.location.search).get("replay");
    if (!slug) return;
    const match = launches.find((item) => item.slug === slug);
    if (!match) return;
    const pad = sites.find((item) => item.pads.some((entry) => entry.id === match.pad.id));
    if (pad) setSelected(pad.id);
    setReplayOf(match);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) armReplay(replayProfileFor(match), true);
  }, [launches, sites]);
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
  const aimed = site ?? sites.find((item) => item.id === aimId) ?? null;
  const focus = aimed ? focusOf(aimed) : null;
  const labels = useScreenLabels();
  const trackPoints = useMemo(() => (tracked ? approximateTrajectory(tracked).points : []), [tracked]);
  const corridor = useMemo(() => trackPoints.filter((point) => point.tSec <= 25 * 60), [trackPoints]);
  const overflown = useMemo(() => {
    const sample = corridor.length >= 6 ? corridor : trackPoints.slice(0, 40);
    if (!sample.length) return [];
    return countriesAlong(sample);
  }, [corridor, trackPoints]);
  const pulseId = useMemo(() => {
    if (!next) return null;
    return sites.find((item) => item.pads.some((pad) => pad.id === next.pad.id))?.id ?? null;
  }, [next, sites]);
  useEffect(() => {
    const measure = () => {
      const nextBlocks = [cardRef.current, panelRef.current]
        .filter((node): node is HTMLElement => Boolean(node))
        .map((node) => {
          const box = node.getBoundingClientRect();
          return { left: box.left, top: box.top, right: box.right, bottom: box.bottom };
        });
      setBlocks(nextBlocks);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [selected, next]);

  useEffect(() => {
    if (reduce || replayOf || !cardOpen) return;
    const id = window.setTimeout(() => setCardOpen(false), 4800);
    return () => window.clearTimeout(id);
  }, [reduce, replayOf, cardOpen]);
  const watch = (launch: LaunchSummary) => {
    setCardOpen(false);
    setReplayOf(launch);
    if (!reduce) armReplay(replayProfileFor(launch), true);
  };

  return (
    <div className="absolute inset-0">
      <GlobeCanvas
        sites={sites}
        tones={tones}
        selected={selected}
        expanded={expanded}
        focus={focus}
        pulseId={pulseId}
        showOrbits={showOrbits}
        trackLaunch={tracked}
        replayLaunch={reduce ? null : replayOf}
        onSelect={(id) => {
          setSelected(id || null);
          if (!id) setExpanded(null);
        }}
      />
      <div className="pointer-events-none absolute inset-0">
        <svg className="absolute inset-0 h-full w-full">
          {labels.map((label) => {
            const keep = label.siteId === selected || label.siteId === aimId || label.id === expanded;
            const placed = placeLabel(label.x, label.y, blocks, keep);
            if (!placed || label.opacity < 0.25 || !label.leader) return null;
            if (Math.hypot(placed.x - label.anchorX, placed.y - label.anchorY) > 96) return null;
            return (
              <line
                key={label.id}
                x1={label.anchorX}
                y1={label.anchorY}
                x2={placed.x}
                y2={placed.y}
                stroke={label.hot ? "#ff3348" : "#7ef0ff"}
                strokeOpacity={label.opacity * 0.8}
                strokeWidth="1"
              />
            );
          })}
        </svg>
        {labels.map((label) => {
          const keep = label.siteId === selected || label.siteId === aimId || label.id === expanded;
          const placed = placeLabel(label.x, label.y, blocks, keep);
          if (!placed) return null;
          const hidden = label.opacity < 0.25;
          return (
            <button
              key={label.id}
              type="button"
              className="hud-pop absolute flex min-h-11 min-w-11 items-center rounded-full border border-white/10 bg-[rgba(7,17,29,0.72)] px-3 font-mono text-[13px] tracking-[0.12em] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_8px_24px_rgba(0,0,0,0.35)] backdrop-blur-md transition duration-200 hover:shadow-[0_0_18px_rgba(126,240,255,0.35)]"
              style={{
                left: placed.x,
                top: placed.y,
                transform: "translate(0, -50%)",
                opacity: label.opacity,
                pointerEvents: hidden ? "none" : "auto",
                color: label.hot ? "#ff3348" : "#7ef0ff",
              }}
              onClick={() => {
                if (label.cluster) {
                  setExpanded(label.id);
                  setAimId(label.siteId);
                  return;
                }
                setSelected(label.siteId);
              }}
            >
              {label.name}
            </button>
          );
        })}
        <div className="pointer-events-none absolute inset-4 hidden md:block">
          <span className="absolute left-0 top-14 h-8 w-8 border-l border-t border-cyan/40" />
          <span className="absolute right-0 top-14 h-8 w-8 border-r border-t border-cyan/40" />
          <span className="absolute bottom-10 left-0 h-8 w-8 border-b border-l border-cyan/40" />
          <span className="absolute bottom-10 right-0 h-8 w-8 border-b border-r border-cyan/40" />
        </div>
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_50%,rgba(3,6,12,0.72)_100%)]" />
        {next && !site && !replayOf && cardOpen ? (
          <section ref={cardRef} className="hud-glass hud-in pointer-events-auto absolute left-3 top-16 w-[min(100%-1.5rem,22rem)] rounded-3xl p-5 md:left-6 md:top-20">
            <p className="font-mono text-[10px] tracking-[0.28em] text-cyan/80">NEXT LAUNCH</p>
            <h1 className={`mt-2 text-[28px] leading-tight ${vehicleHue(next.vehicle.family) === "red" ? "text-flare" : "text-white"}`}>
              {missionShortName(next.name)}
            </h1>
            <p className="mt-1 text-[15px] text-mist">
              {next.pad.name} · {formatWhen(next)}
            </p>
            <Countdown net={next.net} precision={next.netPrecision} className="mt-3 text-[28px] md:text-4xl" />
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
              <Button size="sm" variant="ghost" onClick={() => setShowOrbits((value) => !value)}>
                {showOrbits ? "Hide orbits" : "ISS / Starlink"}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => watch(next)}>
                Watch replay
              </Button>
            </div>
          </section>
        ) : null}
        {next && !site && !replayOf && !cardOpen ? (
          <button
            type="button"
            className="hud-glass pointer-events-auto absolute left-3 top-16 z-10 max-w-[calc(100%-1.5rem)] truncate rounded-full px-4 py-2 text-left font-mono text-[13px] text-cyan transition duration-300 ease-out"
            onClick={() => setCardOpen(true)}
          >
            {missionShortName(next.name)} · {compactCountdown(next.net, next.netPrecision, clock)}
          </button>
        ) : null}
        {site && !replayOf ? (
          <section ref={panelRef} className="hud-glass pointer-events-auto absolute inset-x-3 bottom-16 max-h-[42dvh] overflow-y-auto rounded-3xl p-5 md:inset-x-auto md:right-6 md:bottom-16 md:max-h-[70dvh] md:w-[400px]">
            <p className="font-mono text-[10px] tracking-[0.28em] text-cyan/80">LAUNCH SITE</p>
            <h2 className="mt-2 text-[32px] leading-none tracking-tight md:text-[40px]">{site.name}</h2>
            <p className="text-cyan">{site.region}</p>
            <p className="mt-3 text-[15px] leading-relaxed text-white/75">{site.description}</p>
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
              {siteNext ? (
                <Button size="sm" variant="ghost" onClick={() => watch(siteNext)}>
                  Watch replay
                </Button>
              ) : null}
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
      {replayOf ? (
        <ReplayHud
          launch={replayOf}
          profile={replayProfileFor(replayOf)}
          reduce={reduce}
          onClose={() => {
            stopReplay();
            setReplayOf(null);
          }}
        />
      ) : null}
      <div className="absolute inset-x-0 bottom-0 z-20">
        <Ticker launches={launches} />
      </div>
    </div>
  );
}
