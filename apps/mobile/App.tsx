import { isUpcoming, type LaunchSummary } from "@starglobe/data";
import { fallbackUpcoming } from "@starglobe/data/fallback";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { CountdownPill, GlassTabBar, GlidePanel, NextPanel, RoundButton, TAB_BAR_HEIGHT, useNow, type TabId } from "./src/hud";
import { EngineeringPanel, NewsPanel, StarshipHubPanel } from "./src/hub-panels";
import { PreviewSheet } from "./src/preview-sheet";
import { Push } from "./src/ui";
import { getInsets } from "./src/insets";
import { AlertsPanel } from "./src/alerts-panel";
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
  recent: LaunchSummary[];
};

function GlobeSlot(props: GlobeSlotProps) {
  const GlobeView = useMemo(loadGlobeView, []);
  if (!GlobeView) return <FallbackGlobe launches={props.launches} height={props.height} />;
  return <GlobeView {...props} />;
}

export default function App() {
  const [tab, setTab] = useState<TabId | null>(null);
  const [launches, setLaunches] = useState<LaunchSummary[]>(fallbackUpcoming);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [world, setWorld] = useState<LaunchSummary[]>([]);
  const [detail, setDetail] = useState<LaunchSummary | null>(null);
  const [preview, setPreview] = useState<LaunchSummary | null>(null);
  const { width, height } = useWindowDimensions();
  const insets = getInsets();

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API}/api/catalog`)
      .then((response) => response.json())
      .then((catalog: { launches?: LaunchSummary[] }) => {
        if (cancelled) return;
        if (Array.isArray(catalog.launches) && catalog.launches.length) setLaunches(catalog.launches);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API}/api/world`)
      .then((response) => response.json())
      .then((data: { launches?: LaunchSummary[] }) => {
        if (!cancelled && Array.isArray(data.launches)) setWorld(data.launches.filter((launch) => Date.parse(launch.net) > Date.now() - 45 * 86400000).slice(0, 200));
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
    const selected = safeLaunches.find((launch) => launch.id === selectedId) ?? world.find((launch) => launch.id === selectedId) ?? (preview?.id === selectedId ? preview : undefined);
    const starship = pool.find((launch) => launch.vehicle.family === "starship");
    for (const launch of [nextLaunch, starship, selected]) {
      if (launch && !next.some((item) => item.id === launch.id)) next.unshift(launch);
    }
    return next.slice(0, 6);
  }, [nextLaunch, safeLaunches, selectedId, upcoming, world, preview]);
  // Pads with an upcoming launch (pulsing markers) and the last few flown launches (faint arcs), from the world feed.
  const siteLaunches = useMemo(() => {
    const now = Date.now();
    return [...world, ...safeLaunches].filter((launch) => isUpcoming(launch, now));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, safeLaunches, minute]);
  const recentLaunches = useMemo(() => {
    const now = Date.now();
    return world
      .filter((launch) => Date.parse(launch.net) < now - 3600000 && launch.status.abbrev === "Success")
      .sort((a, b) => Date.parse(b.net) - Date.parse(a.net))
      .slice(0, 5);
  }, [world]);
  const activeId = selectedId ?? nextLaunch?.id ?? globeLaunches[0]?.id ?? null;

  const tabBottom = Math.max(insets.bottom, 10);
  const panelBottom = tabBottom + TAB_BAR_HEIGHT + 10;
  const panelHeight = Math.round(Math.min(height * 0.6, height - insets.top - panelBottom - 50));
  const toggle = (next: TabId) => {
    setPreview(null);
    setTab((current) => (current === next ? null : next));
  };
  const startPreview = (launch: LaunchSummary) => {
    setSelectedId(launch.id);
    setPreview(launch);
    setTab(null);
  };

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
          watching={preview !== null}
          onTap={() => {
            if (preview) setPreview(null);
            else if (tab) setTab(null);
          }}
          zoomTop={insets.top + 56}
          sites={siteLaunches}
          recent={recentLaunches}
        />
      </View>
      <Text pointerEvents="none" style={[styles.legal, { bottom: tabBottom + TAB_BAR_HEIGHT + 4 }]}>
        STARGLOBE · Unofficial fan project, not affiliated with SpaceX
      </Text>
      <CountdownPill launch={nextLaunch} top={insets.top} onPress={() => { setPreview(null); setTab("next"); }} />
      <View style={[styles.bell, { top: insets.top + 6 }]} pointerEvents="box-none">
        <RoundButton icon={tab === "alerts" ? "notifications" : "notifications-outline"} label="Alerts" onPress={() => toggle("alerts")} />
      </View>
      {preview ? <PreviewSheet launch={preview} bottom={panelBottom} reduce={false} onClose={() => setPreview(null)} /> : null}
      <GlidePanel active={tab} height={panelHeight} bottom={panelBottom} titles={TITLES} onClose={() => setTab(null)}>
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
      <GlassTabBar active={tab} bottom={insets.bottom} onSelect={toggle} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#03060c", overflow: "hidden" },
  bell: { position: "absolute", left: 14, zIndex: 50 },
  legal: { position: "absolute", alignSelf: "center", color: "rgba(147,176,196,0.55)", fontSize: 10, letterSpacing: 0.5 },
});
