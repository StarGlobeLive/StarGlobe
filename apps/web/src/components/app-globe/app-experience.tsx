"use client";

import { ShotLabel, TimelineSlider } from "./timeline-slider";

import { countdownParts, formatReplayClock, formatWhen, inTerminalWindow, isUpcoming, pickLiveLaunch, missionShortName, pad2, replayCaption, replayProfileFor, tickerInfo, type LaunchSummary, t, uiLocale } from "@starglobe/data";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ShareLaunchButton } from "./share-button";
import { LanguagePicker } from "./language-picker";
import { useLang } from "./i18n";
import { EngineeringPanel, NewsPanel, StarshipHubPanel } from "./hub-panels";
import { LaunchDetailView, LaunchesPanel } from "./launch-panels";
import { LiveHud } from "./live-hud";
import { LaunchDayBanner, NotifyButton } from "./launch-day";
import { FirstOpenHint, LaunchExtrasWeb, SolarBodyCard } from "./drop2-ui";
import { BaseCard } from "./base-card";
import { getGlobePrefs, getOrbitPick, setOrbitPick, setSelectedBase, subscribeGlobePrefs, subscribeOrbitPick } from "./globe-prefs";
import { OrbitCard } from "./sky-card";
import { armReplay, autoCamera, getReplaySnapshot, replayClock, resumeAutoCamera, seekReplay, setAutoCameraEnabled, stopReplay, subscribeReplay, type ReplaySpeed } from "./replay-clock";

export const EXPO_GO_URL = "exp://u.expo.dev/3d7693d6-a2a0-4796-9047-4fdeef7be566/group/3ed35d84-ba35-4196-a89a-545da0a6792e";

const GlobeStage = dynamic(() => import("./globe-stage"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 grid place-items-center font-mono text-xs tracking-[0.3em] text-cyan/60">{t("LOADING GLOBE")}</div>,
});

export type FlightCard = {
  slug: string;
  flightNumber: number;
  when: string;
  padName: string;
  status: string;
  booster: string | null;
  ship: string | null;
  boosterRecovery: string;
  shipReentry: string;
};

type TabId = "next" | "launches" | "starship" | "eng" | "news" | "app" | "more";
const TABS: { id: TabId; label: string }[] = [
  { id: "next", label: "Next" },
  { id: "launches", label: "Launches" },
  { id: "starship", label: "Starship" },
  { id: "eng", label: "Eng" },
  { id: "news", label: "News" },
  { id: "app", label: "App" },
  { id: "more", label: "More" },
];
const TITLES: Record<TabId, string> = {
  next: "Next launch",
  launches: "Launches",
  starship: "Starship",
  eng: "Engineering Starship",
  news: "News",
  app: "Get the app",
  more: "More",
};

function useNow(intervalMs = 1000) {
  // 0 during prerender; the real clock starts on mount (keeps the page statically renderable).
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

function countdownText(launch: LaunchSummary, now: number) {
  if (!now) return formatWhen(launch);
  const parts = countdownParts(launch.net, now, launch.netPrecision);
  if (!Number.isFinite(parts.totalSec)) return "T-—";
  if (parts.coarse) return formatWhen(launch);
  return `T${parts.past ? "+" : "-"}${pad2(parts.days)}:${pad2(parts.hours)}:${pad2(parts.minutes)}:${pad2(parts.seconds)}`;
}

function useReducedMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduce(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);
  return reduce;
}

function CountdownPill({ launch, onOpen }: { launch: LaunchSummary | null; onOpen: () => void }) {
  const now = useNow();
  if (!launch) return null;
  const info = tickerInfo(launch, now);
  const glow = { textShadow: "0 0 14px rgba(255,40,70,0.9), 0 0 3px rgba(255,68,87,0.8)" };
  return (
    <div className="pointer-events-none flex w-full justify-center">
      <button type="button" onClick={onOpen} aria-label={t("Open the next launch")} data-ui="countdown-pill" className="pointer-events-auto flex max-w-full flex-col items-center">
        <span className="hollywood-title text-[15px] sm:text-[17px]">{t("NEXT LAUNCH")}</span>
        {info.digits ? (
          <span suppressHydrationWarning className="relative mt-0.5 font-mono text-[26px] font-bold leading-none tabular-nums tracking-[0.04em] sm:text-[32px]">
            <span aria-hidden className="absolute inset-0 text-flare/10">
              T-88:88:88:88
            </span>
            <span className="relative text-flare" style={glow}>
              {info.digits}
            </span>
          </span>
        ) : (
          <span suppressHydrationWarning className="mt-0.5 font-mono text-[22px] font-bold leading-none text-flare sm:text-[26px]" style={glow}>
            {info.when}
          </span>
        )}
        <span className="mt-1.5 flex max-w-full flex-col items-center rounded-xl border border-flare/55 bg-[rgba(38,5,12,0.76)] px-3 py-1 backdrop-blur">
          <span className="max-w-full truncate font-mono text-[10px] font-bold tracking-[0.12em] text-[#ff6b84]">
            {info.operator.toUpperCase()} · {info.rocket.toUpperCase()}
          </span>
          <span className="max-w-full truncate text-[13px] font-semibold text-white">{info.mission}</span>
          {info.payload ? <span className="max-w-full truncate text-[11px] text-white/60">{info.payload}</span> : null}
        </span>
      </button>
    </div>
  );
}

