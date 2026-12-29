import AsyncStorage from "@react-native-async-storage/async-storage";
import { inTerminalWindow, isUpcoming, pickLiveLaunch, type LaunchSummary, t } from "@starglobe/data";
import { fallbackUpcoming } from "@starglobe/data/fallback";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AppState, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { CountdownPill, GlassTabBar, GlidePanel, NextPanel, RoundButton, TAB_BAR_HEIGHT, useNow, type TabId } from "./src/hud";
import { EngineeringPanel, NewsPanel, StarshipHubPanel } from "./src/hub-panels";
import { PreviewSheet } from "./src/preview-sheet";
import { LiveHud } from "./src/live-hud";
import { BaseCard } from "./src/base-card";
import { getGlobePrefs, getOrbitPick, setOrbitPick, setSelectedBase, subscribeGlobePrefs, subscribeOrbitPick, type OrbitPick } from "./src/globe/globe-prefs";
import { OrbitCard } from "./src/sky-card";
import { Push } from "./src/ui";
import { getInsets } from "./src/insets";
import { AlertsPanel } from "./src/alerts-panel";
import { LaunchDayBanner } from "./src/launch-day";
import { FirstOpenHint, SolarBodyCard } from "./src/drop2-ui";
import { useLang } from "./src/i18n";
import { LaunchDetailPanel, ProviderList } from "./src/launch-panels";
import { FallbackGlobe } from "./src/globe/fallback-globe";
import { loadPrefs, reconcileReminders } from "./src/reminders";

// Load the 3D globe lazily so a GL/three problem falls back to the flat globe instead of crashing startup.
type GlobeViewType = typeof import("./src/globe/globe-view").GlobeView;
let globeView: GlobeViewType | null | undefined;
function loadGlobeView(): GlobeViewType | null {
  if (globeView === undefined) {
    try {
      globeView = (require("./src/globe/globe-view") as typeof import("./src/globe/globe-view")).GlobeView;
    } catch {
      globeView = null;
    }
  }
  return globeView;
}

const API = (process.env.EXPO_PUBLIC_API_BASE ?? "https://star-globe.vercel.app").replace(/\/$/, "");

const TITLES: Record<TabId, string> = { next: "Next launch", launches: "Launches", registry: "Starship", eng: "Engineering Starship", news: "News", alerts: "Alerts" };

type GlobeSlotProps = {
  launches: LaunchSummary[];
  selectedId: string | null;
  focusId: string | null;
  width: number;
  height: number;
  topInset: number;
  bottomInset: number;
  watching: boolean;
  onTap: () => void;
  zoomTop: number;
  sites: LaunchSummary[];
  onSimulate?: () => void;
  onBaseTap?: (id: string) => void;
  onOrbitTap?: (id: OrbitPick) => void;
};

function GlobeSlot(props: GlobeSlotProps) {
  const GlobeView = useMemo(loadGlobeView, []);
  if (!GlobeView) return <FallbackGlobe launches={props.launches} height={props.height} />;
  return <GlobeView {...props} />;
}

const CATALOG_CACHE = "starglobe:catalog:v1";
const WORLD_CACHE = "starglobe:world:v1";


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

