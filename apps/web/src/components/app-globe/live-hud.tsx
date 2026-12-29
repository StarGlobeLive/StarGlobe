"use client";

import { ShotLabel, TimelineSlider } from "./timeline-slider";

import { SIM_START_SEC, formatLiveClock, liveMilestoneAt, liveMilestones, missionShortName, simRate, replayProfileFor, liveGate, liftoffConfirmed, liveTSec, newLiftoffWatch, updateLiftoffWatch, type LiveGate, type LiftoffWatch, type LaunchSummary, t as tx, uiLocale } from "@starglobe/data";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { armLive, autoCamera, getReplaySnapshot, replayClock, resumeAutoCamera, setAutoCameraEnabled, setLiveGate, stopReplay, subscribeReplay, tickLiveFallback, type ReplaySpeed } from "./replay-clock";

/**
 * Live Launch mode HUD (web): the top ticker becomes a terminal-count / ascent clock, a bottom glass card carries
 * altitude, speed, sim controls, the webcast link and a 48 px close. Esc, swipe down, or a tap on the globe exits.
 */
export function LiveHud({ launch, sim, onClose }: { launch: LaunchSummary; sim: boolean; onClose: () => void }) {
  const profile = useMemo(() => replayProfileFor(launch), [launch]);
  const marks = useMemo(() => liveMilestones(profile), [profile]);
  const snap = useSyncExternalStore(subscribeReplay, getReplaySnapshot, getReplaySnapshot);
  const t = snap.live ? snap.tSec : sim ? SIM_START_SEC : -60;
  const milestone = liveMilestoneAt(profile, t);
  const [webcast, setWebcast] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ text: string; key: number } | null>(null);
  const touch = useRef<number | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    armLive(profile, { sim, netMs: Date.parse(launch.net), startSec: SIM_START_SEC, confirmed: liftoffConfirmed(launch) });
    return () => stopReplay();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launch.id, sim]);

  // Liftoff confirmation: follow holds, recycles and late liftoff instead of the scheduled clock.
  const watchRef = useRef<LiftoffWatch>(newLiftoffWatch(launch));
  const [gate, setGate] = useState<LiveGate>(sim ? "flying" : liveGate(launch));
  useEffect(() => {
    if (sim) return;
    if (watchRef.current.id !== launch.id) watchRef.current = newLiftoffWatch(launch);
    const apply = () => {
      const now = Date.now();
      const w = updateLiftoffWatch(watchRef.current, launch, now);
      watchRef.current = w;
      const g = w.liftoffMs !== null ? "flying" : liveGate(launch, now);
      setGate((prev) => (prev === g ? prev : g));
      const confirmed = w.liftoffMs !== null;
      const frozen = !confirmed && (g === "hold" || g === "scrubbed");
      const frozenTSec = g === "hold" && w.heldSinceMs !== null ? Math.min(-0.05, (w.heldSinceMs - Date.parse(launch.net)) / 1000) : Math.min(-0.05, liveTSec(launch, now));
      setLiveGate({ confirmed, frozen, frozenTSec, anchorMs: w.liftoffMs ?? 0 });
      if (!confirmed) replayClock.netMs = Date.parse(launch.net);
    };
    apply();
    const id = setInterval(apply, 500);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launch.id, launch.net, launch.status?.abbrev, sim]);

  // Keep the clock moving when the 3D scene is not running (reduced motion or the flat fallback globe).
  useEffect(() => {
    const timer = setInterval(() => {
      tickLiveFallback(profile, replayClock.auto ? simRate(replayClock.tSec, profile.durationSec) : replayClock.speed, 0.25);
    }, 250);
    return () => clearInterval(timer);
  }, [profile]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (sim) return;
    let alive = true;
    fetch(`/api/launches/${encodeURIComponent(launch.slug)}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { vidUrls?: { url?: string }[] } | null) => {
        const url = data?.vidUrls?.find((item) => item?.url)?.url;
        if (alive && url) setWebcast(url);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [launch.slug, sim]);

  const prev = useRef<number | null>(null);
  useEffect(() => {
    if (!snap.live) return;
    const before = prev.current;
    prev.current = t;
    if (before === null || t <= before || t - before > 30) return;
    for (const mark of marks) {
      if (mark.banner && before < mark.tSec && t >= mark.tSec) setBanner({ text: mark.banner, key: Date.now() });
    }
  }, [t, snap.live, marks]);

  useEffect(() => {
    if (!banner) return;
    const id = setTimeout(() => setBanner(null), 3400);
    return () => clearTimeout(id);
  }, [banner]);

  const counting = t < 0;
  const done = t >= profile.durationSec - 0.5;
  const startSec = sim ? SIM_START_SEC : -60;
  const pct = Math.min(100, Math.max(0, ((t - startSec) / (profile.durationSec - startSec)) * 100));
  const red = profile.accent === "red";
  const speeds: (ReplaySpeed | "auto")[] = ["auto", 1, 5, 15];
  const holdLabel = !sim && gate === "hold" ? "HOLD" : !sim && gate === "awaiting" ? "AWAITING LIFTOFF CONFIRMATION" : !sim && gate === "scrubbed" ? "SCRUBBED · NO LIFTOFF" : null;
  const label = holdLabel ?? (done ? "MISSION COMPLETE" : milestone?.label ?? "TERMINAL COUNT");
  const glow = counting ? "0 0 14px rgba(255,40,70,0.9), 0 0 3px rgba(255,68,87,0.8)" : "0 0 14px rgba(126,240,255,0.85)";
  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-2 z-30 flex flex-col items-center px-16" data-ui="live-ticker">
        <span className="flex items-center gap-1.5">
          <span className={`h-2 w-2 animate-pulse rounded-full ${sim ? "bg-cyan" : "bg-flare"}`} />
          <span className={`font-mono text-[10px] font-bold tracking-[0.3em] ${sim ? "text-cyan" : "text-[#ff6b84]"}`}>{sim ? "SIMULATION" : "LIVE"}</span>
        </span>
        <span key={milestone?.id ?? "none"} className="live-pop mt-0.5 text-[14px] font-extrabold tracking-[0.22em] text-white sm:text-[16px]" style={{ textShadow: "0 0 8px rgba(126,240,255,0.6)" }}>
          {label}
        </span>
        <span className={`mt-0.5 font-mono text-[28px] font-bold leading-none tabular-nums sm:text-[34px] ${counting ? "text-flare" : "text-white"}`} style={{ textShadow: glow }}>
          {formatLiveClock(t)}
        </span>
        <span className="mt-1 max-w-full truncate text-xs text-mist">{missionShortName(launch.name)}</span>
      </div>

      {banner ? (
        <div key={banner.key} className="live-banner pointer-events-none absolute inset-x-0 top-[38%] z-30 flex justify-center px-6">
          <span className="rounded-3xl border border-[rgba(255,214,120,0.6)] bg-[rgba(30,20,6,0.55)] px-6 py-3 text-xl font-extrabold tracking-[0.16em] text-[#ffe3a3] backdrop-blur-md" style={{ textShadow: "0 0 14px rgba(255,190,80,0.9)" }}>
            {banner.text}
          </span>
        </div>
      ) : null}

      <div
        className={`absolute inset-x-2 bottom-[76px] z-20 rounded-3xl border bg-[rgba(5,12,22,0.82)] p-3 shadow-[0_0_30px_rgba(0,0,0,0.5)] backdrop-blur-xl md:inset-x-auto md:left-4 md:w-[360px] ${counting ? "border-flare/45" : "border-cyan/30"}`}
        data-ui="live-hud"
        onTouchStart={(event) => {
          touch.current = event.touches[0]?.clientY ?? null;
        }}
        onTouchEnd={(event) => {
          const start = touch.current;
          const end = event.changedTouches[0]?.clientY;
          if (start !== null && end !== undefined && end - start > 60) onClose();
          touch.current = null;
        }}
      >
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <div className={`font-mono text-[10px] tracking-[0.2em] ${red ? "text-warm" : "text-cyan"}`}>{sim ? "SIMULATED LIVE LAUNCH" : "LIVE LAUNCH MODE"}</div>
            <div className="text-sm tabular-nums text-white/90">
              {counting ? "On the pad" : `${snap.altKm.toFixed(0)} km · ${Math.round(snap.speedKmh).toLocaleString(uiLocale())} km/h`}
            </div>
          </div>
          {webcast ? (
            <a href={webcast} target="_blank" rel="noreferrer" className="rounded-full bg-flare/85 px-3 py-2 text-xs font-bold text-white hover:bg-flare">
              {tx("▶ Watch live")}
            </a>
          ) : null}
          <button type="button" onClick={onClose} aria-label={tx("Exit live launch mode")} className="grid h-12 w-12 place-items-center rounded-full bg-white/10 text-lg text-white hover:bg-white/20">
            ✕
          </button>
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
          <div className={`h-full ${counting ? "bg-flare" : red ? "bg-warm" : "bg-cyan"}`} style={{ width: `${pct}%` }} />
        </div>
        {sim ? (
          <div className="mt-2 flex items-center gap-1.5">
            {speeds.map((speed) => {
              const on = speed === "auto" ? snap.auto : !snap.auto && snap.speed === speed;
              return (
                <button
                  key={String(speed)}
                  type="button"
                  onClick={() => {
                    if (speed === "auto") replayClock.auto = true;
                    else {
                      replayClock.auto = false;
                      replayClock.speed = speed;
                    }
                    if (replayClock.tSec >= profile.durationSec) replayClock.tSec = SIM_START_SEC;
                    replayClock.playing = true;
                  }}
                  className={`rounded-full px-2.5 py-1 font-mono text-xs ${on ? "bg-cyan text-ink" : "text-mist hover:text-white"}`}
                >
                  {speed === "auto" ? "Auto" : `${speed}×`}
                </button>
              );
            })}
            <button type="button" onClick={() => armLive(profile, { sim: true, netMs: 0, startSec: SIM_START_SEC })} className="rounded-full px-2.5 py-1 text-xs text-mist hover:text-white" aria-label={tx("Restart simulation")}>
              ↻
            </button>
          </div>
        ) : null}
        <div className="mt-1.5 flex">
        <button
          type="button"
          onClick={() => {
            if (autoCamera.enabled && !autoCamera.userTookOver) setAutoCameraEnabled(false);
            else resumeAutoCamera();
          }}
          className={`rounded-full px-2.5 py-1 text-xs ${autoCamera.enabled && !autoCamera.userTookOver ? "bg-cyan text-ink" : "text-mist hover:text-white"}`}
        >
          Auto camera
        </button>
        </div>
        <div className="mt-1 flex justify-center"><ShotLabel launch={launch} /></div>
        <TimelineSlider launch={launch} live />
        <p className="mt-1.5 text-[10px] text-mist/70">
          {sim ? tx("Demo flight · illustrative timeline") : tx("Synced to the scheduled T-0 · illustrative trajectory")} · {tx("Esc or tap the globe to exit")}
        </p>
      </div>
    </>
  );
}
