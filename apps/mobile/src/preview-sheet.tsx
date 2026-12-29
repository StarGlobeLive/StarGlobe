import { ShotLabel, TimelineSlider } from "./timeline-slider";
import { formatReplayClock, replayCaption, replayProfileFor, missionShortName, type LaunchSummary, t, uiLocale } from "@starglobe/data";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Animated, Easing, PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import { armReplay, autoCamera, getReplaySnapshot, replayClock, resumeAutoCamera, seekReplay, setAutoCameraEnabled, stopReplay, subscribeReplay, type ReplaySpeed } from "./globe/replay-clock";
import { C, Glass, Icon, tap } from "./ui";

/**
 * Flight-path preview sheet. It lives at the app root (outside the GL stage) so nothing can sit on top of it.
 * Close: the 44 pt X button, swipe down, or tap the globe (handled by the parent).
 */
export function PreviewSheet({ launch, bottom, reduce, onClose }: { launch: LaunchSummary; bottom: number; reduce: boolean; onClose: () => void }) {
  const profile = replayProfileFor(launch);
  const snap = useSyncExternalStore(subscribeReplay, getReplaySnapshot, getReplaySnapshot);
  const [, setCamTick] = useState(0);
  const red = profile.accent === "red";
  const accent = red ? C.warm : C.cyan;
  const caption = replayCaption(launch);
  const enter = useRef(new Animated.Value(0)).current;
  const drag = useRef(new Animated.Value(0)).current;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [enter]);
  useEffect(() => {
    if (!reduce) armReplay(profile, true);
    return () => stopReplay();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launch.id]);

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

  const speeds: ReplaySpeed[] = [1, 5, 20];
  const translateY = Animated.add(enter.interpolate({ inputRange: [0, 1], outputRange: [220, 0] }), drag);
  const pct = Math.min(100, (snap.tSec / Math.max(1, profile.durationSec)) * 100);
  return (
    <Animated.View style={[s.wrap, { bottom, opacity: enter, transform: [{ translateY }] }]}>
      <Glass style={s.card} intensity={70}>
        <View {...pan.panHandlers}>
          <View style={s.grabber} />
          <View style={s.head}>
            <View style={{ flex: 1 }}>
              <Text style={[s.kicker, { color: accent }]}>{caption.toUpperCase()}</Text>
              <Text numberOfLines={1} style={s.name}>
                {missionShortName(launch.name)}
              </Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={t("Close flight path")} onPress={() => { tap("medium"); onClose(); }} style={s.close} hitSlop={10}>
              <Icon name="close" size={24} color="#ffffff" />
            </Pressable>
          </View>
        </View>
        {reduce ? (
          profile.events.map((event) => (
            <Text key={event.id} style={s.meta}>
              {formatReplayClock(event.tSec)} {event.callout}
            </Text>
          ))
        ) : (
          <>
            <View style={s.clockRow}>
              <Text style={[s.clock, { color: accent }]}>{formatReplayClock(snap.tSec)}</Text>
              <Text style={s.meta}>
                {snap.altKm.toFixed(0)} km · {Math.round(snap.speedKmh).toLocaleString(uiLocale())} km/h
              </Text>
            </View>
            <View style={s.bar}>
              <View style={[s.barFill, { width: `${pct}%`, backgroundColor: accent }]} />
            </View>
            <Text style={[s.callout, { color: accent }]}>{snap.callout || " "}</Text>
            <ShotLabel launch={launch} />
            <TimelineSlider launch={launch} />
            <View style={s.controls}>
              <Pressable
                onPress={() => {
                  tap("light");
                  if (replayClock.tSec >= profile.durationSec) replayClock.tSec = 0;
                  replayClock.playing = !replayClock.playing;
                  seekReplay(profile, replayClock.tSec);
                }}
                style={[s.pill, { backgroundColor: accent }]}
              >
                <Icon name={snap.playing ? "pause" : "play"} size={16} color="#03060c" />
                <Text style={s.pillText}>{snap.playing ? "Pause" : "Play"}</Text>
              </Pressable>
              {speeds.map((speed) => (
                <Pressable
                  key={speed}
                  onPress={() => {
                    tap("select");
                    replayClock.speed = speed;
                    seekReplay(profile, replayClock.tSec);
                  }}
                  style={[s.speed, snap.speed === speed && { backgroundColor: "rgba(255,255,255,0.18)" }]}
                >
                  <Text style={[s.speedText, snap.speed === speed && { color: "#fff", fontWeight: "700" }]}>{speed}x</Text>
                </Pressable>
              ))}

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
          </>
        )}
        <Text style={s.fine}>{caption === "Replay" ? "Illustrative replay, approximate data" : "Planned path, approximate · swipe down or tap the globe to close"}</Text>
      </Glass>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  wrap: { position: "absolute", left: 10, right: 10, zIndex: 70 },
  card: { borderRadius: 26, padding: 14, paddingTop: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(126,240,255,0.35)" },
  grabber: { alignSelf: "center", width: 38, height: 5, borderRadius: 3, backgroundColor: "rgba(185,211,226,0.4)", marginBottom: 8 },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  kicker: { fontSize: 11, letterSpacing: 1.6, fontWeight: "700" },
  name: { color: "#fff", fontSize: 20, fontWeight: "700", marginTop: 2 },
  close: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.16)" },
  clockRow: { flexDirection: "row", alignItems: "baseline", gap: 12, marginTop: 8 },
  clock: { fontSize: 30, fontWeight: "700", fontVariant: ["tabular-nums"] },
  meta: { color: "#93b0c4", fontSize: 13, marginTop: 2 },
  bar: { height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.12)", marginTop: 8, overflow: "hidden" },
  barFill: { height: 4, borderRadius: 2 },
  callout: { fontSize: 14, marginTop: 8, minHeight: 20, fontWeight: "600" },
  controls: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 18, paddingHorizontal: 16, height: 38 },
  pillText: { color: "#03060c", fontSize: 14, fontWeight: "700" },
  speed: { borderRadius: 16, paddingHorizontal: 12, height: 34, alignItems: "center", justifyContent: "center" },
  speedText: { color: "#93b0c4", fontSize: 14 },
  fine: { color: "#6e8796", fontSize: 11, marginTop: 10 },
});
