import { Canvas } from "@react-three/fiber";
import { formatReplayClock, replayCaption, replayProfileFor, type LaunchSummary } from "@starglobe/data";
import { Component, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { FallbackGlobe } from "./fallback-globe";
import { useMobileLabels } from "./labels";
import { armReplay, getReplaySnapshot, replayClock, seekReplay, stopReplay, subscribeReplay, type ReplaySpeed } from "./replay-clock";
import { GlobeScene, type Spin } from "./scene";

class GlobeBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function GlobeView({
  launches,
  selectedId,
  height,
}: {
  launches: LaunchSummary[];
  selectedId: string | null;
  height: number;
}) {
  const spin = useRef<Spin>({ yaw: 0.4, pitch: 1.15, dist: 3.55, dragging: false, hold: false });
  const [failed, setFailed] = useState(false);
  const [reduce, setReduce] = useState(false);
  const tracked = useMemo(() => launches.slice(0, 4), [launches]);
  const labels = useMobileLabels();
  const selected = launches.find((launch) => launch.id === selectedId) ?? null;
  const [watching, setWatching] = useState(false);
  const profile = selected ? replayProfileFor(selected) : null;

  useEffect(() => {
    if (Platform.OS === "web" && typeof window !== "undefined" && window.matchMedia) {
      setReduce(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    }
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (alive && value) setReduce(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (Platform.OS === "web" && typeof document !== "undefined" && !document.querySelector("canvas")) setFailed(true);
    }, 4000);
    return () => clearTimeout(timer);
  }, []);

  if (failed) return <FallbackGlobe launches={tracked} height={height} />;

  return (
    <GlobeBoundary fallback={<FallbackGlobe launches={tracked} height={height} />}>
      <View style={[styles.stage, { height }]}>
        <Canvas
          style={{ flex: 1 }}
          camera={{ position: [0.2, 0.42, 3.9], fov: 38, near: 0.01, far: 60 }}
          gl={{ antialias: Platform.OS === "web", alpha: false, powerPreference: "high-performance" }}
          onCreated={({ gl }) => {
            gl.setClearColor("#03060c");
          }}
        >
          <GlobeScene launches={tracked} selectedId={selectedId} spin={spin} reduce={reduce} replayLaunch={watching && !reduce ? selected : null} />
        </Canvas>
        <View style={styles.zoom} pointerEvents="box-none">
          <Pressable
            accessibilityLabel="Zoom in"
            onPress={() => {
              spin.current.dist = Math.max(1.5, spin.current.dist - 0.28);
            }}
            style={styles.zoomButton}
          >
            <Text style={styles.zoomText}>+</Text>
          </Pressable>
          <Pressable
            accessibilityLabel="Zoom out"
            onPress={() => {
              spin.current.dist = Math.min(4.6, spin.current.dist + 0.28);
            }}
            style={styles.zoomButton}
          >
            <Text style={styles.zoomText}>−</Text>
          </Pressable>
        </View>
        {labels.map((label) => (
          <Pressable
            key={label.id}
            style={[
              styles.pill,
              {
                left: Math.max(8, Math.min(label.x, 280)),
                top: Math.max(8, Math.min(label.y, height - 36)),
                opacity: label.opacity,
              },
            ]}
            pointerEvents={label.opacity < 0.35 ? "none" : "auto"}
          >
            <Text style={[styles.pillText, label.hot && styles.pillHot]}>{label.name}</Text>
          </Pressable>
        ))}
        {selected && !watching ? (
          <Pressable
            style={styles.watch}
            onPress={() => {
              if (!profile) return;
              setWatching(true);
              if (!reduce) armReplay(profile, true);
            }}
          >
            <Text style={styles.watchText}>Watch replay</Text>
          </Pressable>
        ) : null}
        {watching && selected && profile ? <MobileReplayHud launch={selected} reduce={reduce} onClose={() => { stopReplay(); setWatching(false); }} /> : null}
        <Text style={styles.caption}>Starship red · Falcon cyan · approximate tracks</Text>
      </View>
    </GlobeBoundary>
  );
}

function MobileReplayHud({
  launch,
  reduce,
  onClose,
}: {
  launch: LaunchSummary;
  reduce: boolean;
  onClose: () => void;
}) {
  const profile = replayProfileFor(launch);
  const snap = useSyncExternalStore(subscribeReplay, getReplaySnapshot, getReplaySnapshot);
  const accent = profile.accent === "red" ? "#ff3348" : "#7ef0ff";
  const speeds: ReplaySpeed[] = [1, 5, 20];
  return (
    <View style={styles.hud}>
      <Text style={styles.hudKicker}>{replayCaption(launch).toUpperCase()}</Text>
      {reduce ? (
        profile.events.map((event) => (
          <Text key={event.id} style={styles.hudMeta}>
            {formatReplayClock(event.tSec)} {event.callout}
          </Text>
        ))
      ) : (
        <>
          <View style={styles.hudSplit}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.hudClock, { color: accent }]}>{formatReplayClock(snap.tSec)}</Text>
              <Text style={styles.hudMeta}>
                {snap.altKm.toFixed(0)} km · {Math.round(snap.speedKmh)} km/h
              </Text>
            </View>
            <View style={styles.arc}>
              <View
                style={[
                  styles.rocket,
                  {
                    bottom: 8 + Math.min(36, snap.altKm / 6),
                    left: 8 + Math.min(36, snap.tSec / 20),
                    backgroundColor: accent,
                  },
                ]}
              />
            </View>
          </View>
          <Text style={[styles.hudMeta, { color: accent }]}>{snap.callout}</Text>
          <View style={styles.hudRow}>
            <Pressable
              onPress={() => {
                if (replayClock.tSec >= profile.durationSec) replayClock.tSec = 0;
                replayClock.playing = !replayClock.playing;
                seekReplay(profile, replayClock.tSec);
              }}
            >
              <Text style={styles.watchText}>{snap.playing ? "Pause" : "Play"}</Text>
            </Pressable>
            {speeds.map((speed) => (
              <Pressable
                key={speed}
                onPress={() => {
                  replayClock.speed = speed;
                  seekReplay(profile, replayClock.tSec);
                }}
              >
                <Text style={[styles.watchText, snap.speed === speed && { color: "#03060c", backgroundColor: accent }]}>{speed}x</Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
      <Text style={styles.hudMeta}>Illustrative replay, approximate data</Text>
      <Pressable onPress={onClose}>
        <Text style={styles.hudMeta}>Close</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { borderRadius: 18, overflow: "hidden", borderWidth: 1, borderColor: "#16485a", backgroundColor: "#03060c" },
  zoom: { position: "absolute", right: 10, top: 10, gap: 8 },
  zoomButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#7ef0ff",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(3,6,12,0.72)",
  },
  zoomText: { color: "#7ef0ff", fontSize: 20, lineHeight: 22 },
  caption: {
    position: "absolute",
    left: 12,
    bottom: 10,
    color: "#93b0c4",
    fontSize: 11,
    letterSpacing: 0.3,
  },
  pill: {
    position: "absolute",
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "rgba(7,17,29,0.72)",
    borderWidth: 1,
    borderColor: "rgba(126,240,255,0.45)",
  },
  pillText: { color: "#7ef0ff", fontSize: 12, letterSpacing: 0.6 },
  pillHot: { color: "#ff3348" },
  watch: {
    position: "absolute",
    left: 12,
    top: 12,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "rgba(7,17,29,0.72)",
    borderWidth: 1,
    borderColor: "rgba(126,240,255,0.45)",
  },
  watchText: { color: "#7ef0ff", fontSize: 13, paddingHorizontal: 8, paddingVertical: 6 },
  hud: {
    position: "absolute",
    left: 8,
    right: 8,
    bottom: 28,
    padding: 10,
    borderRadius: 16,
    backgroundColor: "rgba(7,17,29,0.82)",
    borderWidth: 1,
    borderColor: "rgba(126,240,255,0.35)",
  },
  hudKicker: { color: "#7ef0ff", fontSize: 10, letterSpacing: 1.5 },
  hudClock: { fontSize: 22, marginTop: 2 },
  hudMeta: { color: "#93b0c4", fontSize: 12, marginTop: 2 },
  hudRow: { flexDirection: "row", gap: 8, marginTop: 6 },
  hudSplit: { flexDirection: "row", alignItems: "center", gap: 8 },
  arc: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: "rgba(126,240,255,0.7)",
    backgroundColor: "#07131c",
    overflow: "hidden",
  },
  rocket: { position: "absolute", width: 6, height: 6, borderRadius: 3 },
});
