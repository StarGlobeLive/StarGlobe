"use client";

import { countdownParts, formatWhen, isUpcoming, missionShortName, pad2, type LaunchSummary } from "@starglobe/data";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { LaunchDetailView, LaunchesPanel } from "./launch-panels";

export const EXPO_GO_URL = "exp://u.expo.dev/3d7693d6-a2a0-4796-9047-4fdeef7be566/group/b127ae23-4243-47e5-9085-132f038d14ac";

const GlobeStage = dynamic(() => import("./globe-stage"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 grid place-items-center font-mono text-xs tracking-[0.3em] text-cyan/60">LOADING GLOBE</div>,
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

type TabId = "next" | "launches" | "starship" | "app" | "more";
const TABS: { id: TabId; label: string }[] = [
  { id: "next", label: "Next" },
  { id: "launches", label: "Launches" },
  { id: "starship", label: "Starship" },
  { id: "app", label: "App" },
  { id: "more", label: "More" },
];
const TITLES: Record<TabId, string> = { next: "NEXT LAUNCH", launches: "LAUNCHES", starship: "STARSHIP FLIGHTS", app: "GET THE APP", more: "MORE" };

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
  return (
    <div className="pointer-events-none absolute inset-x-0 top-3 z-30 flex justify-center px-16">
      <button
        type="button"
        onClick={onOpen}
        aria-label="Open the next launch"
        data-ui="countdown-pill"
        className="pointer-events-auto flex max-w-full items-center gap-2 rounded-full border border-flare/60 bg-[rgba(40,4,10,0.78)] px-3 py-1 shadow-[0_0_18px_rgba(255,51,72,0.35)] backdrop-blur"
      >
        <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-flare motion-reduce:animate-none" />
        <span className="truncate font-mono text-[11px] tracking-[0.12em] text-[#ffb3bd]">{missionShortName(launch.name).toUpperCase()}</span>
        <span suppressHydrationWarning className="shrink-0 font-mono text-[11px] tabular-nums text-flare">
          {countdownText(launch, now)}
        </span>
      </button>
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
        <span className="rounded-full border border-flare/60 px-2 py-0.5 font-mono text-[10px] tracking-[0.2em] text-flare">PREVIEW</span>
        <span className="text-sm text-mist">iPhone and Android, via Expo Go</span>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/app/expo-go-qr.png" alt="QR code that opens the StarGlobe app preview in Expo Go" width={220} height={220} className="h-[220px] w-[220px] rounded-xl bg-white p-2" />
      <ol className="list-decimal space-y-1 pl-5 text-sm text-mist">
        <li>
          Install <b className="text-white">Expo Go</b> 58.0.5 or newer from the{" "}
          <a className="text-cyan underline" href="https://apps.apple.com/app/expo-go/id982107779" rel="noreferrer" target="_blank">
            App Store
          </a>{" "}
          or{" "}
          <a className="text-cyan underline" href="https://play.google.com/store/apps/details?id=host.exp.exponent" rel="noreferrer" target="_blank">
            Google Play
          </a>
          .
        </li>
        <li>Scan the QR with your camera (or inside Expo Go), or tap the link below on your phone.</li>
        <li>Fully close Expo Go first if you opened an older version.</li>
      </ol>
      <a href={EXPO_GO_URL} className="break-all rounded-xl border border-cyan/30 px-3 py-2 font-mono text-[11px] text-cyan hover:border-cyan">
        {EXPO_GO_URL}
      </a>
    </div>
  );
}

export function AppExperience({ launches: initial, flights, world = [] }: { launches: LaunchSummary[]; flights: FlightCard[]; world?: LaunchSummary[] }) {
  const [launches, setLaunches] = useState<LaunchSummary[]>(initial);
  const [tab, setTab] = useState<TabId | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<LaunchSummary | null>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    let cancelled = false;
    fetch("/api/catalog")
      .then((response) => response.json())
      .then((catalog: { launches?: LaunchSummary[] }) => {
        if (!cancelled && Array.isArray(catalog.launches) && catalog.launches.length) setLaunches(catalog.launches);
      })
      .catch(() => undefined);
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
    return precise ?? ahead[0] ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launches, clock]);
  const globeLaunches = useMemo(() => {
    const pool = upcoming.length ? upcoming : launches.slice(0, 6);
    const next = pool.slice(0, 5);
    const selected = launches.find((launch) => launch.id === selectedId) ?? world.find((launch) => launch.id === selectedId) ?? (detail?.id === selectedId ? detail : undefined);
    const starship = pool.find((launch) => launch.vehicle.family === "starship");
    for (const launch of [nextLaunch, starship, selected]) {
      if (launch && !next.some((item) => item.id === launch.id)) next.unshift(launch);
    }
    return next.slice(0, 6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nextLaunch, launches, selectedId, upcoming, world]);
  const activeId = selectedId ?? nextLaunch?.id ?? globeLaunches[0]?.id ?? null;
  const toggle = (id: TabId) => setTab((current) => (current === id ? null : id));
  const show = (launch: LaunchSummary) => {
    setSelectedId(launch.id);
    setTab(null);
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

  return (
    <main className="fixed inset-0 overflow-hidden bg-ink" data-ui="app-home">
      <h1 className="sr-only">StarGlobe, live SpaceX launch globe</h1>
      <GlobeStage launches={globeLaunches} selectedId={activeId} focusId={selectedId} reduce={reduce} />
      <Link href="/" className="absolute left-3 top-3 z-30 font-mono text-[10px] tracking-[0.32em] text-cyan/80 md:left-5">
        STARGLOBE
      </Link>
      <CountdownPill launch={nextLaunch} onOpen={() => setTab("next")} />

      <section
        aria-label={tab ? TITLES[tab] : "Panel"}
        aria-hidden={!tab}
        className={`absolute z-20 flex flex-col overflow-hidden border border-cyan/20 bg-[rgba(5,12,22,0.86)] shadow-[0_0_40px_rgba(0,0,0,0.5)] backdrop-blur-xl transition-[transform,opacity] duration-300 ease-out motion-reduce:transition-none
          inset-x-2 bottom-[76px] max-h-[60dvh] rounded-3xl
          md:inset-x-auto md:bottom-[84px] md:right-4 md:top-14 md:max-h-none md:w-[380px]
          ${tab ? "translate-y-0 opacity-100 md:translate-x-0" : "pointer-events-none translate-y-[110%] opacity-0 md:translate-x-[110%] md:translate-y-0"}`}
      >
        <div className="flex items-center justify-between border-b border-cyan/10 px-4 py-3">
          <span className="font-mono text-[11px] tracking-[0.24em] text-cyan">{shown ? TITLES[shown] : ""}</span>
          <button type="button" onClick={() => setTab(null)} className="rounded-full px-2 text-mist hover:text-white" aria-label="Close panel">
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
                  <button type="button" onClick={() => show(nextLaunch)} className="flex-1 rounded-full border border-cyan/60 px-3 py-2 text-sm text-cyan hover:bg-cyan/10">
                    Show on globe
                  </button>
                  <Link href={`/launches/${nextLaunch.slug}`} className="flex-1 rounded-full bg-cyan px-3 py-2 text-center text-sm font-medium text-ink">
                    Mission file &amp; replay
                  </Link>
                </div>
              </>
            ) : (
              <p className="text-sm text-mist">No upcoming launch in the feed right now.</p>
            )
          ) : null}
          {shown === "launches" ? (
            detail ? (
              <LaunchDetailView launch={detail} now={now} onBack={() => setDetail(null)} onShow={show} />
            ) : (
              <LaunchesPanel launches={world.length ? world : launches} now={clock} onOpen={setDetail} />
            )
          ) : null}
          {shown === "starship" ? (
            <>
              {flights.map((flight) => (
                <Card key={flight.slug}>
                  <div className="font-semibold text-flare">Flight {flight.flightNumber}</div>
                  <div className="text-xs text-mist">
                    {flight.when} · {flight.padName}
                  </div>
                  <div className="text-xs text-mist">
                    {flight.booster ?? "Booster n/a"} · {flight.ship ?? "Ship n/a"} · {flight.status}
                  </div>
                  <div className="text-xs text-mist">
                    Booster {flight.boosterRecovery} · Ship {flight.shipReentry}
                  </div>
                </Card>
              ))}
              <div className="flex gap-2">
                <Link href="/starship" className="flex-1 rounded-full border border-cyan/50 px-3 py-2 text-center text-sm text-cyan">
                  Starship
                </Link>
                <Link href="/starship/registry" className="flex-1 rounded-full border border-cyan/50 px-3 py-2 text-center text-sm text-cyan">
                  Flight registry
                </Link>
              </div>
            </>
          ) : null}
          {shown === "app" ? (
            <>
              <AppQrBlock />
              <Link href="/app" className="py-2 text-center text-sm text-cyan">
                Get the StarGlobe app →
              </Link>
            </>
          ) : null}
          {shown === "more" ? (
            <nav className="grid grid-cols-2 gap-2">
              {[
                ["/launches", "Launches"],
                ["/starship", "Starship"],
                ["/starship/registry", "Registry"],
                ["/vehicles", "Vehicles"],
                ["/news", "News"],
                ["/media", "Media"],
                ["/records", "Records"],
                ["/app", "Get the app"],
                ["/embed", "Embed"],
              ].map(([href, label]) => (
                <Link key={href} href={href!} className="rounded-2xl border border-cyan/15 px-3 py-3 text-sm hover:border-cyan/50">
                  {label}
                </Link>
              ))}
            </nav>
          ) : null}
        </div>
      </section>

      <p className="pointer-events-none absolute inset-x-0 bottom-[66px] z-10 text-center font-mono text-[9px] tracking-[0.18em] text-mist/60">
        STARGLOBE · Unofficial fan project, not affiliated with SpaceX
      </p>
      <nav aria-label="Sections" className="absolute bottom-3 left-1/2 z-30 flex -translate-x-1/2 gap-1 rounded-full border border-cyan/20 bg-[rgba(5,12,22,0.62)] p-1 shadow-[0_0_24px_rgba(0,0,0,0.45)] backdrop-blur-xl" role="tablist">
        {TABS.map((item) => {
          const on = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => toggle(item.id)}
              className={`rounded-full px-3 py-2 text-[13px] transition-colors sm:px-4 ${on ? "bg-cyan/15 text-white" : item.id === "starship" ? "text-flare" : "text-mist hover:text-white"}`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </main>
  );
}