/** On-globe flight path HUD: "Preview flight path" for upcoming launches, "Replay" for flown ones. */
function PreviewHud({ launch, onClose }: { launch: LaunchSummary; onClose: () => void }) {
  const profile = useMemo(() => replayProfileFor(launch), [launch]);
  const snap = useSyncExternalStore(subscribeReplay, getReplaySnapshot, getReplaySnapshot);
  const red = profile.accent === "red";
  const caption = replayCaption(launch);
  const speeds: ReplaySpeed[] = [1, 5, 20];
  return (
    <div className="absolute inset-x-2 bottom-[76px] z-20 rounded-3xl border border-cyan/25 bg-[rgba(5,12,22,0.82)] p-3 shadow-[0_0_30px_rgba(0,0,0,0.5)] backdrop-blur-xl md:inset-x-auto md:left-4 md:w-[340px]" data-ui="preview-hud">
      <div className="flex items-center gap-2">
        <span className={`font-mono text-[10px] tracking-[0.2em] ${red ? "text-warm" : "text-cyan"}`}>{caption.toUpperCase()}</span>
        <span className="truncate text-xs text-mist">{missionShortName(launch.name)}</span>
        <button type="button" onClick={onClose} aria-label={t("Close flight path")} className="-my-2 -mr-1 ml-auto grid h-11 w-11 place-items-center rounded-full bg-white/10 text-lg text-white hover:bg-white/20">
          ✕
        </button>
      </div>
      <div className="mt-1 flex items-end gap-3">
        <span className={`font-mono text-2xl tabular-nums ${red ? "text-warm" : "text-cyan"}`}>{formatReplayClock(snap.tSec)}</span>
        <span className="pb-1 text-xs text-mist">
          {snap.altKm.toFixed(0)} km · {Math.round(snap.speedKmh).toLocaleString(uiLocale())} km/h
        </span>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-white/10">
        <div className={`h-full ${red ? "bg-warm" : "bg-cyan"}`} style={{ width: `${Math.min(100, (snap.tSec / profile.durationSec) * 100)}%` }} />
      </div>
      <p className="mt-1 min-h-[1.25rem] text-sm text-white/85">{snap.callout}</p>
      <div className="mt-1 flex justify-end"><ShotLabel launch={launch} /></div>
      <TimelineSlider launch={launch} />
      <div className="mt-1 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            if (replayClock.tSec >= profile.durationSec) replayClock.tSec = 0;
            replayClock.playing = !replayClock.playing;
            seekReplay(profile, replayClock.tSec);
          }}
          className="rounded-full border border-cyan/50 px-3 py-1 text-xs text-cyan"
        >
          {snap.playing ? "Pause" : "Play"}
        </button>
        {speeds.map((speed) => (
          <button
            key={speed}
            type="button"
            onClick={() => {
              replayClock.speed = speed;
              seekReplay(profile, replayClock.tSec);
            }}
            className={`rounded-full px-2.5 py-1 font-mono text-xs ${snap.speed === speed ? "bg-cyan text-ink" : "text-mist"}`}
          >
            {speed}x
          </button>
        ))}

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
        <span className="ml-auto text-[10px] text-mist/70">{caption === "Replay" ? "Illustrative, approximate" : "Planned path, approximate"}</span>
      </div>
    </div>
  );
}

