import { Canvas } from "@react-three/fiber";
import { formatReplayClock, replayCaption, replayProfileFor, type LaunchSummary } from "@starglobe/data";
import { Component, memo, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { FallbackGlobe } from "./fallback-globe";
import { useMobileLabels } from "./labels";
import { armReplay, getReplaySnapshot, replayClock, seekReplay, stopReplay, subscribeReplay, type ReplaySpeed } from "./replay-clock";
import { BASE_PITCH, GlobeScene, type Spin } from "./scene";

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
  focusId,
  width,
  height,
  topInset,
  bottomInset,
  watching,
  onWatchingChange,
}: {
  launches: LaunchSummary[];
  selectedId: string | null;
  focusId: string | null;
  width: number;
  height: number;
  topInset: number;
  bottomInset: number;
  watching: boolean;
  onWatchingChange: (value: boolean) => void;
}) {
  const spin = useRef<Spin>({ yaw: 0.4, pitch: BASE_PITCH, dist: 7, dragging: false, hold: false, holdUntil: 0, lastTouch: 0, baseDist: 7, ready: false });
  const [failed, setFailed] = useState(false);
  const [reduce, setReduce] = useState(false);
  const tracked = useMemo(() => launches.slice(0, 4), [launches]);
  const selected = launches.find((launch) => launch.id === selectedId) ?? null;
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
    if (watching && profile && !reduce) armReplay(profile, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watching]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (Platform.OS === "web" && typeof document !== "undefined" && !document.querySelector("canvas")) setFailed(true);
    }, 4000);
    return () => clearTimeout(timer);
  }, []);

  const zoomBy = (factor: number) => {
    const state = spin.current;
    state.dist = Math.max(1.9, Math.min(state.baseDist * 1.12, state.dist * factor));
    state.lastTouch = Date.now();
  };

  if (failed) return <FallbackGlobe launches={tracked} height={height} />;

  return (
    <GlobeBoundary fallback={<FallbackGlobe launches={tracked} height={height} />}>
      <View style={[styles.stage, { width, height }]}>
        <Canvas
          style={{ flex: 1 }}
          camera={{ position: [0.2, 3, 6.5], fov: 38, near: 0.05, far: 60 }}
          gl={{ antialias: Platform.OS === "web", alpha: false, powerPreference: "high-performance" }}
          onCreated={({ gl }) => {
            gl.setClearColor("#03060c");
          }}
        >
          <GlobeScene launches={tracked} selectedId={selectedId} focusId={focusId} spin={spin} reduce={reduce} replayLaunch={watching && !reduce ? selected : null} />
        </Canvas>
        <View style={[styles.zoom, { top: topInset + 52 }]} pointerEvents="box-none">
          <Pressable accessibilityLabel="Zoom in" onPress={() => zoomBy(0.72)} style={styles.zoomButton}>
            <Text style={styles.zoomText}>+</Text>
          </Pressable>
          <Pressable accessibilityLabel="Zoom out" onPress={() => zoomBy(1.4)} style={styles.zoomButton}>
            <Text style={styles.zoomText}>−</Text>
          </Pressable>
        </View>
        <LabelLayer />
        {watching && selected && profile ? <MobileReplayHud launch={selected} reduce={reduce} bottom={bottomInset} onClose={() => { stopReplay(); onWatchingChange(false); }} /> : null}
      </View>
    </GlobeBoundary>
  );
}

const LabelLayer = memo(function LabelLayer() {
  const labels = useMobileLabels();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {labels.map((label) => {
        if (label.kind === "site") {
          return (
            <View key={label.id} style={[styles.site, { left: label.x - 8, top: label.y - label.size, opacity: label.opacity }]}>
              <View style={[styles.siteDot, label.hot && styles.siteDotHot]} />
              <Text style={[styles.siteText, label.hot && styles.siteTextHot, { fontSize: label.size }]}>{label.text.toUpperCase()}</Text>
            </View>
          );
        }
        const style = label.kind === "country" ? styles.country : label.kind === "sea" ? styles.sea : styles.river;
        return (
          <View key={label.id} style={[styles.floating, { left: label.x - 90, top: label.y - label.size, opacity: label.opacity * (label.kind === "country" ? 0.82 : 0.9) }]}>
            <Text numberOfLines={1} style={[style, { fontSize: label.size }]}>
              {label.kind === "country" ? label.text.toUpperCase() : label.text}
            </Text>
          </View>
        );
      })}
    </View>
  );
});

function MobileReplayHud({
  launch,
  reduce,
  bottom,
  onClose,
}: {
  launch: LaunchSummary;
  reduce: boolean;
  bottom: number;
  onClose: () => void;
}) {
  const profile = replayProfileFor(launch);
  const snap = useSyncExternalStore(subscribeReplay, getReplaySnapshot, getReplaySnapshot);
  const accent = profile.accent === "red" ? "#ff3348" : "#7ef0ff";
  const speeds: ReplaySpeed[] = [1, 5, 20];
  return (
    <View style={[styles.hud, { bottom }]}>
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
  stage: { overflow: "hidden", backgroundColor: "#03060c" },
  zoom: { position: "absolute", left: 14, gap: 8 },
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
  floating: { position: "absolute", width: 180, alignItems: "center" },
  country: {
    color: "rgba(226,243,252,0.86)",
    letterSpacing: 1.3,
    fontWeight: "500",
    textShadowColor: "rgba(0,6,14,0.9)",
    textShadowRadius: 3,
    textShadowOffset: { width: 0, height: 0 },
  },
  sea: {
    color: "#8fd6ff",
    fontStyle: "italic",
    letterSpacing: 0.6,
    textShadowColor: "rgba(0,6,14,0.9)",
    textShadowRadius: 3,
    textShadowOffset: { width: 0, height: 0 },
  },
  river: {
    color: "#9be4ff",
    fontStyle: "italic",
    letterSpacing: 0.3,
    textShadowColor: "rgba(0,6,14,0.9)",
    textShadowRadius: 3,
    textShadowOffset: { width: 0, height: 0 },
  },
  site: { position: "absolute", flexDirection: "row", alignItems: "center", gap: 4 },
  siteDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: "#7ef0ff" },
  siteDotHot: { backgroundColor: "#ff3355" },
  siteText: {
    color: "#bff6ff",
    letterSpacing: 0.8,
    textShadowColor: "rgba(0,6,14,0.95)",
    textShadowRadius: 3,
    textShadowOffset: { width: 0, height: 0 },
  },
  siteTextHot: { color: "#ff8a9c" },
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
