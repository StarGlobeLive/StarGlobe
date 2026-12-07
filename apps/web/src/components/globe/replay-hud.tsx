"use client";

import { formatReplayClock, replayCaption, sampleReplay, type LaunchSummary, type ReplayProfile } from "@starglobe/data";
import { useSyncExternalStore } from "react";
import { getReplaySnapshot, replayClock, seekReplay, subscribeReplay, type ReplaySpeed } from "./replay-clock";

export function ReplayHud({
  launch,
  profile,
  reduce,
  onClose,
}: {
  launch: LaunchSummary;
  profile: ReplayProfile;
  reduce: boolean;
  onClose: () => void;
}) {
  const snap = useSyncExternalStore(subscribeReplay, getReplaySnapshot, getReplaySnapshot);
  const accent = profile.accent === "red" ? "text-flare" : "text-cyan";
  const speeds: ReplaySpeed[] = [1, 5, 20];
  return (
    <section className="hud-glass pointer-events-auto absolute inset-x-3 bottom-16 z-30 max-h-[46dvh] overflow-y-auto rounded-3xl p-4 md:inset-x-auto md:right-6 md:w-[400px]">
      <p className="font-mono text-[10px] tracking-[0.22em] text-cyan/80">{replayCaption(launch).toUpperCase()}</p>
      <h2 className={`mt-1 text-[22px] leading-tight ${accent}`}>{profile.label}</h2>
      {reduce ? (
        <ol className="mt-3 space-y-2">
          {profile.events.map((event) => {
            const sample = sampleReplay(profile, event.tSec);
            return (
              <li key={event.id} className="flex items-baseline justify-between gap-3 text-[13px]">
                <span className="text-white">{event.callout}</span>
                <span className="font-mono text-mist">
                  {formatReplayClock(event.tSec)} · {Math.round(sample.altKm)} km
                </span>
              </li>
            );
          })}
        </ol>
      ) : (
        <>
          <p className={`mt-2 font-mono text-[28px] tracking-tight ${accent}`}>{formatReplayClock(snap.tSec)}</p>
          <p className="mt-1 text-[15px] text-white">
            {snap.altKm.toFixed(1)} km
            <span className="ml-3 text-mist">
              {Math.round(snap.speedKmh).toLocaleString("en-US")} km/h · {Math.round(snap.speedMs).toLocaleString("en-US")} m/s
            </span>
          </p>
          <p className={`mt-2 min-h-6 text-[15px] ${snap.callout ? accent : "text-transparent"}`}>{snap.callout || "—"}</p>
          <div className="mt-2 flex gap-1 overflow-x-auto pb-1">
            {profile.events.map((event) => {
              const on = snap.tSec >= event.tSec;
              const hot = snap.eventId === event.id;
              return (
                <span
                  key={event.id}
                  className={`shrink-0 rounded-full px-2 py-1 font-mono text-[10px] tracking-wide ${hot ? "bg-white text-ink" : on ? accent : "text-white/35"}`}
                >
                  {event.label}
                </span>
              );
            })}
          </div>
          <input
            className="mt-3 w-full accent-cyan"
            type="range"
            min={0}
            max={profile.durationSec}
            step={1}
            value={Math.min(profile.durationSec, snap.tSec)}
            aria-label="Scrub replay"
            onChange={(event) => seekReplay(profile, Number(event.target.value))}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="hud-pop rounded-full border border-cyan/30 px-3 py-2 text-sm text-cyan"
              onClick={() => {
                if (replayClock.tSec >= profile.durationSec) replayClock.tSec = 0;
                replayClock.playing = !replayClock.playing;
                seekReplay(profile, replayClock.tSec);
              }}
            >
              {snap.playing ? "Pause" : "Play"}
            </button>
            {speeds.map((speed) => (
              <button
                key={speed}
                type="button"
                className={`rounded-full px-3 py-2 font-mono text-sm ${snap.speed === speed ? "bg-cyan text-ink" : "border border-white/15 text-white"}`}
                onClick={() => {
                  replayClock.speed = speed;
                  seekReplay(profile, replayClock.tSec);
                }}
              >
                {speed}x
              </button>
            ))}
          </div>
        </>
      )}
      <p className="mt-3 text-[11px] text-white/50">Illustrative replay, approximate data</p>
      <button type="button" className="mt-2 text-sm text-mist" onClick={onClose}>
        Close
      </button>
    </section>
  );
}
