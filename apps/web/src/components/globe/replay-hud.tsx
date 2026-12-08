"use client";

import { boosterProgress, formatReplayClock, replayCaption, sampleReplay, type LaunchSummary, type ReplayProfile } from "@starglobe/data";
import { useSyncExternalStore } from "react";
import { getReplaySnapshot, replayClock, seekReplay, subscribeReplay, type ReplaySpeed } from "./replay-clock";

function arcPoint(t: number) {
  const u = Math.min(1, Math.max(0, t));
  const x = 16 + u * 68;
  const y = 74 - Math.sin(u * Math.PI) * 46;
  return { x, y };
}

function ReplaySketch({ profile, tSec, playing, reduce }: { profile: ReplayProfile; tSec: number; playing: boolean; reduce: boolean }) {
  const sample = reduce ? sampleReplay(profile, 0) : sampleReplay(profile, tSec);
  const color = profile.accent === "red" ? "#ff3348" : "#7ef0ff";
  const climb = Math.min(1, sample.altKm / 230);
  const rocket = arcPoint(climb);
  const progress = boosterProgress(profile, sample.tSec);
  const sep = arcPoint(Math.min(1, sampleReplay(profile, profile.separationSec).altKm / 230));
  const home = profile.boosterReturn === "ship" || profile.boosterReturn === "splash" ? { x: 62, y: 70 } : { x: 22, y: 72 };
  const booster = {
    x: sep.x + (home.x - sep.x) * progress,
    y: sep.y + (home.y - sep.y) * progress,
  };
  const burning = !reduce && playing && (sample.tSec < profile.separationSec || sample.boosterFlame);
  const flicker = burning ? 0.45 + 0.55 * ((Math.floor(sample.tSec * 8) % 2) === 0 ? 1 : 0.35) : 0.7;
  return (
    <svg viewBox="0 0 100 100" className="h-[88px] w-[88px] shrink-0" aria-hidden>
      <circle cx="50" cy="78" r="40" fill="#07131c" stroke="#7ef0ff" strokeWidth="1.2" />
      <path d="M14 74c18-28 54-28 72 6" fill="none" stroke={color} strokeOpacity="0.45" strokeWidth="1" />
      {sample.separated ? <circle cx={booster.x} cy={booster.y} r="2.2" fill={color} /> : null}
      {sample.boosterFlame && !reduce ? (
        <path d={`M${booster.x} ${booster.y + 3} l2 5 l-4 0 z`} fill="#ffb15a" opacity={flicker} />
      ) : null}
      <g transform={`translate(${rocket.x} ${rocket.y}) rotate(${sample.flip ? 180 : climb * 40 - 20})`}>
        {burning ? <path d="M0 4 l1.6 5 h-3.2 z" fill={color} opacity={flicker} /> : null}
        <path d="M0 -5 l3.2 8 h-6.4 z" fill={color} />
      </g>
    </svg>
  );
}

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
    <section className="hud-glass pointer-events-auto absolute inset-x-3 bottom-14 z-30 max-h-[48dvh] overflow-y-auto rounded-3xl p-3 md:inset-x-auto md:right-6 md:w-[420px] md:p-4">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[10px] tracking-[0.22em] text-cyan/80">{replayCaption(launch).toUpperCase()}</p>
          <h2 className={`mt-1 text-[18px] leading-tight md:text-[22px] ${accent}`}>{profile.label}</h2>
        </div>
        <ReplaySketch profile={profile} tSec={snap.tSec} playing={snap.playing} reduce={reduce} />
      </div>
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
          <p className={`mt-1 font-mono text-[22px] tracking-tight md:text-[28px] ${accent}`}>{formatReplayClock(snap.tSec)}</p>
          <p className="text-[13px] text-white md:text-[15px]">
            {snap.altKm.toFixed(1)} km
            <span className="ml-2 text-mist">
              {Math.round(snap.speedKmh).toLocaleString("en-US")} km/h · {Math.round(snap.speedMs).toLocaleString("en-US")} m/s
            </span>
          </p>
          <p className={`mt-1 min-h-5 text-[13px] ${snap.callout ? accent : "text-transparent"}`}>{snap.callout || "—"}</p>
          <div className="mt-2 flex flex-wrap gap-1">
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