function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-cyan/15 bg-white/[0.03] p-3 ${className}`}>{children}</div>;
}

export function AppQrBlock() {
  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-2">
        <span className="rounded-full border border-cyan/50 px-2 py-0.5 font-mono text-[10px] tracking-[0.2em] text-cyan">{t("PREVIEW")}</span>
        <span className="text-sm text-mist">{t("iPhone and Android, via Expo Go")}</span>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/app/expo-go-qr.png" alt={t("QR code that opens the StarGlobe app preview in Expo Go")} width={220} height={220} className="h-[220px] w-[220px] rounded-xl bg-white p-2" />
      <ol className="list-decimal space-y-1 pl-5 text-sm text-mist">
        <li>
          {t("Install")} <b className="text-white">Expo Go</b> 58.0.5 or newer from the{" "}
          <a className="text-cyan underline" href="https://apps.apple.com/app/expo-go/id982107779" rel="noreferrer" target="_blank">
            App Store
          </a>{" "}
          or{" "}
          <a className="text-cyan underline" href="https://play.google.com/store/apps/details?id=host.exp.exponent" rel="noreferrer" target="_blank">
            Google Play
          </a>
          .
        </li>
        <li>{t("Scan the QR with your camera (or inside Expo Go), or tap the link below on your phone.")}</li>
        <li>{t("Fully close Expo Go first if you opened an older version.")}</li>
      </ol>
      <a href={EXPO_GO_URL} className="break-all rounded-xl border border-cyan/30 px-3 py-2 font-mono text-[11px] text-cyan hover:border-cyan">
        {EXPO_GO_URL}
      </a>
    </div>
  );
}


type StarbasePatch = { id: string; slug: string; net: string; netPrecision: string; status: LaunchSummary["status"]; webcastLive: boolean };
/** Re-apply the freshest /api/starbase Starship status on top of any catalog response. */
function applyStarbasePatch(list: LaunchSummary[], patch: StarbasePatch | null): LaunchSummary[] {
  if (!patch) return list;
  return list.map((item) =>
    item.id === patch.id || item.slug === patch.slug
      ? { ...item, net: patch.net, netPrecision: patch.netPrecision, status: patch.status, webcastLive: patch.webcastLive }
      : item,
  );
}

export function AppExperience({ launches: initial, world = [] }: { launches: LaunchSummary[]; flights?: FlightCard[]; world?: LaunchSummary[] }) {
  const [launches, setLaunches] = useState<LaunchSummary[]>(initial);
  const [liveWorld, setLiveWorld] = useState<LaunchSummary[]>(world);
  const starbasePatch = useRef<StarbasePatch | null>(null);
  useEffect(() => {
    setLiveWorld(world);
  }, [world]);
  useEffect(() => {
    let alive = true;
    const sync = () => {
      fetch("/api/starbase?live=1")
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { launch?: { id: string; slug: string; net: string; netPrecision: string; status: LaunchSummary["status"]; webcastLive: boolean } | null } | null) => {
          const s = data?.launch;
          if (!alive || !s) return;
          starbasePatch.current = s;
          const patch = (list: LaunchSummary[]) =>
            list.map((item) =>
              item.id === s.id || item.slug === s.slug
                ? { ...item, net: s.net, netPrecision: s.netPrecision, status: s.status, webcastLive: s.webcastLive }
                : item,
            );
          setLaunches(patch);
          setLiveWorld(patch);
        })
        .catch(() => undefined);
    };
    sync();
    // Every 2 min normally; every 15 s inside the final window (T-20 min .. T+30 min) so holds show fast.
    let ticks = 0;
    const id = window.setInterval(() => {
      ticks += 1;
      const fast = launchesRef.current.some((launch) => inTerminalWindow(launch, Date.now()));
      if (fast || ticks % 8 === 0) sync();
    }, 15_000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);
  const launchesRef = useRef<LaunchSummary[]>([]);
  const [tab, setTab] = useState<TabId | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<LaunchSummary | null>(null);
  const [preview, setPreview] = useState<LaunchSummary | null>(null);
  // Live Launch mode: a real launch inside T-60 s .. T+10 min, or a simulated demo.
  const [live, setLive] = useState<{ launch: LaunchSummary; sim: boolean } | null>(null);
  const dismissed = useRef(new Set<string>());
  const globePrefs = useSyncExternalStore(subscribeGlobePrefs, getGlobePrefs, getGlobePrefs);
  const orbitPick = useSyncExternalStore(subscribeOrbitPick, getOrbitPick, () => null);
  const reduce = useReducedMotion();

  useEffect(() => {
    let cancelled = false;
    // The last good catalog is kept in localStorage so the countdown still works offline.
    fetch("/api/catalog?scope=globe")
      .then((response) => response.json())
      .then((catalog: { launches?: LaunchSummary[] }) => {
        if (!cancelled && Array.isArray(catalog.launches) && catalog.launches.length) {
          setLaunches(applyStarbasePatch(catalog.launches, starbasePatch.current));
          try {
            localStorage.setItem("starglobe:catalog:v1", JSON.stringify(catalog.launches));
          } catch {}
        }
      })
      .catch(() => {
        if (cancelled) return;
        try {
          const cached = JSON.parse(localStorage.getItem("starglobe:catalog:v1") ?? "null") as unknown;
          if (Array.isArray(cached) && cached.length) setLaunches(cached as LaunchSummary[]);
        } catch {}
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const clock = useNow(30000);
  const upcoming = useMemo(() => launches.filter((launch) => isUpcoming(launch, clock)).sort((a, b) => Date.parse(a.net) - Date.parse(b.net)), [launches, clock]);
  // The pill always follows the soonest upcoming launch (never a selection); launches seen in any feed are remembered.
  const seen = useRef(new Map<string, LaunchSummary>());
  const nextLaunch = useMemo(() => {
    for (const launch of initial) if (!seen.current.has(launch.id)) seen.current.set(launch.id, launch);
    for (const launch of launches) seen.current.set(launch.id, launch);
    const ahead = [...seen.current.values()].filter((launch) => isUpcoming(launch, clock)).sort((a, b) => Date.parse(a.net) - Date.parse(b.net));
    const precise = ahead.find((launch) => launch.netPrecision === "SEC" || launch.netPrecision === "MIN" || launch.netPrecision === "HR");
    return precise ?? ahead.find((launch) => launch.netPrecision === "DAY") ?? ahead[0] ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launches, clock]);
  const siteLaunches = useMemo(() => [...world, ...launches].filter((launch) => isUpcoming(launch, clock)), [world, launches, clock]);
  const globeLaunches = useMemo(() => {
    const pool = upcoming.length ? upcoming : launches.slice(0, 6);
    const next = pool.slice(0, 5);
    const selected =
      launches.find((launch) => launch.id === selectedId) ??
      world.find((launch) => launch.id === selectedId) ??
      (detail?.id === selectedId ? detail : undefined) ??
      (preview?.id === selectedId ? preview : undefined) ??
      (live?.launch.id === selectedId ? live.launch : undefined);
    const starship = pool.find((launch) => launch.vehicle.family === "starship");
    for (const launch of [nextLaunch, starship, selected]) {
      if (launch && !next.some((item) => item.id === launch.id)) next.unshift(launch);
    }
    return next.slice(0, 6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nextLaunch, launches, selectedId, upcoming, world, preview, live]);
  const activeId = selectedId ?? nextLaunch?.id ?? globeLaunches[0]?.id ?? null;
  const stopLive = () => {
    if (live && !live.sim) dismissed.current.add(live.launch.id);
    setLive(null);
  };
  const startLive = (launch: LaunchSummary, sim: boolean) => {
    setPreview(null);
    setOrbitPick(null);
    setSelectedId(launch.id);
    setTab(null);
    setLive({ launch, sim });
  };
  launchesRef.current = launches;
  // Keep the live launch in sync with fresh NET/status (holds, recycles, liftoff confirmation).
  useEffect(() => {
    if (!live || live.sim) return;
    const fresh = launches.find((item) => item.id === live.launch.id) ?? liveWorld.find((item) => item.id === live.launch.id);
    if (!fresh) return;
    if (fresh.net !== live.launch.net || fresh.status?.abbrev !== live.launch.status?.abbrev || fresh.netPrecision !== live.launch.netPrecision) {
      setLive({ launch: { ...live.launch, ...fresh }, sim: false });
    }
  }, [launches, liveWorld, live]);
  // Auto-enter Live Launch mode when the soonest precise-time launch reaches T-60 s (until dismissed).
  useEffect(() => {
    const check = () => {
      if (live && !live.sim) return;
      const found = pickLiveLaunch([...seen.current.values()], Date.now(), dismissed.current);
      if (found) startLive(found, false);
    };
    check();
    const timer = setInterval(check, 2000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);
  const toggle = (id: TabId) => {
    if (live) stopLive();
    setOrbitPick(null);
    setTab((current) => (current === id ? null : id));
  };
  const show = (launch: LaunchSummary) => {
    setSelectedId(launch.id);
    setTab(null);
  };
  // Upcoming: "Preview flight path" (planned track drawn progressively). Flown: "Watch replay".
  const startPath = (launch: LaunchSummary) => {
    if (live) stopLive();
    setOrbitPick(null);
    setSelectedId(launch.id);
    setPreview(launch);
    setTab(null);
    if (!reduce) armReplay(replayProfileFor(launch), true);
  };
  const stopPath = () => {
    stopReplay();
    setPreview(null);
  };
  const now = useNow();

  const [shown, setShown] = useState<TabId | null>(null);
  useEffect(() => {
    if (tab) setShown(tab);
    else if (reduce) setShown(null);
    else {
      const id = setTimeout(() => setShown(null), 320);
      return () => clearTimeout(id);
    }
  }, [tab, reduce]);

  const lang = useLang();
  return (
    <main className="fixed inset-0 overflow-hidden bg-ink" data-ui="app-home">
      <h1 className="sr-only">{t("StarGlobe, live SpaceX launch globe")}</h1>
      <GlobeStage sites={siteLaunches} launches={globeLaunches} selectedId={activeId} focusId={selectedId} reduce={reduce} replayLaunch={live?.launch ?? preview}
        onTap={() => (orbitPick ? setOrbitPick(null) : live ? stopLive() : preview ? stopPath() : tab ? setTab(null) : globePrefs.mode === "bases" && globePrefs.base ? setSelectedBase(null) : undefined)}
        onOrbitTap={() => {
          setTab(null);
          if (preview) stopPath();
        }}
        onBaseTap={(id) => {
          setTab(null);
          setOrbitPick(null);
          setSelectedBase(id);
        }}
        onSimulate={() => {
          const target = nextLaunch ?? globeLaunches[0];
          if (target) startLive(target, true);
        }}
      />
      <Fragment key={lang}>
      <Link href="/" className="absolute left-3 top-3 z-30 font-mono text-[10px] tracking-[0.32em] text-cyan/80 md:left-5">
        STARGLOBE
      </Link>
      {live ? (
        <LiveHud launch={live.launch} sim={live.sim} onClose={stopLive} />
      ) : (
        <div className="pointer-events-none absolute inset-x-0 top-2 z-30 flex flex-col items-center gap-2 px-16">
          <CountdownPill launch={nextLaunch} onOpen={() => setTab("next")} />
          <LaunchDayBanner
            launches={liveWorld.length ? liveWorld : launches}
            onOpen={(launch) => {
              setDetail(launch);
              setTab("launches");
            }}
          />
        </div>
      )}
      {orbitPick && !live && !preview && !tab ? <OrbitCard id={orbitPick} onClose={() => setOrbitPick(null)} /> : null}
      {globePrefs.mode === "bases" && !live && !preview && !tab && !orbitPick ? <BaseCard baseId={globePrefs.base} /> : null}
      {preview && !tab && !live ? <PreviewHud launch={preview} onClose={stopPath} /> : null}

      <section
        aria-label={tab ? t(TITLES[tab]) : t("Panel")}
        aria-hidden={!tab}
        className={`absolute z-20 flex flex-col overflow-hidden border border-cyan/20 bg-[rgba(5,12,22,0.86)] shadow-[0_0_40px_rgba(0,0,0,0.5)] backdrop-blur-xl transition-[transform,opacity] duration-300 ease-out motion-reduce:transition-none
          inset-x-2 bottom-[76px] max-h-[60dvh] rounded-3xl
          md:inset-x-auto md:bottom-[84px] md:right-4 md:top-14 md:max-h-none md:w-[420px]
          ${tab ? "translate-y-0 opacity-100 md:translate-x-0" : "pointer-events-none translate-y-[110%] opacity-0 md:translate-x-[110%] md:translate-y-0"}`}
      >
        <div className="flex items-center justify-between border-b border-cyan/10 px-4 py-3">
          <span className="text-2xl font-bold tracking-tight text-white">{shown ? t(TITLES[shown]) : ""}</span>
          <button type="button" onClick={() => setTab(null)} className="-my-1 grid h-11 w-11 place-items-center rounded-full bg-white/10 text-lg text-white hover:bg-white/20" aria-label={t("Close panel")}>
            ✕
          </button>
        </div>
        <div className="grid gap-2 overflow-y-auto p-3">
          {shown === "next" ? (
            nextLaunch ? (
              <>
                <Card>
                  <div className="font-mono text-[10px] tracking-[0.2em] text-mist">{nextLaunch.vehicle.name.toUpperCase()}</div>
                  <div className="mt-1 text-lg font-semibold">{missionShortName(nextLaunch.name)}</div>
                  <div className="text-sm text-mist">{nextLaunch.pad.locationName || nextLaunch.pad.name}</div>
                  <div className="mt-2 font-mono text-2xl tabular-nums text-flare" suppressHydrationWarning>
                    {countdownText(nextLaunch, now)}
                  </div>
                  <div className="text-xs text-mist">{formatWhen(nextLaunch)}</div>
                </Card>
                <div className="flex gap-2">
                  <button type="button" onClick={() => startPath(nextLaunch)} className="flex-1 rounded-full bg-cyan px-3 py-2 text-sm font-medium text-ink">
                    {t("Preview flight path")}
                  </button>
                  <button type="button" onClick={() => show(nextLaunch)} className="flex-1 rounded-full border border-cyan/60 px-3 py-2 text-sm text-cyan hover:bg-cyan/10">
                    {t("Show on globe")}
                  </button>
                  <ShareLaunchButton launch={nextLaunch} />
                </div>
                <NotifyButton launch={nextLaunch} />
                <LaunchExtrasWeb launch={nextLaunch} />
                <button
                  type="button"
                  onClick={() => startLive(nextLaunch, true)}
                  className="rounded-full border border-warm/55 bg-[rgba(255,120,60,0.12)] px-3 py-2 text-sm font-medium text-warm hover:bg-[rgba(255,120,60,0.2)]"
                >
                  {t("🚀 Simulate live launch")}
                </button>
                <Link href={`/launches/${nextLaunch.slug}`} className="py-1 text-center text-sm text-cyan">
                  {t("Mission file →")}
                </Link>
              </>
            ) : (
              <p className="text-sm text-mist">{t("No upcoming launch in the feed right now.")}</p>
            )
          ) : null}
          {shown === "launches" ? (
            detail ? (
              <LaunchDetailView launch={detail} now={now} onBack={() => setDetail(null)} onShow={show} onPath={startPath} />
            ) : (
              <LaunchesPanel launches={world.length ? world : launches} now={clock} onOpen={setDetail} />
            )
          ) : null}
          {shown === "starship" ? <StarshipHubPanel launches={launches} now={now} onPreview={startPath} /> : null}
          {shown === "eng" ? <EngineeringPanel /> : null}
          {shown === "news" ? <NewsPanel /> : null}
          {shown === "app" ? (
            <>
              <AppQrBlock />
              <Link href="/app" className="py-2 text-center text-sm text-cyan">
                {t("Get the StarGlobe app →")}
              </Link>
            </>
          ) : null}
          {shown === "more" ? (
            <>
            <nav className="grid grid-cols-2 gap-2">
              {[
                ["/launches", "Launches"],
                ["/starship", t("Starship hub")],
                ["/engineering", "Engineering"],
                ["/starship/registry", "Registry"],
                ["/vehicles", "Vehicles"],
                ["/news", "News"],
                ["/media", "Media"],
                ["/records", "Records"],
                ["/app", t("Get the app")],
                ["/embed", "Embed"],
              ].map(([href, label]) => (
                <Link key={href} href={href!} className="rounded-2xl border border-cyan/15 px-3 py-3 text-sm hover:border-cyan/50">
                  {t(label!)}
                </Link>
              ))}
            </nav>
            <LanguagePicker />
            </>
          ) : null}
        </div>
      </section>

      <p className="pointer-events-none absolute inset-x-0 bottom-[66px] z-10 text-center font-mono text-[9px] tracking-[0.18em] text-mist/60">
        {t("STARGLOBE · Unofficial fan project, not affiliated with SpaceX · Astrophotography © Wim Bocanete")}
      </p>
      <nav aria-label={t("Sections")} className="absolute bottom-3 left-1/2 z-30 flex max-w-[calc(100vw-16px)] -translate-x-1/2 gap-0.5 overflow-x-auto rounded-full border border-cyan/20 bg-[rgba(5,12,22,0.62)] p-1 shadow-[0_0_24px_rgba(0,0,0,0.45)] backdrop-blur-xl [scrollbar-width:none]" role="tablist">
        {TABS.map((item) => {
          const on = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => toggle(item.id)}
              className={`shrink-0 rounded-full px-2.5 py-2 text-[13px] transition-colors sm:px-4 ${on ? "bg-cyan/15 text-white" : item.id === "starship" ? "text-warm" : "text-mist hover:text-white"}`}
            >
              {t(item.label)}
            </button>
          );
        })}
      </nav>
    </Fragment>
    </main>
  );
}
