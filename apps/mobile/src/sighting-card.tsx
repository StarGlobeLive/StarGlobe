import AsyncStorage from "@react-native-async-storage/async-storage";
import { PLANNER_CITIES, SIGHTING_TEXT, planSighting, type LaunchSummary, type PlannerCity, type SightingPlan } from "@starglobe/data";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Line, Polyline, Text as SvgText } from "react-native-svg";
import { setObserver } from "./globe/globe-prefs";
import { C, Icon, tap } from "./ui";

const PLACE_KEY = "starglobe:observer:v1";

type LocationModule = typeof import("expo-location");
function loadLocation(): LocationModule | null {
  try {
    return require("expo-location") as LocationModule;
  } catch {
    return null;
  }
}

const LEVEL_COLOR = { likely: C.green, possible: C.amber, unlikely: C.dim } as const;

/** "Can I see it?" planner for one launch: visibility, where to look (compass + elevation), when, jellyfish odds. */
export function SightingCard({ launch, onShow }: { launch: LaunchSummary; onShow?: (launch: LaunchSummary) => void }) {
  const [place, setPlace] = useState<PlannerCity | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(PLACE_KEY)
      .then((raw) => {
        const stored = raw ? (JSON.parse(raw) as PlannerCity) : null;
        if (stored && Number.isFinite(stored.lat) && Number.isFinite(stored.lon)) setPlace(stored);
      })
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    if (place) setObserver(place.lat, place.lon);
  }, [place]);
  const plan = useMemo(() => (place ? planSighting(place.lat, place.lon, launch) : null), [place, launch]);
  const choose = (next: PlannerCity) => {
    setPlace(next);
    setError(null);
    AsyncStorage.setItem(PLACE_KEY, JSON.stringify(next)).catch(() => undefined);
  };
  const locate = async () => {
    tap("light");
    const Location = loadLocation();
    if (!Location) {
      setError(SIGHTING_TEXT.unavailable);
      return;
    }
    setBusy(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setError(SIGHTING_TEXT.denied);
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
      // Rounded to ~1 km: enough for sky geometry, and nothing finer is stored.
      choose({ name: SIGHTING_TEXT.myLocation, lat: Math.round(position.coords.latitude * 100) / 100, lon: Math.round(position.coords.longitude * 100) / 100 });
    } catch {
      setError(SIGHTING_TEXT.unavailable);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={styles.card}>
      <Text style={styles.kicker}>{SIGHTING_TEXT.title}</Text>
      <Text style={styles.intro}>{SIGHTING_TEXT.intro}</Text>
      <Pressable accessibilityRole="button" onPress={locate} disabled={busy} style={styles.locate}>
        <Icon name="locate" size={15} color={C.cyan} />
        <Text style={styles.locateText}>{busy ? SIGHTING_TEXT.locating : SIGHTING_TEXT.useLocation}</Text>
      </Pressable>
      <Text style={styles.small}>{SIGHTING_TEXT.pickCity}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 4 }}>
        {PLANNER_CITIES.map((city) => {
          const on = place?.name === city.name;
          return (
            <Pressable key={city.name} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => choose(city)} style={[styles.chip, on && styles.chipOn]}>
              <Text style={[styles.chipText, on && { color: "#03060c" }]}>{city.name}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {error ? <Text style={[styles.small, { color: C.redSoft }]}>{error}</Text> : null}
      {place && plan ? <PlanView plan={plan} place={place} /> : null}
      {place && plan && onShow ? (
        <Pressable accessibilityRole="button" onPress={() => onShow(launch)} style={styles.locate}>
          <Icon name="globe-outline" size={15} color={C.cyan} />
          <Text style={styles.locateText}>{SIGHTING_TEXT.showOnGlobe}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function PlanView({ plan, place }: { plan: SightingPlan; place: PlannerCity }) {
  const best = plan.best;
  const time = best ? new Date(best.timeMs).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : null;
  return (
    <View style={{ marginTop: 8 }}>
      <Text style={styles.small}>{SIGHTING_TEXT.from(place.name)}</Text>
      <Text style={[styles.headline, { color: LEVEL_COLOR[plan.level] }]}>{plan.headline}</Text>
      <View style={styles.row}>
        <SkyDome plan={plan} />
        <View style={{ flex: 1, gap: 4 }}>
          {best ? (
            <>
              <Text style={styles.line}>{best.elevationDeg < 3 ? SIGHTING_TEXT.lowLook(best.compass) : SIGHTING_TEXT.look(best.compass, Math.round(best.elevationDeg))}</Text>
              <Text style={styles.line}>{SIGHTING_TEXT.when(time ?? "")}</Text>
              <Text style={styles.small}>{SIGHTING_TEXT.distance(best.distanceKm)}</Text>
            </>
          ) : (
            <Text style={styles.line}>{SIGHTING_TEXT.noView}</Text>
          )}
        </View>
      </View>
      <Text style={styles.line}>{SIGHTING_TEXT.jellyfish[plan.jellyfish]}</Text>
      <Text style={styles.small}>
        {plan.approximate ? SIGHTING_TEXT.approxTime + " " : ""}
        {SIGHTING_TEXT.approxNote}
      </Text>
    </View>
  );
}

/** Sky dome: outer ring = horizon, centre = overhead; the visible track and the best moment. */
function SkyDome({ plan }: { plan: SightingPlan }) {
  const size = 128;
  const c = size / 2;
  const r = 52;
  const xy = (az: number, el: number) => {
    const d = r * (1 - Math.max(0, Math.min(90, el)) / 90);
    const a = (az * Math.PI) / 180;
    return [c + d * Math.sin(a), c - d * Math.cos(a)] as const;
  };
  const points = plan.path.map((p) => xy(p.azimuthDeg, p.elevationDeg).join(",")).join(" ");
  const best = plan.best ? xy(plan.best.azimuthDeg, plan.best.elevationDeg) : null;
  const labels = SIGHTING_TEXT.compassNESW;
  return (
    <View accessible accessibilityLabel={SIGHTING_TEXT.graphicLabel}>
      <Svg width={size} height={size}>
        <Circle cx={c} cy={c} r={r} stroke="rgba(143,227,255,0.55)" strokeWidth={1} fill="rgba(143,227,255,0.05)" />
        <Circle cx={c} cy={c} r={(r * 2) / 3} stroke="rgba(143,227,255,0.2)" strokeWidth={1} fill="none" />
        <Circle cx={c} cy={c} r={r / 3} stroke="rgba(143,227,255,0.2)" strokeWidth={1} fill="none" />
        <Line x1={c - r} y1={c} x2={c + r} y2={c} stroke="rgba(143,227,255,0.15)" />
        <Line x1={c} y1={c - r} x2={c} y2={c + r} stroke="rgba(143,227,255,0.15)" />
        <SvgText x={c} y={c - r - 3} fill={C.dim} fontSize={9} textAnchor="middle">{labels[0]}</SvgText>
        <SvgText x={c + r + 6} y={c + 3} fill={C.dim} fontSize={9} textAnchor="middle">{labels[1]}</SvgText>
        <SvgText x={c} y={c + r + 10} fill={C.dim} fontSize={9} textAnchor="middle">{labels[2]}</SvgText>
        <SvgText x={c - r - 6} y={c + 3} fill={C.dim} fontSize={9} textAnchor="middle">{labels[3]}</SvgText>
        {plan.path.length > 1 ? <Polyline points={points} stroke={C.warm} strokeWidth={2} fill="none" /> : null}
        {best ? <Circle cx={best[0]} cy={best[1]} r={4} fill={C.warm} /> : null}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(143,227,255,0.3)", borderRadius: 16, padding: 12, marginTop: 12, backgroundColor: "rgba(143,227,255,0.04)" },
  kicker: { color: C.warm, fontSize: 10, letterSpacing: 1.8 },
  intro: { color: C.dim, fontSize: 12, lineHeight: 17, marginTop: 4 },
  locate: { marginTop: 8, minHeight: 42, borderRadius: 12, borderWidth: 1, borderColor: "rgba(126,240,255,0.45)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  locateText: { color: C.cyan, fontSize: 13, fontWeight: "600" },
  small: { color: C.dim, fontSize: 11, marginTop: 6 },
  chip: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(143,227,255,0.4)", paddingHorizontal: 10, paddingVertical: 6 },
  chipOn: { backgroundColor: C.cyan, borderColor: C.cyan },
  chipText: { color: C.text, fontSize: 12 },
  headline: { fontSize: 17, fontWeight: "700", marginTop: 2 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 6 },
  line: { color: C.text, fontSize: 13, lineHeight: 18, marginTop: 4 },
});
