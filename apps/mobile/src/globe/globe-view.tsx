import { Canvas } from "@react-three/fiber";
import { type LaunchSummary } from "@starglobe/data";
import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, PanResponder, Platform, StyleSheet, View, type GestureResponderEvent } from "react-native";
import { RoundButton } from "../hud";
import { FallbackGlobe } from "./fallback-globe";
import { BASE_PITCH, GlobeScene, cloudLayerOn, setCloudLayer, type Spin } from "./scene";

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
  onTap,
  zoomTop,
  sites,
  onSimulate,
}: {
  launches: LaunchSummary[];
  selectedId: string | null;
  focusId: string | null;
  width: number;
  height: number;
  topInset: number;
  bottomInset: number;
  watching: boolean;
  /** A short tap on the globe (not a drag). */
  onTap?: () => void;
  zoomTop: number;
  sites?: LaunchSummary[];
  /** Start a simulated live launch (demo). */
  onSimulate?: () => void;
}) {
  const [clouds, setClouds] = useState(cloudLayerOn);
  const tapRef = useRef(onTap);
  tapRef.current = onTap;
  const touchStart = useRef(0);
  const spin = useRef<Spin>({ yaw: 0.4, pitch: BASE_PITCH, dist: 7, dragging: false, hold: false, holdUntil: 0, lastTouch: 0, baseDist: 7, ready: false });
  const [failed, setFailed] = useState(false);
  const [reduce, setReduce] = useState(false);
  const tracked = useMemo(() => launches.slice(0, 4), [launches]);
  const selected = launches.find((launch) => launch.id === selectedId) ?? null;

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

  const zoomBy = (factor: number) => {
    const state = spin.current;
    state.dist = Math.max(1.9, Math.min(state.baseDist * 1.12, state.dist * factor));
    state.lastTouch = Date.now();
  };

  // One finger rotates, two fingers pinch-zoom (and rotate with the midpoint) at the same time.
  const gesture = useRef({ n: 0, x: 0, y: 0, d: 0 });
  const responder = useMemo(() => {
    type T = { pageX: number; pageY: number };
    const read = (event: GestureResponderEvent) => {
      const touches = event.nativeEvent.touches as unknown as T[];
      const n = touches.length;
      let x = 0;
      let y = 0;
      for (const t of touches) {
        x += t.pageX;
        y += t.pageY;
      }
      x /= Math.max(1, n);
      y /= Math.max(1, n);
      let d = 0;
      if (n >= 2) d = Math.hypot(touches[0]!.pageX - touches[1]!.pageX, touches[0]!.pageY - touches[1]!.pageY);
      return { n, x, y, d };
    };
    const anchor = (event: GestureResponderEvent) => {
      if (!touchStart.current) touchStart.current = Date.now();
      const g = read(event);
      gesture.current = g;
      spin.current.dragging = g.n > 0;
      spin.current.lastTouch = Date.now();
    };
    const move = (event: GestureResponderEvent) => {
      const g = read(event);
      const prev = gesture.current;
      const state = spin.current;
      if (g.n === 0) return;
      if (g.n !== prev.n || (g.n >= 2 && prev.d < 1)) {
        gesture.current = g;
        return;
      }
      state.dragging = true;
      state.lastTouch = Date.now();
      // Radians of globe rotation per screen pixel at the front surface; the globe follows the fingers.
      const perPx = (2 * Math.max(0.2, state.dist - 1) * Math.tan((38 / 2) * (Math.PI / 180))) / Math.max(1, height);
      state.yaw -= (g.x - prev.x) * perPx;
      state.pitch -= (g.y - prev.y) * perPx;
      if (g.n >= 2 && g.d > 1 && prev.d > 1) {
        state.dist = Math.max(1.9, Math.min(state.baseDist * 1.12, state.dist * (prev.d / g.d)));
      }
      gesture.current = g;
    };
    const end = (event: GestureResponderEvent) => {
      const g = read(event);
      gesture.current = g;
      spin.current.dragging = g.n > 0;
      spin.current.lastTouch = Date.now();
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: anchor,
      onPanResponderStart: anchor,
      onPanResponderMove: move,
      onPanResponderEnd: end,
      onPanResponderRelease: (event, gesture) => {
        end(event);
        const quick = Date.now() - touchStart.current < 450 && Math.hypot(gesture.dx, gesture.dy) < 10;
        touchStart.current = 0;
        if (quick) tapRef.current?.();
      },
      onPanResponderTerminate: (event) => {
        touchStart.current = 0;
        end(event);
      },
    });
  }, [height]);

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
          <GlobeScene launches={tracked} selectedId={selectedId} focusId={focusId} spin={spin} reduce={reduce} replayLaunch={watching && !reduce ? selected : null} sites={sites} />
        </Canvas>
        <View style={StyleSheet.absoluteFill} {...responder.panHandlers} />
        <View style={[styles.zoom, { top: zoomTop }]} pointerEvents="box-none">
          <RoundButton icon="add" label="Zoom in" onPress={() => zoomBy(0.72)} />
          <RoundButton icon="remove" label="Zoom out" onPress={() => zoomBy(1.4)} />
          <RoundButton
            icon={clouds ? "cloud" : "cloud-outline"}
            label={clouds ? "Hide clouds" : "Show clouds"}
            color={clouds ? undefined : "rgba(143,227,255,0.55)"}
            onPress={() => {
              setCloudLayer(!clouds);
              setClouds(!clouds);
            }}
          />
          {onSimulate ? <RoundButton icon="rocket-outline" label="Simulate live launch" color="#ffc78a" onPress={onSimulate} /> : null}
        </View>
      </View>
    </GlobeBoundary>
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
  siteDotHot: { backgroundColor: "#ffb35c" },
  siteText: {
    color: "#bff6ff",
    letterSpacing: 0.8,
    textShadowColor: "rgba(0,6,14,0.95)",
    textShadowRadius: 3,
    textShadowOffset: { width: 0, height: 0 },
  },
  siteTextHot: { color: "#ffd29b" },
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
