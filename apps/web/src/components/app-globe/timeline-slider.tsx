"use client";

import { autoCameraShot, formatReplayClock, replayProfileFor, replayTimelineChips, shotLabel, t as tx, type LaunchSummary } from "@starglobe/data";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { autoCamera, getReplaySnapshot, replayClock, seekReplay, subscribeReplay } from "./replay-clock";

/** Replay timeline: drag to scrub, tap a chip to jump. Live mode is progress only and cannot scrub into the future. */
export function TimelineSlider({ launch, live = false }: { launch: LaunchSummary; live?: boolean }) {
  const profile = useMemo(() => replayProfileFor(launch), [launch]);
  const chips = useMemo(() => replayTimelineChips(profile, launch), [profile, launch]);
  const snap = useSyncExternalStore(subscribeReplay, getReplaySnapshot, getReplaySnapshot);
  const track = useRef<HTMLDivElement>(null);
  const lastSeek = useRef(0);
  const readOnly = live;
  const start = live ? -60 : 0;
  const span = Math.max(1, profile.durationSec - start);
  const frac = Math.min(1, Math.max(0, (snap.tSec - start) / span));

  const seekAt = (clientX: number, force: boolean) => {
    if (readOnly || !track.current) return;
    const now = performance.now();
    if (!force && now - lastSeek.current < 40) return;
    lastSeek.current = now;
    const rect = track.current.getBoundingClientRect();
    const k = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)));
    seekReplay(profile, start + k * span);
  };

  return (
    <div className="mt-2" data-ui="timeline-slider">
      <div
        ref={track}
        role="slider"
        aria-label="Replay timeline"
        aria-valuemin={start}
        aria-valuemax={profile.durationSec}
        aria-valuenow={Math.round(snap.tSec)}
        aria-readonly={readOnly}
        className={`relative h-7 touch-none ${readOnly ? "" : "cursor-pointer"}`}
        onPointerDown={(event) => {
          if (readOnly) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          seekAt(event.clientX, true);
        }}
        onPointerMove={(event) => {
          if (readOnly || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
          seekAt(event.clientX, false);
        }}
        onPointerUp={(event) => {
          if (readOnly) return;
          seekAt(event.clientX, true);
        }}
      >
        <div className="absolute inset-x-0 top-3 h-1 rounded-full bg-white/15" />
        <div className="absolute left-0 top-3 h-1 rounded-full bg-cyan" style={{ width: `${frac * 100}%` }} />
        {chips.map((chip) => (
          <span
            key={chip.id}
            className="absolute top-2 h-3 w-px bg-white/50"
            style={{ left: `${((chip.tSec - start) / span) * 100}%` }}
          />
        ))}
        <span className="absolute top-1.5 h-4 w-4 -translate-x-1/2 rounded-full border border-white/80 bg-cyan shadow" style={{ left: `${frac * 100}%` }} />
      </div>
      <div className="flex gap-1 overflow-x-auto pb-1">
        {chips.map((chip) => (
          <button
            key={chip.id}
            type="button"
            disabled={readOnly}
            onClick={() => {
              if (!readOnly) seekReplay(profile, chip.tSec);
            }}
            className="shrink-0 rounded-full border border-white/15 px-2 py-0.5 text-[10px] text-mist hover:text-white disabled:opacity-60"
            title={chip.met ? `SpaceX ${chip.met}` : tx("est.")}
          >
            {tx(chip.label)}
            <span className="ml-1 font-mono text-white/60">{chip.met ? chip.met : `${formatReplayClock(chip.tSec)} ${tx("est.")}`}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Current auto-camera shot, hidden while the user controls the camera. */
export function ShotLabel({ launch }: { launch: LaunchSummary }) {
  const profile = useMemo(() => replayProfileFor(launch), [launch]);
  const snap = useSyncExternalStore(subscribeReplay, getReplaySnapshot, getReplaySnapshot);
  const [, setTick] = useState(0);
  const [shown, setShown] = useState("");
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 250);
    return () => window.clearInterval(id);
  }, []);
  const manual = !autoCamera.enabled || autoCamera.userTookOver;
  const confirmed = replayClock.sim || !replayClock.live || replayClock.liftoffConfirmed;
  const label = shotLabel(profile, autoCameraShot(profile, snap.tSec, confirmed));
  useEffect(() => {
    if (manual) {
      setVisible(false);
      return;
    }
    if (label !== shown) {
      setShown(label);
      setVisible(false);
      const id = window.setTimeout(() => setVisible(true), 40);
      return () => window.clearTimeout(id);
    }
    setVisible(true);
  }, [label, manual, shown]);
  if (manual || !profile.id.startsWith("starship")) return null;
  return (
    <span
      className="pointer-events-none rounded-full border border-cyan/30 bg-[rgba(5,12,22,0.72)] px-2.5 py-0.5 font-mono text-[10px] tracking-[0.18em] text-cyan transition-opacity duration-500"
      style={{ opacity: visible ? 1 : 0 }}
      data-ui="shot-label"
    >
      {tx(shown || label)}
    </span>
  );
}
