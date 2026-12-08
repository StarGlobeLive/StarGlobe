import { countdownParts, formatWhen, missionShortName, pad2, vehicleHue, type LaunchSummary } from "@starglobe/data";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

const MONO = Platform.OS === "ios" ? "Menlo" : "monospace";
export const TAB_BAR_HEIGHT = 56;

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function countdownText(launch: LaunchSummary, now: number) {
  const parts = countdownParts(launch.net, now, launch.netPrecision);
  if (!Number.isFinite(parts.totalSec)) return "T-—";
  if (parts.coarse) return formatWhen(launch);
  return `T${parts.past ? "+" : "-"}${pad2(parts.days)}:${pad2(parts.hours)}:${pad2(parts.minutes)}:${pad2(parts.seconds)}`;
}

export function CountdownPill({ launch, top, onPress }: { launch: LaunchSummary | null; top: number; onPress: () => void }) {
  const now = useNow();
  if (!launch) return null;
  return (
    // Right padding keeps Expo Go's floating gear button (top-right) clear of the pill.
    <View style={[styles.pillWrap, { top: top + 6 }]} pointerEvents="box-none">
      <Pressable accessibilityRole="button" accessibilityLabel="Open the next launch" onPress={onPress} style={styles.pill} hitSlop={8}>
        <View style={styles.pillDot} />
        <Text numberOfLines={1} style={styles.pillName}>
          {missionShortName(launch.name)}
        </Text>
        <Text numberOfLines={1} style={styles.pillTime}>
          {countdownText(launch, now)}
        </Text>
      </Pressable>
    </View>
  );
}

export type TabId = "next" | "launches" | "registry" | "eng" | "news" | "alerts";
const TABS: { id: TabId; label: string }[] = [
  { id: "next", label: "Next" },
  { id: "launches", label: "Launches" },
  { id: "registry", label: "Starship" },
  { id: "eng", label: "Eng" },
  { id: "news", label: "News" },
  { id: "alerts", label: "Alerts" },
];

export function GlassTabBar({ active, bottom, onSelect }: { active: TabId | null; bottom: number; onSelect: (tab: TabId) => void }) {
  return (
    <View style={[styles.tabBar, { bottom: Math.max(bottom, 10) }]}>
      {TABS.map((tab) => {
        const on = active === tab.id;
        return (
          <Pressable key={tab.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onSelect(tab.id)} style={[styles.tab, on && styles.tabOn]}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.tabText, tab.id === "registry" && styles.tabRed, on && styles.tabTextOn]}>
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Bottom sheet that glides over the globe. Only one tab's content is mounted at a time. */
export function GlidePanel({
  active,
  height,
  bottom,
  titles,
  onClose,
  children,
}: {
  active: TabId | null;
  height: number;
  bottom: number;
  titles: Record<TabId, string>;
  onClose: () => void;
  children: (tab: TabId) => ReactNode;
}) {
  const progress = useRef(new Animated.Value(0)).current;
  const drag = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState<TabId | null>(null);
  const openedRef = useRef(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (active) {
      openedRef.current = true;
      setMounted(active);
      drag.setValue(0);
      Animated.timing(progress, { toValue: 1, duration: 340, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    } else if (openedRef.current) {
      Animated.timing(progress, { toValue: 0, duration: 260, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(({ finished }) => {
        if (finished) setMounted(null);
      });
    }
  }, [active, progress, drag]);

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > 4,
      onPanResponderMove: (_e, g) => drag.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_e, g) => {
        if (g.dy > 90 || g.vy > 0.9) {
          closeRef.current();
        } else {
          Animated.spring(drag, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();
        }
      },
      onPanResponderTerminate: () => Animated.spring(drag, { toValue: 0, useNativeDriver: true }).start(),
    }),
  ).current;

  if (!mounted) return null;
  const slide = progress.interpolate({ inputRange: [0, 1], outputRange: [height + 40, 0] });
  const translateY = Animated.add(slide, drag);
  const opacity = progress.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 0.85, 1] });

  return (
    <Animated.View style={[styles.panel, { height, bottom, opacity, transform: [{ translateY }] }]} pointerEvents={active ? "auto" : "none"}>
      <View {...responder.panHandlers} style={styles.panelHead}>
        <View style={styles.grabber} />
        <Text style={styles.panelTitle}>{titles[mounted]}</Text>
      </View>
      <View style={styles.panelBody}>{children(mounted)}</View>
    </Animated.View>
  );
}

export function NextPanel({
  launch,
  onWatch,
  onShow,
}: {
  launch: LaunchSummary | null;
  onWatch: () => void;
  onShow: () => void;
}) {
  const now = useNow();
  if (!launch) {
    return <Text style={styles.meta}>No upcoming launch is listed right now.</Text>;
  }
  const red = vehicleHue(launch.vehicle.family) === "red";
  return (
    <ScrollView contentContainerStyle={styles.nextBody} showsVerticalScrollIndicator={false}>
      <Text style={styles.kicker}>NEXT FLIGHT</Text>
      <Text style={[styles.nextName, red && styles.red]}>{missionShortName(launch.name)}</Text>
      <Text style={[styles.nextClock, red && styles.red]}>{countdownText(launch, now)}</Text>
      <Text style={styles.meta}>{formatWhen(launch)}</Text>
      <Text style={styles.meta}>
        {launch.pad.name} · {launch.status.abbrev}
      </Text>
      <View style={styles.actions}>
        <Pressable onPress={onWatch} style={[styles.action, styles.actionOn]}>
          <Text style={styles.actionTextOn}>Preview flight path</Text>
        </Pressable>
        <Pressable onPress={onShow} style={styles.action}>
          <Text style={styles.actionText}>Show on globe</Text>
        </Pressable>
      </View>
      <Text style={styles.fine}>The preview draws the planned path (approximate) from the pad, with landing zones. Unofficial fan project, not affiliated with SpaceX.</Text>
    </ScrollView>
  );
}

export const hudStyles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: "rgba(126,240,255,0.28)",
    borderRadius: 18,
    padding: 14,
    marginBottom: 8,
    backgroundColor: "rgba(7,17,29,0.62)",
  },
  cardOn: { borderColor: "#7ef0ff" },
  title: { color: "white", fontSize: 17 },
  meta: { color: "#93b0c4", marginTop: 4 },
  red: { color: "#ff3355" },
  list: { paddingBottom: 24 },
});

