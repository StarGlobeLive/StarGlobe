"use client";

import { ALERT_OFFSETS, LAUNCH_DAY_TEXT, alertsSuggested, countdownParts, formatLiveClock, formatWhen, missionShortName, orbitalMissionProgress, pad2, pickLaunchDay, pickMissionControlLaunch, preciseForAlerts, rememberNets, type LaunchDayKind, type LaunchSummary, type NetMemory } from "@starglobe/data";
import { useEffect, useState, useSyncExternalStore } from "react";

// Launch-day mode on the web: per-launch "Notify me" (stored in this browser), browser notifications while the
// page is open, and a launch-day banner with GO / HOLD / SCRUB. All copy lives in LAUNCH_DAY_TEXT (@starglobe/data).

const WATCH_KEY = "starglobe:watch:v1";
const FIRED_KEY = "starglobe:fired:v1";
const NETS_KEY = "starglobe:nets:v1";

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full or blocked: alerts simply stay session-only
  }
}

let watched: ReadonlySet<string> | null = null;
const empty: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();
function getWatched() {
  if (!watched) {
    const list = readJson<unknown>(WATCH_KEY, []);
    watched = new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : []);
  }
  return watched;
}
function subscribeWatched(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
function setWatched(id: string, on: boolean) {
  const next = new Set(getWatched());
  if (on) next.add(id);
  else next.delete(id);
  watched = next;
  writeJson(WATCH_KEY, [...next]);
  listeners.forEach((listener) => listener());
}
export function useWatched() {
  return useSyncExternalStore(subscribeWatched, getWatched, () => empty);
}

function permission(): NotificationPermission | "unsupported" {
  return typeof window !== "undefined" && "Notification" in window ? Notification.permission : "unsupported";
}

export function NotifyButton({ launch }: { launch: LaunchSummary }) {
  const set = useWatched();
  const on = set.has(launch.id);
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">("default");
  useEffect(() => setPerm(permission()), []);
  const precise = preciseForAlerts(launch);
  const suggested = alertsSuggested(launch);
  const toggle = async () => {
    const next = !on;
    setWatched(launch.id, next);
    if (next && permission() === "default") {
      try {
        setPerm(await Notification.requestPermission());
      } catch {
        setPerm(permission());
      }
    }
  };
  return (
    <div className="rounded-2xl border border-cyan/20 bg-white/[0.03] p-3" data-ui="notify-me">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggle}
          aria-pressed={on}
          className={on ? "rounded-full bg-cyan px-3 py-1.5 text-sm font-medium text-ink" : "rounded-full border border-cyan/60 px-3 py-1.5 text-sm text-cyan hover:bg-cyan/10"}
        >
          🔔 {on ? LAUNCH_DAY_TEXT.notifying : LAUNCH_DAY_TEXT.notifyMe}
        </button>
        {suggested && !on ? <span className="rounded-full border border-warm/50 px-2 py-0.5 font-mono text-[10px] tracking-[0.14em] text-warm">{LAUNCH_DAY_TEXT.suggested.toUpperCase()}</span> : null}
      </div>
      <p className="mt-1.5 text-xs text-mist">{LAUNCH_DAY_TEXT.offsetsLine}</p>
      {suggested && !on ? <p className="text-xs text-warm/90">{LAUNCH_DAY_TEXT.suggestedHint}</p> : null}
      {on && !precise ? <p className="text-xs text-mist">{LAUNCH_DAY_TEXT.needPrecise}</p> : null}
      {on ? <p className="text-xs text-mist">{perm === "denied" || perm === "unsupported" ? LAUNCH_DAY_TEXT.webNotifyDenied : LAUNCH_DAY_TEXT.webNotifyOpenOnly}</p> : null}
    </div>
  );
}

