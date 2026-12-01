import { formatWhen, missionShortName, tickerLaunches, vehicleHue, type LaunchSummary, type StarshipFlightRecord } from "@starglobe/data";
import { fallbackUpcoming } from "@starglobe/data/fallback";
import { starshipRegistrySnapshot } from "@starglobe/data/registry";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

type Tab = "launches" | "registry";

const API = process.env.EXPO_PUBLIC_API_BASE;

export default function App() {
  const [tab, setTab] = useState<Tab>("launches");
  const [launches, setLaunches] = useState<LaunchSummary[]>(fallbackUpcoming);
  const [flights, setFlights] = useState<StarshipFlightRecord[]>(starshipRegistrySnapshot.flights);
  const [note, setNote] = useState(API ? "Loading live feed" : "Shared Launch Library snapshot");

  useEffect(() => {
    if (!API) return;
    let cancelled = false;
    Promise.all([
      fetch(`${API}/api/catalog`).then((response) => response.json()),
      fetch(`${API}/api/starship`).then((response) => response.json()),
    ])
      .then(([catalog, registry]) => {
        if (cancelled) return;
        if (Array.isArray(catalog.launches)) setLaunches(catalog.launches);
        if (Array.isArray(registry.flights)) setFlights(registry.flights);
        setNote(catalog.source === "live" ? "Live Launch Library feed" : "Cached Launch Library feed");
      })
      .catch(() => {
        if (!cancelled) setNote("Live feed unavailable. Showing the shared snapshot.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const safeLaunches = Array.isArray(launches) ? launches : [];
  const ticker = tickerLaunches(safeLaunches);
  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <Text style={styles.kicker}>STARGLOBE</Text>
      <Text style={styles.note}>{note}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.ticker}>
        {(ticker.length ? ticker : safeLaunches.slice(0, 6)).map((launch) => (
          <Text key={launch.id} style={[styles.tick, vehicleHue(launch.vehicle.family) === "red" && styles.red]}>
            {missionShortName(launch.name)} · {formatWhen(launch)}
          </Text>
        ))}
      </ScrollView>
      <View style={styles.tabs}>
        <Pressable onPress={() => setTab("launches")} style={[styles.tab, tab === "launches" && styles.tabOn]}>
          <Text style={styles.tabText}>Launches</Text>
        </Pressable>
        <Pressable onPress={() => setTab("registry")} style={[styles.tab, tab === "registry" && styles.tabOn]}>
          <Text style={styles.tabText}>Registry</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.list}>
        {tab === "launches"
          ? safeLaunches.slice(0, 40).map((launch) => (
              <View key={launch.id} style={styles.card}>
                <Text style={[styles.title, vehicleHue(launch.vehicle.family) === "red" && styles.red]}>{missionShortName(launch.name)}</Text>
                <Text style={styles.meta}>
                  {formatWhen(launch)} · {launch.pad.name} · {launch.status.abbrev}
                </Text>
              </View>
            ))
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
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#03060c", paddingTop: 54, paddingHorizontal: 16 },
  kicker: { color: "#7ef0ff", letterSpacing: 3, fontSize: 12 },
  note: { color: "#93b0c4", marginTop: 6, marginBottom: 10 },
  ticker: { minHeight: 28, maxHeight: 44, marginBottom: 12 },
  tick: { color: "#7ef0ff", marginRight: 18, fontSize: 15, lineHeight: 22 },
  red: { color: "#ff3355" },
  tabs: { flexDirection: "row", gap: 8, marginBottom: 12 },
  tab: { borderRadius: 999, borderWidth: 1, borderColor: "#245", paddingHorizontal: 14, paddingVertical: 6 },
  tabOn: { backgroundColor: "#123", borderColor: "#7ef0ff" },
  tabText: { color: "#e9f6ff" },
  list: { paddingBottom: 40, gap: 8 },
  card: { borderWidth: 1, borderColor: "#1c3344", borderRadius: 16, padding: 12, marginBottom: 8 },
  title: { color: "white", fontSize: 18 },
  meta: { color: "#93b0c4", marginTop: 4 },
});
