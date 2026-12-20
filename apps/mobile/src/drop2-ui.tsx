import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  SOLAR_BODY_CARDS,
  STARSHIP_CUTAWAY_HOTSPOTS,
  earthMarsTelemetry,
  earthMoonTelemetry,
  launchShareText,
  missionScorecard,
  replayShareUrl,
  xIntentUrl,
  type LaunchSummary,
} from "@starglobe/data";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Animated, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, G, Path, Polygon, Rect } from "react-native-svg";
import { getSolarPick, setSolarPick, subscribeSolarPick } from "./globe/globe-prefs";
import { C, tap } from "./ui";

const SITE = "https://star-globe.vercel.app";

/** Mars / Moon info card shown when tapping Mars or Moon in zoomed-out solar-system view. */
export function SolarBodyCard({ bottom }: { bottom: number }) {
  const pick = useSyncExternalStore(subscribeSolarPick, getSolarPick, () => null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!pick) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(id);
  }, [pick]);

  if (!pick) return null;
  const card = SOLAR_BODY_CARDS[pick];
  const mars = pick === "mars" ? earthMarsTelemetry(now) : null;
  const moon = pick === "moon" ? earthMoonTelemetry(now) : null;
  const accent = pick === "mars" ? "#ff9c82" : C.cyan;

  return (
    <View style={[styles.solarCard, { bottom: bottom + 8, borderColor: pick === "mars" ? "rgba(255,125,92,0.55)" : "rgba(126,240,255,0.45)" }]}>
      <View style={styles.rowBetween}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.kicker, { color: accent }]}>{card.subtitle.toUpperCase()}</Text>
          <Text style={styles.title}>{card.title}</Text>
          <Text style={styles.sub}>{card.program}</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={() => { tap("light"); setSolarPick(null); }} style={styles.closeBtn}>
          <Text style={styles.closeTxt}>✕</Text>
        </Pressable>
      </View>

      {mars ? (
        <View style={styles.metricsRow}>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>DISTANCE</Text>
            <Text style={styles.metricVal}>{Math.round(mars.distanceKm / 1e6)}M km</Text>
            <Text style={styles.metricSub}>{mars.distanceAu.toFixed(2)} AU</Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>LIGHT DELAY</Text>
            <Text style={[styles.metricVal, { color: "#ff9c82" }]}>{mars.lightTimeLabel}</Text>
            <Text style={styles.metricSub}>one-way</Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>NEXT WINDOW</Text>
            <Text style={styles.metricVal}>{mars.daysToWindow}d</Text>
            <Text style={styles.metricSub}>{mars.nextWindowIso}</Text>
          </View>
        </View>
      ) : null}

      {moon ? (
        <View style={styles.metricsRow}>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>EARTH → MOON</Text>
            <Text style={styles.metricVal}>{moon.distanceKm.toLocaleString()} km</Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricLabel}>LIGHT DELAY</Text>
            <Text style={[styles.metricVal, { color: C.cyan }]}>{moon.lightTimeLabel}</Text>
          </View>
        </View>
      ) : null}

      <View style={{ marginTop: 8, gap: 4 }}>
        {card.milestones.map((m) => (
          <Text key={m.label} style={styles.milestone}>
            <Text style={styles.milestoneBold}>{m.label}: </Text>
            {m.detail}
            {m.unconfirmed ? " [unconfirmed]" : ""}
          </Text>
        ))}
      </View>
    </View>
  );
}

const HINT_KEY = "starglobe:hint:v1";