/** Fires each alert once (per NET) while the page is open; a late page load still shows a missed alert within 10 min. */
export function useBrowserAlerts(launches: LaunchSummary[]) {
  const set = useWatched();
  useEffect(() => {
    if (!set.size) return;
    const tick = () => {
      if (permission() !== "granted") return;
      const fired = readJson<Record<string, number>>(FIRED_KEY, {});
      const now = Date.now();
      let changed = false;
      for (const launch of launches) {
        if (!set.has(launch.id) || !preciseForAlerts(launch)) continue;
        const net = Date.parse(launch.net);
        if (!Number.isFinite(net)) continue;
        for (const offset of ALERT_OFFSETS) {
          const at = net - offset.ms;
          const key = launch.id + ":" + offset.id + ":" + launch.net;
          if (now < at || now - at > 10 * 60_000 || fired[key]) continue;
          fired[key] = now;
          changed = true;
          try {
            new Notification(offset.title + " · " + missionShortName(launch.name), { body: LAUNCH_DAY_TEXT.alertBody(launch.vehicle.name, launch.pad.name), tag: key });
          } catch {
            // some mobile browsers only allow notifications from a service worker
          }
        }
      }
      if (changed) {
        for (const key of Object.keys(fired)) if (now - (fired[key] ?? 0) > 7 * 86_400_000) delete fired[key];
        writeJson(FIRED_KEY, fired);
      }
    };
    tick();
    const id = window.setInterval(tick, 15_000);
    return () => window.clearInterval(id);
  }, [launches, set]);
}

const KIND_CLASS: Record<LaunchDayKind, string> = {
  go: "border-[#6dffa8] text-[#6dffa8]",
  hold: "border-[#ffd36b] text-[#ffd36b]",
  scrub: "border-[#ff6b6b] text-[#ff6b6b]",
  tbc: "border-cyan text-cyan",
  liftoff: "border-warm text-warm",
  done: "border-mist text-mist",
};

function countdown(launch: LaunchSummary, now: number) {
  const parts = countdownParts(launch.net, now, launch.netPrecision);
  if (!Number.isFinite(parts.totalSec) || parts.coarse) return formatWhen(launch);
  return "T" + (parts.past ? "+" : "-") + pad2(parts.hours + parts.days * 24) + ":" + pad2(parts.minutes) + ":" + pad2(parts.seconds);
}


interface StarbaseFeed {
  readinessPct?: number;
  webcasts?: { url: string; title: string; official: boolean }[];
  fallbackStreams?: { label: string; url: string }[];
  weather?: { tempC: number | null; windKmh: number | null; rainPct: number | null; summary: string } | null;
}

