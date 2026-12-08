import { formatWhen, isUpcoming, missionShortName, tickerLaunches, vehicleHue, type LaunchSummary, type StarshipFlightRecord } from "@starglobe/data";
import { fallbackUpcoming } from "@starglobe/data/fallback";
import { starshipRegistrySnapshot } from "@starglobe/data/registry";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { AlertsPanel } from "./src/alerts-panel";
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

type Tab = "launches" | "registry" | "alerts";

const API = (process.env.EXPO_PUBLIC_API_BASE ?? "https://star-globe.vercel.app").replace(/\/$/, "");

function GlobeSlot(props: { launches: LaunchSummary[]; selectedId: string | null; height: number }) {
  const GlobeView = useMemo(loadGlobeView, []);
  if (!GlobeView) return <FallbackGlobe launches={props.launches} height={props.height} />;
  return <GlobeView launches={props.launches} selectedId={props.selectedId} height={props.height} />;
}

export default function App() {
  const [tab, setTab] = useState<Tab>("launches");
  const [launches, setLaunches] = useState<LaunchSummary[]>(fallbackUpcoming);
  const [flights, setFlights] = useState<StarshipFlightRecord[]>(starshipRegistrySnapshot.flights);
  const [note, setNote] = useState("Loading the launch feed");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { height } = useWindowDimensions();

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch(`${API}/api/catalog`).then((response) => response.json()),
      fetch(`${API}/api/starship`).then((response) => response.json()),
    ])
      .then(([catalog, registry]) => {
        if (cancelled) return;
        if (Array.isArray(catalog.launches) && catalog.launches.length) setLaunches(catalog.launches);
        if (Array.isArray(registry.flights) && registry.flights.length) setFlights(registry.flights);
        setNote(catalog.source === "live" ? "Live Launch Library feed" : "Cached Launch Library feed");
      })
      .catch(() => {
        if (!cancelled) setNote("Live feed unavailable. Showing the shared snapshot.");
      });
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
  const ticker = tickerLaunches(safeLaunches);
  const globeLaunches = useMemo(() => {
    const pool = upcoming.length ? upcoming : safeLaunches.slice(0, 6);
    const next = pool.slice(0, 5);
    const selected = safeLaunches.find((launch) => launch.id === selectedId);
    const starship = pool.find((launch) => launch.vehicle.family === "starship");
    for (const launch of [starship, selected]) {
      if (launch && !next.some((item) => item.id === launch.id)) next.unshift(launch);
    }
    return next.slice(0, 6);
  }, [safeLaunches, selectedId, upcoming]);
  const activeId = selectedId ?? globeLaunches[0]?.id ?? null;
  const globeHeight = Math.max(230, Math.min(340, Math.round(height * 0.36)));

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <Text style={styles.kicker}>STARGLOBE</Text>
      <Text style={styles.disclaimer}>Unofficial fan project, not affiliated with SpaceX</Text>
      <Text style={styles.note}>{note}</Text>
      {tab === "launches" ? <GlobeSlot launches={globeLaunches} selectedId={activeId} height={globeHeight} /> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.ticker}>
        {(ticker.length ? ticker : safeLaunches.slice(0, 6)).map((launch) => (
          <Text key={launch.id} style={[styles.tick, vehicleHue(launch.vehicle.family) === "red" && styles.red]}>
            {missionShortName(launch.name)} · {formatWhen(launch)}
          </Text>
        ))}
      </ScrollView>
      <View style={styles.tabs}>
        <TabButton label="Launches" on={tab === "launches"} onPress={() => setTab("launches")} />
        <TabButton label="Registry" on={tab === "registry"} onPress={() => setTab("registry")} />
        <TabButton label="Alerts" on={tab === "alerts"} onPress={() => setTab("alerts")} />
      </View>
      {tab === "alerts" ? (
        <AlertsPanel launches={safeLaunches} />
      ) : (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.list}>
          {tab === "launches"
            ? (upcoming.length ? upcoming : safeLaunches).slice(0, 40).map((launch) => {
                const on = launch.id === activeId;
                return (
                  <Pressable key={launch.id} onPress={() => setSelectedId(launch.id)} style={[styles.card, on && styles.cardOn]}>
                    <Text style={[styles.title, vehicleHue(launch.vehicle.family) === "red" && styles.red]}>{missionShortName(launch.name)}</Text>
                    <Text style={styles.meta}>
                      {formatWhen(launch)} · {launch.pad.name} · {launch.status.abbrev}
                    </Text>
                  </Pressable>
                );
              })
            : flights.map((flight) => (
                <View key={flight.id} style={styles.card}>
                  <Text style={[styles.title, styles.red]}>Flight {flight.flightNumber}</Text>
                  <Text style={styles.meta}>
                    {formatWhen(flight)} · {flight.padName}
                  </Text>
                  <Text style={styles.meta}>
                    {flight.boosterSerial ?? "Booster n/a"} · {flight.shipSerial ?? "Ship n/a"} · {flight.status.abbrev}
                  </Text>
                  <Text style={styles.meta}>
                    Booster {flight.boosterRecovery.kind} · Ship {flight.shipReentry.kind} · approximate track
                  </Text>
                </View>
              ))}
        </ScrollView>
      )}
    </View>
  );
}

function TabButton({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.tab, on && styles.tabOn]}>
      <Text style={styles.tabText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#03060c", paddingTop: 54, paddingHorizontal: 16, overflow: "hidden" },
  kicker: { color: "#7ef0ff", letterSpacing: 3, fontSize: 12 },
  note: { color: "#93b0c4", marginTop: 4, marginBottom: 8 },
  ticker: { minHeight: 28, maxHeight: 36, marginTop: 8, marginBottom: 8 },
  tick: { color: "#7ef0ff", marginRight: 18, fontSize: 14, lineHeight: 22 },
  red: { color: "#ff3355" },
  tabs: { flexDirection: "row", gap: 8, marginBottom: 10 },
  tab: { borderRadius: 999, borderWidth: 1, borderColor: "#245", paddingHorizontal: 14, paddingVertical: 6 },
  tabOn: { backgroundColor: "#123", borderColor: "#7ef0ff" },
  tabText: { color: "#e9f6ff" },
  scroll: { flex: 1, minHeight: 0 },
  list: { paddingBottom: 16 },
  card: {
    borderWidth: 1,
    borderColor: "rgba(126,240,255,0.28)",
    borderRadius: 18,
    padding: 14,
    marginBottom: 8,
    backgroundColor: "rgba(7,17,29,0.62)",
  },
  cardOn: { borderColor: "#7ef0ff" },
  title: { color: "white", fontSize: 17 },
  meta: { color: "#93b0c4", marginTop: 4 },
  disclaimer: { color: "#6e8796", fontSize: 12, marginTop: 4, marginBottom: 2 },
});
