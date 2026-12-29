import { ShotLabel, TimelineSlider } from "./timeline-slider";
import {
  SIM_START_SEC,
  formatLiveClock,
  liveMilestoneAt,
  liveMilestones,
  missionShortName,
  simRate,
  replayProfileFor,
  liveGate,
  liftoffConfirmed,
  liveTSec,
  newLiftoffWatch,
  updateLiftoffWatch,
  type LiveGate,
  type LiftoffWatch,
  type LaunchSummary, t as tx, uiLocale } from "@starglobe/data";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Animated, Easing, Linking, PanResponder, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { armLive, autoCamera, getReplaySnapshot, replayClock, resumeAutoCamera, setAutoCameraEnabled, setLiveGate, stopReplay, subscribeReplay, tickLiveFallback, type ReplaySpeed } from "./globe/replay-clock";
import { C, Glass, Icon, tap } from "./ui";

const MONO = Platform.OS === "ios" ? "Menlo" : "monospace";

/**
 * Live Launch mode HUD: the ticker turns into a terminal-count / ascent clock, a bottom glass card carries
 * altitude, speed, sim controls, the webcast button and a 48 pt close. Swipe down or tap the globe to exit.
 */
export function LiveHud({
  launch,
  sim,
  api,
  top,
  bottom,
  onClose,
}: {
  launch: LaunchSummary;
  sim: boolean;
  api: string;
  top: number;
  bottom: number;
  onClose: () => void;
}) {
  const profile = useMemo(() => replayProfileFor(launch), [launch]);
  const marks = useMemo(() => liveMilestones(profile), [profile]);
  const snap = useSyncExternalStore(subscribeReplay, getReplaySnapshot, getReplaySnapshot);
  const [, setCamTick] = useState(0);
  const t = snap.live ? snap.tSec : sim ? SIM_START_SEC : -60;
  const milestone = liveMilestoneAt(profile, t);
  const [webcast, setWebcast] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const bannerAnim = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(1)).current;
  const enter = useRef(new Animated.Value(0)).current;
  const drag = useRef(new Animated.Value(0)).current;
  const dot = useRef(new Animated.Value(0)).current;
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
    Animated.timing(enter, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(dot, { toValue: 1, duration: 520, useNativeDriver: true }),
      Animated.timing(dot, { toValue: 0, duration: 520, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [enter, dot]);

  useEffect(() => {
    if (sim) return;
    let alive = true;
    fetch(`${api}/api/launches/${encodeURIComponent(launch.slug)}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { vidUrls?: { url?: string }[] } | null) => {
        const url = data?.vidUrls?.find((item) => item?.url)?.url;
        if (alive && url) setWebcast(url);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [api, launch.slug, sim]);

  // Haptics and celebration banners when the clock crosses a moment.
  const prev = useRef<number | null>(null);
  useEffect(() => {
    if (!snap.live) return;
    if (!sim && !replayClock.liftoffConfirmed && t >= -0.1) {
      prev.current = t;
      return;
    }
    const before = prev.current;
    prev.current = t;
    if (before === null || t <= before || t - before > 30) return;
    const crossed = (mark: number) => before < mark && t >= mark;
    for (let k = -10; k <= -1; k += 1) if (crossed(k)) tap("light");
    for (const mark of marks) {
      if (!crossed(mark.tSec)) continue;
      if (mark.haptic) tap(mark.haptic);
      if (mark.banner) setBanner(mark.banner);
    }
  }, [t, snap.live, marks]);

  useEffect(() => {
    Animated.sequence([
      Animated.timing(pop, { toValue: 1.12, duration: 140, useNativeDriver: true }),
      Animated.spring(pop, { toValue: 1, useNativeDriver: true, friction: 5 }),
    ]).start();
  }, [milestone?.id, pop]);

  useEffect(() => {
    if (!banner) return;
    bannerAnim.setValue(0);
    Animated.sequence([
      Animated.spring(bannerAnim, { toValue: 1, useNativeDriver: true, friction: 6 }),
      Animated.delay(2600),
      Animated.timing(bannerAnim, { toValue: 0, duration: 450, useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (finished) setBanner(null);
    });
  }, [banner, bannerAnim]);

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_e, g) => g.dy > 5 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_e, g) => drag.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_e, g) => {
        if (g.dy > 60 || g.vy > 0.7) {
          tap("light");
          closeRef.current();
        } else Animated.spring(drag, { toValue: 0, useNativeDriver: true }).start();
      },
      onPanResponderTerminate: () => Animated.spring(drag, { toValue: 0, useNativeDriver: true }).start(),
    }),
  ).current;

  const counting = t < 0;
  const done = t >= profile.durationSec - 0.5;
  const startSec = sim ? SIM_START_SEC : -60;
  const pct = Math.min(100, Math.max(0, ((t - startSec) / (profile.durationSec - startSec)) * 100));
  const accent = profile.accent === "red" ? C.warm : C.cyan;
  const speeds: (ReplaySpeed | "auto")[] = ["auto", 1, 5, 15];
  const translateY = Animated.add(enter.interpolate({ inputRange: [0, 1], outputRange: [220, 0] }), drag);
  const holdLabel = !sim && gate === "hold" ? "HOLD" : !sim && gate === "awaiting" ? "AWAITING LIFTOFF CONFIRMATION" : !sim && gate === "scrubbed" ? "SCRUBBED · NO LIFTOFF" : null;
  const label = holdLabel ?? (done ? "MISSION COMPLETE" : milestone?.label ?? "TERMINAL COUNT");
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View pointerEvents="none" style={[s.tickerWrap, { top: top + 2, opacity: enter }]}>
        <View style={s.liveRow}>
          <Animated.View style={[s.dot, { backgroundColor: sim ? C.cyan : "#ff4457", opacity: dot.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) }]} />
          <Text style={[s.liveTag, { color: sim ? C.cyan : "#ff6b84" }]}>{sim ? "SIMULATION" : "LIVE"}</Text>
        </View>
        <Animated.Text style={[s.phase, { transform: [{ scale: pop }] }]} numberOfLines={1}>
          {label}
        </Animated.Text>
        <Text style={[s.clock, counting ? s.clockCount : s.clockAscent]} numberOfLines={1} adjustsFontSizeToFit>
          {formatLiveClock(t)}
        </Text>
        <Text style={s.mission} numberOfLines={1}>
          {missionShortName(launch.name)}
        </Text>
      </Animated.View>

      {banner ? (
        <Animated.View
          pointerEvents="none"
          style={[s.bannerWrap, { opacity: bannerAnim, transform: [{ scale: bannerAnim.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] }]}
        >
          <Glass style={s.banner} intensity={60}>
            <Text style={s.bannerText}>{banner}</Text>
          </Glass>
        </Animated.View>
      ) : null}

      <Animated.View style={[s.wrap, { bottom, opacity: enter, transform: [{ translateY }] }]}>
        <Glass style={[s.card, { borderColor: counting ? "rgba(255,68,87,0.45)" : "rgba(126,240,255,0.35)" }]} intensity={70}>
          <View {...pan.panHandlers}>
            <View style={s.grabber} />
            <View style={s.head}>
              <View style={{ flex: 1 }}>
                <Text style={[s.kicker, { color: accent }]}>{sim ? "SIMULATED LIVE LAUNCH" : "LIVE LAUNCH MODE"}</Text>
                <Text style={s.meta}>
                  {counting ? "On the pad" : `${snap.altKm.toFixed(0)} km · ${Math.round(snap.speedKmh).toLocaleString(uiLocale())} km/h`}
                </Text>
              </View>
              {webcast ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={tx("Watch the live webcast")}
                  onPress={() => {
                    tap("medium");
                    Linking.openURL(webcast).catch(() => undefined);
                  }}
                  style={s.watch}
                >
                  <Icon name="logo-youtube" size={16} color="#fff" />
                  <Text style={s.watchText}>{tx("Watch live")}</Text>
                </Pressable>
              ) : null}
              <Pressable accessibilityRole="button" accessibilityLabel={tx("Exit live launch mode")} onPress={() => { tap("medium"); onClose(); }} style={s.close} hitSlop={10}>
                <Icon name="close" size={24} color="#ffffff" />
              </Pressable>
            </View>
          </View>
          <View style={s.bar}>
            <View style={[s.barFill, { width: `${pct}%`, backgroundColor: counting ? "#ff4457" : accent }]} />
          </View>
          {sim ? (
            <View style={s.controls}>
              {speeds.map((speed) => {
                const on = speed === "auto" ? snap.auto : !snap.auto && snap.speed === speed;
                return (
                  <Pressable
                    key={String(speed)}
                    onPress={() => {
                      tap("select");
                      if (speed === "auto") replayClock.auto = true;
                      else {
                        replayClock.auto = false;
                        replayClock.speed = speed;
                      }
                      if (replayClock.tSec >= profile.durationSec) replayClock.tSec = SIM_START_SEC;
                      replayClock.playing = true;
                    }}
                    style={[s.speed, on && { backgroundColor: "rgba(255,255,255,0.18)" }]}
                  >
                    <Text style={[s.speedText, on && { color: "#fff", fontWeight: "700" }]}>{speed === "auto" ? "Auto" : `${speed}×`}</Text>
                  </Pressable>
                );
              })}
              <Pressable
                accessibilityLabel={tx("Restart simulation")}
                onPress={() => {
                  tap("light");
                  armLive(profile, { sim: true, netMs: 0, startSec: SIM_START_SEC });
                }}
                style={s.speed}
              >
                <Icon name="refresh" size={18} color="#93b0c4" />
              </Pressable>
            </View>
          ) : null}
          <View style={s.controls}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Auto camera"
                onPress={() => {
                  tap("select");
                  if (autoCamera.enabled && !autoCamera.userTookOver) setAutoCameraEnabled(false);
                  else resumeAutoCamera();
                  setCamTick((n) => n + 1);
                }}
                style={[s.speed, autoCamera.enabled && !autoCamera.userTookOver && { backgroundColor: "rgba(126,240,255,0.28)" }]}
              >
                <Text style={s.speedText}>Auto camera</Text>
              </Pressable>
          </View>
          <ShotLabel launch={launch} />
          <TimelineSlider launch={launch} live />
          <Text style={s.fine}>
            {sim ? tx("Demo flight · illustrative timeline") : tx("Synced to the scheduled T-0 · illustrative trajectory")} · {tx("swipe down or tap the globe to exit")}
          </Text>
        </Glass>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  tickerWrap: { position: "absolute", left: 60, right: 60, alignItems: "center", zIndex: 60 },
  liveRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  liveTag: { fontSize: 11, fontWeight: "800", letterSpacing: 2.4 },
  phase: { color: "#e9f3fa", fontSize: 15, fontWeight: "800", letterSpacing: 2.6, marginTop: 2, textShadowColor: "rgba(126,240,255,0.6)", textShadowRadius: 8 },
  clock: { fontSize: 30, fontFamily: MONO, fontWeight: "700", letterSpacing: 1, fontVariant: ["tabular-nums"], marginTop: 1 },
  clockCount: { color: "#ff4457", textShadowColor: "rgba(255,40,70,0.95)", textShadowRadius: 12, textShadowOffset: { width: 0, height: 0 } },
  clockAscent: { color: "#ffffff", textShadowColor: "rgba(126,240,255,0.85)", textShadowRadius: 12, textShadowOffset: { width: 0, height: 0 } },
  mission: { color: "#93b0c4", fontSize: 12, marginTop: 1 },
  bannerWrap: { position: "absolute", top: "38%", left: 24, right: 24, alignItems: "center", zIndex: 65 },
  banner: { borderRadius: 22, paddingHorizontal: 22, paddingVertical: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(255,214,120,0.6)" },
  bannerText: { color: "#ffe3a3", fontSize: 20, fontWeight: "800", letterSpacing: 2.2, textShadowColor: "rgba(255,190,80,0.9)", textShadowRadius: 12 },
  wrap: { position: "absolute", left: 10, right: 10, zIndex: 70 },
  card: { borderRadius: 26, padding: 14, paddingTop: 8, borderWidth: StyleSheet.hairlineWidth },
  grabber: { alignSelf: "center", width: 38, height: 5, borderRadius: 3, backgroundColor: "rgba(185,211,226,0.4)", marginBottom: 8 },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  kicker: { fontSize: 11, letterSpacing: 1.6, fontWeight: "700" },
  meta: { color: "#dbeaf3", fontSize: 15, marginTop: 3, fontVariant: ["tabular-nums"] },
  watch: { flexDirection: "row", alignItems: "center", gap: 6, height: 40, paddingHorizontal: 12, borderRadius: 20, backgroundColor: "rgba(255,68,87,0.85)" },
  watchText: { color: "#fff", fontSize: 13, fontWeight: "700" },
  close: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.16)" },
  bar: { height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.12)", marginTop: 10, overflow: "hidden" },
  barFill: { height: 4, borderRadius: 2 },
  controls: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10 },
  speed: { borderRadius: 16, paddingHorizontal: 12, height: 36, minWidth: 44, alignItems: "center", justifyContent: "center" },
  speedText: { color: "#93b0c4", fontSize: 14 },
  fine: { color: "#6e8796", fontSize: 11, marginTop: 10 },
});