function useStarbaseFeed(active: boolean) {
  const [feed, setFeed] = useState<StarbaseFeed | null>(null);
  useEffect(() => {
    if (!active) return;
    let alive = true;
    const load = () => {
      fetch("/api/starbase")
        .then((r) => (r.ok ? r.json() : null))
        .then((d: StarbaseFeed | null) => {
          if (alive && d) setFeed(d);
        })
        .catch(() => undefined);
    };
    load();
    const id = window.setInterval(load, 5 * 60_000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [active]);
  return feed;
}

function shortDuration(sec: number) {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function LaunchDayBanner({ launches, onOpen }: { launches: LaunchSummary[]; onOpen: (launch: LaunchSummary) => void }) {
  const set = useWatched();
  useBrowserAlerts(launches);
  const [memory, setMemory] = useState<Record<string, NetMemory>>({});
  const [now, setNow] = useState(0);
  useEffect(() => {
    const next = rememberNets(readJson<Record<string, NetMemory>>(NETS_KEY, {}), launches);
    writeJson(NETS_KEY, next);
    setMemory(next);
  }, [launches]);
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const mc = now ? pickMissionControlLaunch(launches, now) : null;
  const showMc = Boolean(mc && (mc.phase === "prelaunch" || mc.phase === "orbital"));
  const starbase = useStarbaseFeed(showMc);
  if (!now) return null;
  if (mc && (mc.phase === "prelaunch" || mc.phase === "orbital")) {
    const streamUrl = starbase?.webcasts?.[0]?.url ?? starbase?.fallbackStreams?.[0]?.url ?? "https://x.com/SpaceX";
    const w = starbase?.weather;
    const wxParts = w
      ? [
          w.tempC !== null ? `${Math.round(w.tempC)}°C` : null,
          w.windKmh !== null ? `${Math.round(w.windKmh)} km/h` : null,
          w.rainPct !== null ? `${Math.round(w.rainPct)}% rain` : null,
        ].filter(Boolean).join(" · ")
      : null;
    if (mc.phase === "orbital") {
      const orb = orbitalMissionProgress(mc.tSec);
      return (
        <div className="pointer-events-none absolute inset-x-0 top-[52px] z-30 flex justify-center px-3 sm:px-16" data-ui="mission-control-banner">
          <div className="pointer-events-auto flex max-w-full flex-wrap items-center gap-2 rounded-2xl border border-cyan/45 bg-[rgba(5,12,22,0.88)] px-3 py-1.5 shadow-[0_0_24px_rgba(0,0,0,0.55)] backdrop-blur-xl">
            <span className="h-2 w-2 animate-pulse rounded-full bg-cyan" />
            <span className="font-mono text-[9px] font-bold tracking-[0.2em] text-cyan">{orb.phaseLabel}</span>
            <button type="button" onClick={() => onOpen(mc.launch)} className="truncate text-left text-xs text-white/95 hover:text-cyan">
              {missionShortName(mc.launch.name)} · <span className="font-mono">{formatLiveClock(mc.tSec)}</span>
            </button>
            <span className="hidden font-mono text-[10px] text-mist sm:inline">
              {orb.nextEventLabel} in {shortDuration(orb.nextEventInSec)} ({orb.progressPct}%)
            </span>
            <a
              href={streamUrl}
              target="_blank"
              rel="noreferrer"
              className="rounded-full border border-cyan/50 bg-cyan/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-cyan hover:bg-cyan/25"
            >
              Watch Live
            </a>
          </div>
        </div>
      );
    }
    return (
      <div className="pointer-events-none absolute inset-x-0 top-[52px] z-30 flex justify-center px-3 sm:px-16" data-ui="mission-control-banner">
        <div className="pointer-events-auto flex max-w-full flex-wrap items-center gap-2 rounded-2xl border border-warm/50 bg-[rgba(5,12,22,0.88)] px-3 py-1.5 shadow-[0_0_24px_rgba(0,0,0,0.55)] backdrop-blur-xl">
          <span className="h-2 w-2 animate-pulse rounded-full bg-warm" />
          <span className="font-mono text-[9px] font-bold tracking-[0.2em] text-warm">MISSION CONTROL</span>
          <button type="button" onClick={() => onOpen(mc.launch)} className="truncate text-left text-xs text-white/95 hover:text-warm">
            {missionShortName(mc.launch.name)} · <span className="font-mono font-semibold text-warm">{formatLiveClock(mc.tSec)}</span>
          </button>
          {wxParts ? <span className="hidden font-mono text-[10px] text-mist md:inline">Starbase {wxParts}</span> : null}
          {starbase?.readinessPct ? <span className="hidden rounded-full border border-[#6dffa8]/40 px-1.5 font-mono text-[10px] text-[#6dffa8] sm:inline">{starbase.readinessPct}%</span> : null}
          <a
            href={streamUrl}
            target="_blank"
            rel="noreferrer"
            className="rounded-full border border-warm/60 bg-warm/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-warm hover:bg-warm/25"
          >
            Watch Live
          </a>
        </div>
      </div>
    );
  }
  const state = pickLaunchDay(launches, set, memory, now);
  if (!state) return null;
  const { launch, kind, label } = state;
  const detail =
    kind === "scrub"
      ? LAUNCH_DAY_TEXT.scrubDetail(formatWhen(launch))
      : kind === "hold"
        ? LAUNCH_DAY_TEXT.holdDetail
        : kind === "tbc"
          ? LAUNCH_DAY_TEXT.tbcDetail
          : kind === "liftoff"
            ? LAUNCH_DAY_TEXT.liftoffDetail
            : kind === "done"
              ? LAUNCH_DAY_TEXT.doneDetail
              : countdown(launch, now);
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[52px] z-30 flex justify-center px-16" data-ui="launch-day-banner">
      <button
        type="button"
        onClick={() => onOpen(launch)}
        className="pointer-events-auto flex max-w-full items-center gap-2 rounded-full border border-warm/40 bg-[rgba(5,12,22,0.8)] px-3 py-1.5 text-left shadow-[0_0_20px_rgba(0,0,0,0.45)] backdrop-blur-xl"
      >
        <span className="font-mono text-[9px] tracking-[0.2em] text-warm">{LAUNCH_DAY_TEXT.bannerKicker}</span>
        <span className={"rounded-full border px-1.5 font-mono text-[10px] font-semibold " + KIND_CLASS[kind]}>{label}</span>
        <span className="truncate text-xs text-white/90">
          {missionShortName(launch.name)} · {detail}
        </span>
      </button>
    </div>
  );
}