const styles = StyleSheet.create({
  pillWrap: { position: "absolute", left: 16, right: 84, alignItems: "center", zIndex: 50 },
  pill: {
    maxWidth: "100%",
    height: 30,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingHorizontal: 12,
    borderRadius: 15,
    backgroundColor: "rgba(38,5,12,0.74)",
    borderWidth: 1,
    borderColor: "rgba(255,51,85,0.7)",
  },
  pillDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#ff3355" },
  pillName: { color: "#ff6b84", fontSize: 11, letterSpacing: 0.4, flexShrink: 1 },
  pillTime: { color: "#ff3355", flexShrink: 0, fontSize: 12, fontFamily: MONO, fontWeight: "700", fontVariant: ["tabular-nums"] },
  tabBar: {
    position: "absolute",
    left: 10,
    right: 10,
    height: TAB_BAR_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 6,
    borderRadius: 28,
    backgroundColor: "rgba(8,16,28,0.62)",
    borderWidth: 1,
    borderColor: "rgba(126,240,255,0.26)",
    zIndex: 60,
  },
  tab: { flex: 1, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", paddingHorizontal: 2 },
  tabOn: { backgroundColor: "rgba(126,240,255,0.16)" },
  tabText: { color: "#b9d3e2", fontSize: 12 },
  tabRed: { color: "#ff6b84" },
  tabTextOn: { color: "#ffffff", fontWeight: "700" },
  panel: {
    position: "absolute",
    left: 10,
    right: 10,
    borderRadius: 26,
    backgroundColor: "rgba(5,11,20,0.88)",
    borderWidth: 1,
    borderColor: "rgba(126,240,255,0.26)",
    overflow: "hidden",
    zIndex: 40,
  },
  panelHead: { alignItems: "center", paddingTop: 8, paddingBottom: 10 },
  grabber: { width: 40, height: 4, borderRadius: 2, backgroundColor: "rgba(185,211,226,0.45)", marginBottom: 8 },
  panelTitle: { color: "#7ef0ff", fontSize: 12, letterSpacing: 2 },
  panelBody: { flex: 1, paddingHorizontal: 14, minHeight: 0 },
  nextBody: { paddingBottom: 24 },
  kicker: { color: "#ff6b84", letterSpacing: 2, fontSize: 11 },
  nextName: { color: "white", fontSize: 24, marginTop: 6 },
  nextClock: { color: "#7ef0ff", fontSize: 30, marginTop: 8, fontFamily: MONO, fontWeight: "700", fontVariant: ["tabular-nums"] },
  meta: { color: "#93b0c4", marginTop: 6, lineHeight: 18 },
  red: { color: "#ff3355" },
  actions: { flexDirection: "row", gap: 10, marginTop: 18 },
  action: { borderRadius: 999, borderWidth: 1, borderColor: "rgba(126,240,255,0.5)", paddingHorizontal: 18, paddingVertical: 11 },
  actionOn: { backgroundColor: "#7ef0ff" },
  actionText: { color: "#7ef0ff", fontSize: 14 },
  actionTextOn: { color: "#03060c", fontSize: 14, fontWeight: "700" },
  fine: { color: "#6e8796", fontSize: 11, marginTop: 18, lineHeight: 16 },
});
