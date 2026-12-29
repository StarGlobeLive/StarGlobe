import { noteUserGesture } from "./replay-clock";
import { Canvas } from "@react-three/fiber";
import { type LaunchSummary, t as tx } from "@starglobe/data";
import { Component, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { AccessibilityInfo, Animated, AppState, PanResponder, Platform, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { RoundButton } from "../hud";
import { Glass, Icon, tap } from "../ui";
import { getGlobePrefs, hitBase, hitOrbit, hitSolar, setGlobeMode, setOrbitPick, setSolarPick, setGridLayer, subscribeGlobePrefs, type GlobeMode, type OrbitPick } from "./globe-prefs";
import { FallbackGlobe } from "./fallback-globe";
import { BASE_PITCH, GlobeScene, MIN_DIST, camFov, cloudLayerOn, setCloudLayer, type Spin } from "./scene";
import { getTileCredit, subscribeTileCredit } from "./tiles";
import { getSolarFar, solarView, subscribeSolar } from "./solar";
import { useLang } from "../i18n";

// Device RAM for the texture tier (expo-device ships in Expo Go); ignored if the module is unavailable.
try {
  const Device = require("expo-device") as { totalMemory: number | null };
  if (Device.totalMemory) (globalThis as { __starglobeMemGB?: number }).__starglobeMemGB = Device.totalMemory / 1073741824;
} catch {
  // keep defaults
}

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
  onBaseTap,
  onOrbitTap,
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
  /** A tap on a launch-base marker in Launch Bases mode. */
  onBaseTap?: (id: string) => void;
  /** A tap on the Starlink train or the ISS dot. */
  onOrbitTap?: (id: OrbitPick) => void;
}) {
  useLang();
  const prefs = useSyncExternalStore(subscribeGlobePrefs, getGlobePrefs, getGlobePrefs);
  const baseTapRef = useRef(onBaseTap);
  baseTapRef.current = onBaseTap;
  const orbitTapRef = useRef(onOrbitTap);
  orbitTapRef.current = onOrbitTap;
  // Tiny label that names the globe mode for a moment after it changes.
  const modeLabel = useRef(new Animated.Value(0)).current;
  const firstMode = useRef(true);
  useEffect(() => {
    if (firstMode.current) {
      firstMode.current = false;
      return;
    }
    modeLabel.setValue(1);
    Animated.sequence([Animated.delay(1300), Animated.timing(modeLabel, { toValue: 0, duration: 400, useNativeDriver: true })]).start();
  }, [prefs.mode, modeLabel]);
  const [clouds, setClouds] = useState(cloudLayerOn);
  const tapRef = useRef(onTap);
  tapRef.current = onTap;
  const touchStart = useRef(0);
  const spin = useRef<Spin>({ yaw: 0.4, pitch: BASE_PITCH, dist: 7, dragging: false, hold: false, holdUntil: 0, lastTouch: 0, baseDist: 7, ready: false, vYaw: 0, vPitch: 0 });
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

  // Zoom scales the altitude (not the distance to the Earth's centre), so it stays controllable down to the pads.
  const zoomBy = (factor: number) => {
    const state = spin.current;
    // Bigger button steps out in the solar-system range, where the distances span three orders of magnitude.
    const step = state.dist > state.baseDist * 1.12 ? Math.pow(factor, 2.2) : factor;
    state.dist = Math.max(MIN_DIST, Math.min(state.maxDist ?? state.baseDist * 1.12, 1 + (state.dist - 1) * step));
    state.lastTouch = Date.now();
    noteUserGesture();
  };
  const tileCredit = useSyncExternalStore(subscribeTileCredit, getTileCredit, getTileCredit);
  const solarFar = useSyncExternalStore(subscribeSolar, getSolarFar, getSolarFar);
  // Battery: stop rendering while the app is in the background.
  const [awake, setAwake] = useState(AppState.currentState !== "background");
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => setAwake(next === "active"));
    return () => sub.remove();
  }, []);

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
    // Fling tracking: smoothed angular velocity of the last moves; zeroed if the finger rests before lifting.
    let lastMoveAt = 0;
    const anchor = (event: GestureResponderEvent) => {
      if (!touchStart.current) touchStart.current = Date.now();
      spin.current.vYaw = 0;
      spin.current.vPitch = 0;
      const g = read(event);
      gesture.current = g;
      spin.current.dragging = g.n > 0;
      spin.current.lastTouch = Date.now();
    noteUserGesture();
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
    noteUserGesture();
      // Radians of globe rotation per screen pixel at the front surface; the globe follows the fingers.
      const perPx = (2 * Math.max(0.001, Math.min(2.6, state.dist - 1)) * Math.tan((camFov.value / 2) * (Math.PI / 180))) / Math.max(1, height);
      const dYaw = -(g.x - prev.x) * perPx;
      const dPitch = -(g.y - prev.y) * perPx;
      state.yaw += dYaw;
      state.pitch += dPitch;
      const nowMs = Date.now();
      const dt = Math.max(8, nowMs - lastMoveAt) / 1000;
      if (g.n === 1 && lastMoveAt && dt < 0.1) {
        const cap = 4 * Math.max(0.02, Math.min(2.6, state.dist - 1));
        state.vYaw = Math.max(-cap, Math.min(cap, state.vYaw * 0.4 + (dYaw / dt) * 0.6));
        state.vPitch = Math.max(-cap, Math.min(cap, state.vPitch * 0.4 + (dPitch / dt) * 0.6));
      } else {
        state.vYaw = 0;
        state.vPitch = 0;
      }
      lastMoveAt = nowMs;
      if (g.n >= 2 && g.d > 1 && prev.d > 1) {
        state.dist = Math.max(MIN_DIST, Math.min(state.maxDist ?? state.baseDist * 1.12, 1 + (state.dist - 1) * (prev.d / g.d)));
      }
      gesture.current = g;
    };
    const end = (event: GestureResponderEvent) => {
      const g = read(event);
      gesture.current = g;
      if (g.n > 0 || Date.now() - lastMoveAt > 70) {
        spin.current.vYaw = 0;
        spin.current.vPitch = 0;
      }
      spin.current.dragging = g.n > 0;
      spin.current.lastTouch = Date.now();
    noteUserGesture();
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
        if (quick) {
          const pickable = solarView.s < 0.12;
          const solarHit = !pickable ? hitSolar(gesture.x0, gesture.y0, 48) : null;
          const id = pickable ? hitBase(gesture.x0, gesture.y0) : null;
          const orbit = id || !pickable ? null : hitOrbit(gesture.x0, gesture.y0);
          if (solarHit) {
            tap("select");
            setSolarPick(solarHit);
          } else if (id && baseTapRef.current) baseTapRef.current(id);
          else if (orbit) {
            tap("select");
            setOrbitPick(orbit);
            orbitTapRef.current?.(orbit);
          } else {
            if (!pickable) setSolarPick(null);
            tapRef.current?.();
          }
        }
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
          frameloop={awake ? "always" : "never"}
          camera={{ position: [0.2, 3, 6.5], fov: 38, near: 0.05, far: 60 }}
          gl={{ antialias: Platform.OS === "web", alpha: false, powerPreference: "high-performance" }}
          onCreated={({ gl }) => {
            gl.setClearColor("#03060c");
          }}
        >
          <GlobeScene launches={tracked} selectedId={selectedId} focusId={focusId} spin={spin} reduce={reduce} replayLaunch={watching && !reduce ? selected : null} sites={sites} baseId={prefs.mode === "bases" ? prefs.base : null} />
        </Canvas>
        <View style={StyleSheet.absoluteFill} {...responder.panHandlers} />
        {/* Mode name pill: sits on the stage (not inside the narrow button rail) so the text stays on one horizontal line. */}
        <Animated.View
          pointerEvents="none"
          style={[styles.modeTag, { top: zoomTop + MODE_TAG_TOP, opacity: modeLabel, borderColor: MODES.find((mode) => mode.id === prefs.mode)?.ring ?? "transparent" }]}
        >
          <Text numberOfLines={1} style={[styles.modeTagText, { color: MODES.find((mode) => mode.id === prefs.mode)?.ring }]}>
            {tx(MODES.find((mode) => mode.id === prefs.mode)?.label ?? "").toUpperCase()}
          </Text>
        </Animated.View>
        {solarFar ? (
          <Text pointerEvents="none" numberOfLines={3} style={[styles.credit, { top: zoomTop + 2 }]}>
            <Text style={styles.scaleNote}>{tx("Not to scale").toUpperCase()}</Text>
            {"\n"}
            {tx("Distances compressed, planets enlarged")}
          </Text>
        ) : tileCredit ? (
          <Text pointerEvents="none" numberOfLines={7} style={[styles.credit, { top: zoomTop + 2 }]}>
            {tileCredit}
          </Text>
        ) : null}
        <View style={[styles.zoom, { top: zoomTop }]} pointerEvents="box-none">
          <RoundButton icon="add" label={tx("Zoom in")} onPress={() => zoomBy(0.6)} />
          <RoundButton icon="remove" label={tx("Zoom out")} onPress={() => zoomBy(1.65)} />
          <RoundButton
            icon={clouds ? "cloud" : "cloud-outline"}
            label={clouds ? tx("Hide clouds") : tx("Show clouds")}
            color={clouds ? undefined : "rgba(143,227,255,0.55)"}
            onPress={() => {
              setCloudLayer(!clouds);
              setClouds(!clouds);
            }}
          />
          <RoundButton
            icon={prefs.grid ? "grid" : "grid-outline"}
            label={prefs.grid ? tx("Hide latitude and longitude grid") : tx("Show latitude and longitude grid")}
            color={prefs.grid ? undefined : "rgba(143,227,255,0.55)"}
            onPress={() => setGridLayer(!prefs.grid)}
          />
          <View>
            <Glass style={styles.modes} intensity={40}>
              {MODES.map((mode) => {
                const active = prefs.mode === mode.id;
                return (
                  <Pressable
                    key={mode.id}
                    accessibilityRole="button"
                    accessibilityLabel={tx("{mode} globe", { mode: tx(mode.label) })}
                    accessibilityState={{ selected: active }}
                    hitSlop={3}
                    onPress={() => {
                      tap("select");
                      setGlobeMode(mode.id);
                    }}
                    style={[styles.mode, active && { borderColor: mode.ring, backgroundColor: mode.fill }]}
                  >
                    <Icon name={mode.icon} size={18} color={active ? mode.ring : "rgba(185,211,226,0.75)"} />
                  </Pressable>
                );
              })}
            </Glass>
          </View>
          {onSimulate ? <RoundButton icon="rocket-outline" label={tx("Simulate live launch")} color="#ffc78a" onPress={onSimulate} /> : null}
        </View>
      </View>
    </GlobeBoundary>
  );
}

