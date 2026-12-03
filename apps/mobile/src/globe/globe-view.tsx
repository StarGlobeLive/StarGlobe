import { Canvas } from "@react-three/fiber";
import type { LaunchSummary } from "@starglobe/data";
import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { FallbackGlobe } from "./fallback-globe";
import { useMobileLabels } from "./labels";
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
  const spin = useRef<Spin>({ yaw: 0.57, pitch: 1.25, dist: 2.85, dragging: false, hold: true });
  const [failed, setFailed] = useState(false);
  const [reduce, setReduce] = useState(false);
  const tracked = useMemo(() => launches.slice(0, 4), [launches]);
  const labels = useMobileLabels();

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined" || !window.matchMedia) return;
    setReduce(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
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
          camera={{ position: [1.5, 0.7, 2.35], fov: 40, near: 0.01, far: 60 }}
          gl={{ antialias: Platform.OS === "web", alpha: false, powerPreference: "high-performance" }}
          onCreated={({ gl }) => {
            gl.setClearColor("#03060c");
          }}
        >
          <GlobeScene launches={tracked} selectedId={selectedId} spin={spin} reduce={reduce} />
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
        <Text style={styles.caption}>Starship red · Falcon cyan · approximate tracks</Text>
      </View>
    </GlobeBoundary>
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
});