export default function App() {
  const [tab, setTab] = useState<TabId | null>(null);
  const [launches, setLaunches] = useState<LaunchSummary[]>(fallbackUpcoming);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [world, setWorld] = useState<LaunchSummary[]>([]);
  const [detail, setDetail] = useState<LaunchSummary | null>(null);
  const [preview, setPreview] = useState<LaunchSummary | null>(null);
  // Live Launch mode: a real launch inside T-60 s .. T+10 min, or a simulated demo.
  const [live, setLive] = useState<{ launch: LaunchSummary; sim: boolean } | null>(null);
  const dismissed = useRef(new Set<string>());
  const globePrefs = useSyncExternalStore(subscribeGlobePrefs, getGlobePrefs, getGlobePrefs);
  const orbitPick = useSyncExternalStore(subscribeOrbitPick, getOrbitPick, getOrbitPick);
  const { width, height } = useWindowDimensions();
  const insets = getInsets();

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  // Refresh launch data when the app comes back to the foreground (at most every 5 min) so alerts follow NET changes.
  const [refresh, setRefresh] = useState(0);
  const starbasePatch = useRef<StarbasePatch | null>(null);
  const lastRefresh = useRef(Date.now());
  // Poll every 2 min normally, every 15 s inside the final window (T-20 min .. T+30 min) so holds and late liftoff show fast.
  const launchesRef = useRef<LaunchSummary[]>([]);
  const liveRef = useRef<{ launch: LaunchSummary; sim: boolean } | null>(null);
  liveRef.current = live;
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const now = Date.now();
      const fast = launchesRef.current.some((launch) => inTerminalWindow(launch, now)) || Boolean(liveRef.current && !liveRef.current.sim);
      if (fast) {
        lastRefresh.current = now;
        setRefresh((value) => value + 1);
      } else if (now - lastRefresh.current >= 120_000) {
        lastRefresh.current = now;
        setRefresh((value) => value + 1);
      }
      timer = setTimeout(tick, fast ? 15_000 : 15_000);
    };
    timer = setTimeout(tick, 15_000);
    return () => clearTimeout(timer);
  }, []);
  // Reconcile Starship net/status from /api/starbase so scrubs & T-0 shifts reflect immediately.
  useEffect(() => {
    let alive = true;
    fetch(`${API}/api/starbase?live=1`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { launch?: { id: string; slug: string; net: string; netPrecision: string; status: LaunchSummary["status"]; webcastLive: boolean } | null } | null) => {
        const liveStarship = data?.launch;
        if (!alive || !liveStarship) return;
        starbasePatch.current = liveStarship;
        setLaunches((prev) => {
          const next = prev.map((item) =>
            item.id === liveStarship.id || item.slug === liveStarship.slug
              ? { ...item, net: liveStarship.net, netPrecision: liveStarship.netPrecision, status: liveStarship.status, webcastLive: liveStarship.webcastLive }
              : item,
          );
          AsyncStorage.setItem(CATALOG_CACHE, JSON.stringify(next)).catch(() => undefined);
          return next;
        });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [refresh]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active" && Date.now() - lastRefresh.current > 60_000) {
        lastRefresh.current = Date.now();
        setRefresh((value) => value + 1);
      }
    });
    return () => sub.remove();
  }, []);
  // Launch data is cached offline (AsyncStorage): the last good catalog shows at once and keeps the countdown
  // working without a network; a fresh fetch replaces it when it arrives.
  useEffect(() => {
    let cancelled = false;
    let fresh = false;
    AsyncStorage.getItem(CATALOG_CACHE)
      .then((raw) => {
        if (cancelled || fresh || !raw) return;
        const cached = JSON.parse(raw) as unknown;
        if (Array.isArray(cached) && cached.length) setLaunches(cached as LaunchSummary[]);
      })
      .catch(() => undefined);
    fetch(`${API}/api/catalog?scope=globe`)
      .then((response) => response.json())
      .then((catalog: { launches?: LaunchSummary[] }) => {
        if (cancelled) return;
        if (Array.isArray(catalog.launches) && catalog.launches.length) {
          fresh = true;
          setLaunches(applyStarbasePatch(catalog.launches, starbasePatch.current));
          AsyncStorage.setItem(CATALOG_CACHE, JSON.stringify(catalog.launches)).catch(() => undefined);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  useEffect(() => {
    let cancelled = false;
    let fresh = false;
    const recent = (list: LaunchSummary[]) => list.filter((launch) => Date.parse(launch.net) > Date.now() - 45 * 86400000).slice(0, 200);
    AsyncStorage.getItem(WORLD_CACHE)
      .then((raw) => {
        if (cancelled || fresh || !raw) return;
        const cached = JSON.parse(raw) as unknown;
        if (Array.isArray(cached)) setWorld(recent(cached as LaunchSummary[]));
      })
      .catch(() => undefined);
    fetch(`${API}/api/world`)
      .then((response) => response.json())
      .then((data: { launches?: LaunchSummary[] }) => {
        if (!cancelled && Array.isArray(data.launches)) {
          fresh = true;
          const list = recent(data.launches);
          setWorld(list);
          AsyncStorage.setItem(WORLD_CACHE, JSON.stringify(list)).catch(() => undefined);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    loadPrefs()
      .then((prefs) => reconcileReminders(prefs, launches))
      .catch(() => undefined);
  }, [launches]);

  const safeLaunches = Array.isArray(launches) ? launches : [];
  launchesRef.current = safeLaunches;
  const upcoming = useMemo(
    () => safeLaunches.filter((launch) => isUpcoming(launch)).slice().sort((a, b) => Date.parse(a.net) - Date.parse(b.net)),
    [safeLaunches],
  );
  // The pill always follows the soonest upcoming launch, never a selection. Launches seen in any
  // feed update are remembered so a thinner refresh can't swap it for a far-future placeholder.
  const seen = useRef(new Map<string, LaunchSummary>());
  const minute = Math.floor(useNow(30000) / 30000);
  const nextLaunch = useMemo(() => {
    for (const launch of fallbackUpcoming) if (!seen.current.has(launch.id)) seen.current.set(launch.id, launch);
    for (const launch of safeLaunches) seen.current.set(launch.id, launch);
    const now = Date.now();
    const ahead = [...seen.current.values()].filter((launch) => isUpcoming(launch, now)).sort((a, b) => Date.parse(a.net) - Date.parse(b.net));
    const precise = ahead.find((launch) => launch.netPrecision === "SEC" || launch.netPrecision === "MIN" || launch.netPrecision === "HR");
    return precise ?? ahead.find((launch) => launch.netPrecision === "DAY") ?? ahead[0] ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeLaunches, minute]);
  const globeLaunches = useMemo(() => {
    const pool = upcoming.length ? upcoming : safeLaunches.slice(0, 6);
    const next = pool.slice(0, 5);
    const selected = safeLaunches.find((launch) => launch.id === selectedId) ?? world.find((launch) => launch.id === selectedId) ?? (preview?.id === selectedId ? preview : undefined) ?? (live?.launch.id === selectedId ? live.launch : undefined);
    const starship = pool.find((launch) => launch.vehicle.family === "starship");
    for (const launch of [nextLaunch, starship, selected]) {
      if (launch && !next.some((item) => item.id === launch.id)) next.unshift(launch);
    }
    return next.slice(0, 6);
  }, [nextLaunch, safeLaunches, selectedId, upcoming, world, preview, live]);
  // Pads with an upcoming launch (pulsing markers), from the world feed.
  const siteLaunches = useMemo(() => {
    const now = Date.now();
    return [...world, ...safeLaunches].filter((launch) => isUpcoming(launch, now));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, safeLaunches, minute]);
  const activeId = selectedId ?? nextLaunch?.id ?? globeLaunches[0]?.id ?? null;

  const tabBottom = Math.max(insets.bottom, 10);
  const panelBottom = tabBottom + TAB_BAR_HEIGHT + 10;
  const panelHeight = Math.round(Math.min(height * 0.6, height - insets.top - panelBottom - 50));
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
  // Keep the live launch in sync with fresh NET/status (holds, recycles, liftoff confirmation).
  useEffect(() => {
    if (!live || live.sim) return;
    const fresh = launches.find((item) => item.id === live.launch.id) ?? world.find((item) => item.id === live.launch.id);
    if (!fresh) return;
    if (fresh.net !== live.launch.net || fresh.status?.abbrev !== live.launch.status?.abbrev || fresh.netPrecision !== live.launch.netPrecision) {
      setLive({ launch: { ...live.launch, ...fresh }, sim: false });
    }
  }, [launches, world, live]);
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
  const toggle = (next: TabId) => {
    setPreview(null);
    setOrbitPick(null);
    if (live) stopLive();
    setTab((current) => (current === next ? null : next));
  };
  const startPreview = (launch: LaunchSummary) => {
    if (live) stopLive();
    setSelectedId(launch.id);
    setPreview(launch);
    setTab(null);
    setOrbitPick(null);
  };

  const lang = useLang();
  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <View style={StyleSheet.absoluteFill}>
        <GlobeSlot
          launches={globeLaunches}
          selectedId={activeId}
          focusId={selectedId}
          width={width}
          height={height}
          topInset={insets.top}
          bottomInset={panelBottom + 4}
          watching={preview !== null || live !== null}
          onSimulate={() => {
            const target = nextLaunch ?? globeLaunches[0];
            if (target) startLive(target, true);
          }}
          onBaseTap={(id) => {
            setTab(null);
            setOrbitPick(null);
            setSelectedBase(id);
          }}
          onOrbitTap={() => {
            setTab(null);
            setPreview(null);
          }}
          onTap={() => {
            if (orbitPick) setOrbitPick(null);
            else if (live) stopLive();
            else if (globePrefs.mode === "bases" && globePrefs.base && !preview && !tab) setSelectedBase(null);
            else if (preview) setPreview(null);
            else if (tab) setTab(null);
          }}
          zoomTop={insets.top + 56}
          sites={siteLaunches}
        />
      </View>
      <Fragment key={lang}>
      <Text pointerEvents="none" style={[styles.legal, { bottom: tabBottom + TAB_BAR_HEIGHT + 4 }]}>
        {t("STARGLOBE · Unofficial fan project, not affiliated with SpaceX")}
      </Text>
      {live ? null : (
        <View pointerEvents="box-none" style={[styles.topStack, { top: insets.top + 4 }]}>
          <CountdownPill launch={nextLaunch} onPress={() => { setPreview(null); setTab("next"); }} />
          <LaunchDayBanner
            launches={safeLaunches}
            onOpen={(launch) => {
              setPreview(null);
              setOrbitPick(null);
              setDetail(launch);
              setTab("launches");
            }}
          />
        </View>
      )}
      <View style={[styles.bell, { top: insets.top + 6 }]} pointerEvents="box-none">
        <RoundButton icon={tab === "alerts" ? "notifications" : "notifications-outline"} label={t("Alerts")} onPress={() => toggle("alerts")} />
      </View>
      {live ? <LiveHud launch={live.launch} sim={live.sim} api={API} top={insets.top} bottom={panelBottom} onClose={stopLive} /> : null}
      {orbitPick && !live && !preview && !tab ? (
        <OrbitCard id={orbitPick} bottom={panelBottom} maxHeight={Math.round(height * 0.46)} onClose={() => setOrbitPick(null)} />
      ) : null}
      {globePrefs.mode === "bases" && !live && !preview && !tab && !orbitPick ? (
        <BaseCard baseId={globePrefs.base} bottom={panelBottom} maxListHeight={Math.round(height * 0.42)} />
      ) : null}
      {preview && !live ? <PreviewSheet launch={preview} bottom={panelBottom} reduce={false} onClose={() => setPreview(null)} /> : null}
      <GlidePanel active={tab} height={panelHeight} bottom={panelBottom} titles={Object.fromEntries(Object.entries(TITLES).map(([k, v]) => [k, t(v)])) as Record<TabId, string>} onClose={() => setTab(null)}>
        {(shown) => {
          if (shown === "next") {
            return (
              <NextPanel
                launch={nextLaunch}
                onShow={() => {
                  if (nextLaunch) setSelectedId(nextLaunch.id);
                  setTab(null);
                }}
                onWatch={() => {
                  if (nextLaunch) startPreview(nextLaunch);
                }}
                onSimulate={() => {
                  if (nextLaunch) startLive(nextLaunch, true);
                }}
              />
            );
          }
          if (shown === "alerts") return <AlertsPanel launches={safeLaunches} />;
          if (shown === "launches") {
            if (detail) {
              return (
                <Push id={detail.id} style={{ flex: 1 }}>
                <LaunchDetailPanel
                  launch={detail}
                  api={API}
                  onBack={() => setDetail(null)}
                  onShow={(launch) => {
                    setSelectedId(launch.id);
                    setTab(null);
                  }}
                  onWatch={startPreview}
                />
                </Push>
              );
            }
            return (
              <Push id="list" style={{ flex: 1 }}>
                <ProviderList launches={world.length ? world : safeLaunches} onOpen={setDetail} />
              </Push>
            );
          }
          if (shown === "eng") return <EngineeringPanel />;
          if (shown === "news") return <NewsPanel />;
          return (
            <StarshipHubPanel
              launches={safeLaunches}
              api={API}
              onPreview={startPreview}
            />
          );
        }}
      </GlidePanel>
      <SolarBodyCard bottom={panelBottom} />
      <FirstOpenHint bottom={panelBottom} />
      <GlassTabBar active={tab} bottom={insets.bottom} onSelect={toggle} />
      </Fragment>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#03060c", overflow: "hidden" },
  topStack: { position: "absolute", left: 60, right: 64, alignItems: "center", gap: 8, zIndex: 50 },
  bell: { position: "absolute", left: 14, zIndex: 51 },
  legal: { position: "absolute", alignSelf: "center", color: "rgba(147,176,196,0.55)", fontSize: 10, letterSpacing: 0.5 },
});