const MODES: { id: GlobeMode; label: string; icon: string; ring: string; fill: string }[] = [
  { id: "realistic", label: "Realistic", icon: "earth", ring: "#8fe3ff", fill: "rgba(143,227,255,0.16)" },
  { id: "holographic", label: "Holographic 3D", icon: "planet-outline", ring: "#5ff6ff", fill: "rgba(60,240,255,0.16)" },
  { id: "bases", label: "World Rocket Launch Sites", icon: "location-outline", ring: "#ffc857", fill: "rgba(255,200,87,0.16)" },
];

// Vertical offset of the mode pill from the top of the left rail, centred on the globe-mode buttons.
const MODE_TAG_TOP = 4 * (40 + 8) + 3 + 34 + 2 + 17 - 13;

const styles = StyleSheet.create({
  modes: { width: 40, borderRadius: 20, paddingVertical: 3, alignItems: "center", gap: 2, borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(126,240,255,0.4)" },
  mode: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: "transparent" },
  modeTag: { position: "absolute", left: 62, height: 26, justifyContent: "center", paddingHorizontal: 9, borderRadius: 13, borderWidth: StyleSheet.hairlineWidth, backgroundColor: "rgba(3,6,12,0.82)" },
  modeTagText: { fontSize: 11, fontWeight: "800", letterSpacing: 1.6 },
  stage: { overflow: "hidden", backgroundColor: "#03060c" },
  credit: { position: "absolute", right: 10, maxWidth: 230, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6, backgroundColor: "rgba(3,6,12,0.6)", color: "rgba(214,232,242,0.8)", fontSize: 9, lineHeight: 12, textAlign: "right" },
  scaleNote: { color: "#7ef0ff", fontSize: 10, fontWeight: "700", letterSpacing: 0.6 },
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