/** 3-second first-open discovery hint pill (shown once per install). */
export function FirstOpenHint({ bottom }: { bottom: number }) {
  const [show, setShow] = useState(false);
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(HINT_KEY)
      .then((seen) => {
        if (!alive || seen) return;
        AsyncStorage.setItem(HINT_KEY, "1").catch(() => undefined);
        setShow(true);
        Animated.sequence([
          Animated.timing(opacity, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.delay(3200),
          Animated.timing(opacity, { toValue: 0, duration: 400, useNativeDriver: true }),
        ]).start(() => {
          if (alive) setShow(false);
        });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [opacity]);
  if (!show) return null;
  return (
    <Animated.View pointerEvents="none" style={[styles.hintWrap, { bottom: bottom + 10, opacity }]}>
      <View style={styles.hintPill}>
        <Text style={styles.hintTxt}>Pinch out for Solar System · Tap Mars, Moon, or any site</Text>
      </View>
    </Animated.View>
  );
}

/** Interactive Starship V3 + Super Heavy cutaway with 6 tappable hotspots (react-native-svg). */
export function StarshipCutawayMobile() {
  const [activeId, setActiveId] = useState<string>(STARSHIP_CUTAWAY_HOTSPOTS[0]!.id);
  const active = useMemo(
    () => STARSHIP_CUTAWAY_HOTSPOTS.find((h) => h.id === activeId) ?? STARSHIP_CUTAWAY_HOTSPOTS[0]!,
    [activeId],
  );
  return (
    <View style={styles.cutawayCard}>
      <View style={styles.rowBetween}>
        <Text style={[styles.kicker, { color: C.warm }]}>INTERACTIVE CUTAWAY · STARSHIP V3</Text>
        <Text style={styles.sub}>Tap a hotspot</Text>
      </View>
      <View style={{ alignItems: "center", marginVertical: 8 }}>
        <Svg viewBox="0 0 200 440" width={115} height={240}>
          <Path d="M100 14 C82 32 76 62 76 92 L76 202 L124 202 L124 92 C124 62 118 32 100 14 Z" fill="#172434" stroke="#7ef0ff" strokeWidth={1.5} />
          <Polygon points="76,56 58,86 76,92" fill="#23364b" stroke="#9fb6c6" strokeWidth={1} />
          <Polygon points="124,56 142,86 124,92" fill="#23364b" stroke="#9fb6c6" strokeWidth={1} />
          <Polygon points="76,162 52,198 76,202" fill="#23364b" stroke="#9fb6c6" strokeWidth={1} />
          <Polygon points="124,162 148,198 124,202" fill="#23364b" stroke="#9fb6c6" strokeWidth={1} />
          <Rect x={76} y={88} width={12} height={114} fill="#090f18" opacity={0.85} />
          <Rect x={75} y={202} width={50} height={20} fill="#3a261d" stroke="#ffc78a" strokeWidth={1.5} />
          <Rect x={76} y={222} width={48} height={184} fill="#131e2c" stroke="#9fb6c6" strokeWidth={1.5} />
          <Rect x={54} y={242} width={22} height={10} rx={2} fill="#2b3d52" stroke="#ffc78a" strokeWidth={1} />
          <Rect x={124} y={242} width={22} height={10} rx={2} fill="#2b3d52" stroke="#ffc78a" strokeWidth={1} />
          <Path d="M74 406 L126 406 L120 422 L80 422 Z" fill="#ff5a36" opacity={0.45} />
          {STARSHIP_CUTAWAY_HOTSPOTS.map((h) => {
            const on = h.id === active.id;
            return (
              <G key={h.id} onPress={() => { tap("light"); setActiveId(h.id); }}>
                <Circle cx={h.x} cy={h.y} r={on ? 14 : 10} fill={on ? "rgba(255,199,138,0.28)" : "rgba(126,240,255,0.18)"} />
                <Circle cx={h.x} cy={h.y} r={on ? 6 : 4.5} fill={on ? "#ffc78a" : "#7ef0ff"} stroke="#03060c" strokeWidth={1.5} />
              </G>
            );
          })}
        </Svg>
      </View>
      <View style={styles.chipWrap}>
        {STARSHIP_CUTAWAY_HOTSPOTS.map((h) => {
          const on = h.id === active.id;
          return (
            <Pressable key={h.id} onPress={() => { tap("light"); setActiveId(h.id); }} style={[styles.chip, on && styles.chipOn]}>
              <Text style={[styles.chipTxt, on && { color: C.warm }]}>{h.shortLabel}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.detailBox}>
        <Text style={styles.detailTitle}>
          {active.label}
          {active.unconfirmed ? " (unconfirmed)" : ""}
        </Text>
        <Text style={styles.detailSpec}>{active.spec}</Text>
        <Text style={styles.detailBody}>{active.detail}</Text>
      </View>
    </View>
  );
}

/** Subscribable webcal button for mobile Starship hub. */
export function SubscribeCalendarButtonMobile() {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        tap("light");
        Linking.openURL("webcal://star-globe.vercel.app/api/calendar/starship.ics").catch(() => undefined);
      }}
      style={styles.calSubBtn}
    >
      <Text style={styles.calSubTxt}>📅 Subscribe to Starship Calendar (auto-updates)</Text>
    </Pressable>
  );
}

/** Add to Calendar (.ics), Mission Scorecard, and X Share strip inside mobile launch detail. */
export function LaunchExtrasMobile({ launch }: { launch: LaunchSummary }) {
  const scorecard = useMemo(() => missionScorecard(launch), [launch]);
  const tweetUrl = useMemo(() => xIntentUrl(launchShareText(launch), replayShareUrl(launch)), [launch]);
  const icsUrl = `${SITE}/api/launches/${encodeURIComponent(launch.slug)}/calendar.ics`;
  return (
    <View style={styles.extrasBox}>
      <View style={styles.chipWrap}>
        {scorecard.map((item) => (
          <View
            key={item.id}
            style={[
              styles.scoreChip,
              item.state === "done" && { borderColor: "rgba(94,230,160,0.45)" },
              item.state === "failed" && { borderColor: "rgba(255,107,107,0.45)" },
            ]}
          >
            <Text
              style={[
                styles.scoreTxt,
                item.state === "done" && { color: "#5ee6a0" },
                item.state === "failed" && { color: "#ff6b6b" },
              ]}
            >
              {item.state === "done" ? "✓ " : item.state === "failed" ? "✕ " : "○ "}
              {item.label}
            </Text>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
        <Pressable
          accessibilityRole="button"
          onPress={() => { tap("light"); Linking.openURL(icsUrl).catch(() => undefined); }}
          style={styles.actionBtn}
        >
          <Text style={styles.actionTxt}>📅 Add to Calendar</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => { tap("light"); Linking.openURL(tweetUrl).catch(() => undefined); }}
          style={[styles.actionBtn, { borderColor: "rgba(255,198,90,0.45)" }]}
        >
          <Text style={[styles.actionTxt, { color: C.warm }]}>𝕏 Share Scorecard</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  solarCard: { position: "absolute", left: 12, right: 12, zIndex: 40, borderRadius: 22, borderWidth: 1, backgroundColor: "rgba(5,12,22,0.92)", padding: 14 },
  rowBetween: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 },
  kicker: { fontSize: 10, fontWeight: "700", letterSpacing: 1.5 },
  title: { color: "#ffffff", fontSize: 18, fontWeight: "700", marginTop: 2 },
  sub: { color: C.dim, fontSize: 11 },
  closeBtn: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: "rgba(255,255,255,0.16)" },
  closeTxt: { color: C.dim, fontSize: 12 },
  metricsRow: { flexDirection: "row", gap: 8, marginTop: 10, padding: 8, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.04)", borderWidth: 1, borderColor: "rgba(255,255,255,0.08)" },
  metricBox: { flex: 1, alignItems: "center" },
  metricLabel: { color: C.dim, fontSize: 9, letterSpacing: 1 },
  metricVal: { color: "#ffffff", fontSize: 13, fontWeight: "700", marginTop: 2 },
  metricSub: { color: C.dim, fontSize: 10 },
  milestone: { color: C.dim, fontSize: 11, lineHeight: 16 },
  milestoneBold: { color: "#ffffff", fontWeight: "600" },
  hintWrap: { position: "absolute", left: 16, right: 16, alignItems: "center", zIndex: 35 },
  hintPill: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: "rgba(5,12,22,0.88)", borderWidth: 1, borderColor: "rgba(126,240,255,0.35)" },
  hintTxt: { color: C.cyan, fontSize: 11, fontWeight: "600" },
  cutawayCard: { borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,198,90,0.28)", backgroundColor: "rgba(255,255,255,0.03)", padding: 12, marginBottom: 10 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: "rgba(126,240,255,0.22)" },
  chipOn: { borderColor: C.warm, backgroundColor: "rgba(255,198,90,0.14)" },
  chipTxt: { color: C.dim, fontSize: 11 },
  detailBox: { marginTop: 8, borderRadius: 12, borderWidth: 1, borderColor: "rgba(126,240,255,0.15)", backgroundColor: "rgba(0,0,0,0.28)", padding: 10 },
  detailTitle: { color: "#ffffff", fontSize: 13, fontWeight: "700" },
  detailSpec: { color: C.cyan, fontSize: 11, marginTop: 2 },
  detailBody: { color: C.dim, fontSize: 12, marginTop: 4, lineHeight: 17 },
  calSubBtn: { marginTop: 8, borderRadius: 14, borderWidth: 1, borderColor: "rgba(126,240,255,0.35)", backgroundColor: "rgba(126,240,255,0.08)", paddingVertical: 10, paddingHorizontal: 12, alignItems: "center" },
  calSubTxt: { color: C.cyan, fontSize: 12, fontWeight: "600" },
  extrasBox: { marginTop: 10, borderRadius: 14, borderWidth: 1, borderColor: "rgba(126,240,255,0.16)", backgroundColor: "rgba(255,255,255,0.03)", padding: 10 },
  scoreChip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, borderWidth: 1, borderColor: "rgba(126,240,255,0.22)" },
  scoreTxt: { color: C.dim, fontSize: 10 },
  actionBtn: { flex: 1, borderRadius: 999, borderWidth: 1, borderColor: "rgba(126,240,255,0.35)", paddingVertical: 8, alignItems: "center" },
  actionTxt: { color: C.cyan, fontSize: 12, fontWeight: "600" },
});
