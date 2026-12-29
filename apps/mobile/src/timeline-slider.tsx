import { autoCameraShot, formatReplayClock, replayProfileFor, replayTimelineChips, shotLabel, t as tx, type LaunchSummary } from "@starglobe/data";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { autoCamera, getReplaySnapshot, replayClock, seekReplay, subscribeReplay } from "./globe/replay-clock";

/** Replay timeline: drag to scrub, tap a chip to jump. Live mode is progress only and cannot scrub into the future. */
export function TimelineSlider({ launch, live = false }: { launch: LaunchSummary; live?: boolean }) {
  const profile = useMemo(() => replayProfileFor(launch), [launch]);
  const chips = useMemo(() => replayTimelineChips(profile, launch), [profile, launch]);
  const snap = useSyncExternalStore(subscribeReplay, getReplaySnapshot, getReplaySnapshot);
  const width = useRef(1);
  const lastSeek = useRef(0);
  const readOnly = live;
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;
  const start = live ? -60 : 0;
  const span = Math.max(1, profile.durationSec - start);
  const frac = Math.min(1, Math.max(0, (snap.tSec - start) / span));

  const seekAt = (x: number, force: boolean) => {
    if (readOnlyRef.current) return;
    const now = Date.now();
    if (!force && now - lastSeek.current < 40) return;
    lastSeek.current = now;
    const k = Math.min(1, Math.max(0, x / Math.max(1, width.current)));
    seekReplay(profile, start + k * span);
  };
  const seekRef = useRef(seekAt);
  seekRef.current = seekAt;

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !readOnlyRef.current,
      onMoveShouldSetPanResponder: () => !readOnlyRef.current,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event) => seekRef.current(event.nativeEvent.locationX, true),
      onPanResponderMove: (event) => seekRef.current(event.nativeEvent.locationX, false),
      onPanResponderRelease: (event) => seekRef.current(event.nativeEvent.locationX, true),
    }),
  ).current;

  return (
    <View style={s.wrap}>
      <View
        style={s.track}
        onLayout={(event) => {
          width.current = event.nativeEvent.layout.width;
        }}
        {...(readOnly ? {} : pan.panHandlers)}
        accessibilityRole="adjustable"
        accessibilityLabel="Replay timeline"
      >
        <View style={s.rail} />
        <View style={[s.fill, { width: `${frac * 100}%` }]} />
        {chips.map((chip) => (
          <View key={chip.id} style={[s.tick, { left: `${((chip.tSec - start) / span) * 100}%` }]} />
        ))}
        <View style={[s.knob, { left: `${frac * 100}%` }]} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
        {chips.map((chip) => (
          <Pressable
            key={chip.id}
            disabled={readOnly}
            onPress={() => {
              if (!readOnlyRef.current) seekReplay(profile, chip.tSec);
            }}
            style={[s.chip, readOnly && { opacity: 0.6 }]}
          >
            <Text style={s.chipText}>
              {tx(chip.label)}{" "}
              <Text style={s.chipTime}>{chip.met ? chip.met : `${formatReplayClock(chip.tSec)} ${tx("est.")}`}</Text>
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

/** Current auto-camera shot, hidden while the user controls the camera. */
export function ShotLabel({ launch }: { launch: LaunchSummary }) {
  const profile = useMemo(() => replayProfileFor(launch), [launch]);
  const snap = useSyncExternalStore(subscribeReplay, getReplaySnapshot, getReplaySnapshot);
  const [, setTick] = useState(0);
  const [shown, setShown] = useState("");
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, []);
  const manual = !autoCamera.enabled || autoCamera.userTookOver;
  const confirmed = replayClock.sim || !replayClock.live || replayClock.liftoffConfirmed;
  const label = shotLabel(profile, autoCameraShot(profile, snap.tSec, confirmed));
  useEffect(() => {
    if (manual) {
      setVisible(false);
      return;
    }
    if (label !== shown) {
      setShown(label);
      setVisible(false);
      const id = setTimeout(() => setVisible(true), 40);
      return () => clearTimeout(id);
    }
    setVisible(true);
  }, [label, manual, shown]);
  if (manual || !profile.id.startsWith("starship")) return null;
  return (
    <View pointerEvents="none" style={[s.label, { opacity: visible ? 1 : 0 }]}>
      <Text style={s.labelText}>{tx(shown || label)}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { marginTop: 8 },
  track: { height: 28, justifyContent: "center" },
  rail: { position: "absolute", left: 0, right: 0, height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.15)" },
  fill: { position: "absolute", left: 0, height: 4, borderRadius: 2, backgroundColor: "#7ef0ff" },
  tick: { position: "absolute", width: 1, height: 12, backgroundColor: "rgba(255,255,255,0.5)" },
  knob: { position: "absolute", width: 16, height: 16, marginLeft: -8, borderRadius: 8, backgroundColor: "#7ef0ff", borderWidth: 1, borderColor: "rgba(255,255,255,0.8)" },
  chips: { gap: 6, paddingVertical: 2 },
  chip: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(255,255,255,0.18)", paddingHorizontal: 8, paddingVertical: 4 },
  chipText: { color: "#dbeaf3", fontSize: 11 },
  chipTime: { color: "rgba(255,255,255,0.6)", fontSize: 10 },
  label: { alignSelf: "center", marginTop: 4, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(126,240,255,0.35)", backgroundColor: "rgba(5,12,22,0.72)", paddingHorizontal: 10, paddingVertical: 3 },
  labelText: { color: "#7ef0ff", fontSize: 10, letterSpacing: 1.6, fontWeight: "700" },
});
