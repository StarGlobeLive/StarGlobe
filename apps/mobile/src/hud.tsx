import { countdownParts, formatWhen, missionShortName, pad2, starglobeTake, vehicleHue, type LaunchSummary } from "@starglobe/data";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { C, Glass, Group, Icon, Row, T, tap } from "./ui";

const MONO = Platform.OS === "ios" ? "Menlo" : "monospace";
export const TAB_BAR_HEIGHT = 62;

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
    // Side padding keeps the bell (left) and Expo Go's floating gear button (right) clear of the pill.
    <View style={[styles.pillWrap, { top: top + 6 }]} pointerEvents="box-none">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open the next launch"
        onPress={() => {
          tap("light");
          onPress();
        }}
        style={styles.pill}
        hitSlop={8}
      >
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
const TABS: { id: Exclude<TabId, "alerts">; label: string; icon: string; iconOn: string }[] = [
  { id: "next", label: "Next", icon: "time-outline", iconOn: "time" },
  { id: "launches", label: "Launches", icon: "list-outline", iconOn: "list" },
  { id: "registry", label: "Starship", icon: "rocket-outline", iconOn: "rocket" },
  { id: "eng", label: "Eng", icon: "construct-outline", iconOn: "construct" },
  { id: "news", label: "News", icon: "newspaper-outline", iconOn: "newspaper" },
];

/** Floating glass tab bar with icons and labels (iOS style). */
export function GlassTabBar({ active, bottom, onSelect }: { active: TabId | null; bottom: number; onSelect: (tab: TabId) => void }) {
  return (
    <Glass style={[styles.tabBar, { bottom: Math.max(bottom, 10) }]} intensity={60}>
      <View style={styles.tabRow}>
        {TABS.map((tab) => {
          const on = active === tab.id;
          const color = on ? (tab.id === "registry" ? C.redSoft : C.cyan) : tab.id === "registry" ? "#ff8a9c" : "#a9c3d3";
          return (
            <Pressable
              key={tab.id}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected: on }}
              onPress={() => {
                tap("select");
                onSelect(tab.id);
              }}
              style={styles.tab}
            >
              <Icon name={on ? tab.iconOn : tab.icon} size={23} color={color} />
              <Text numberOfLines={1} style={[styles.tabText, { color }, on && { fontWeight: "700" }]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </Glass>
  );
}

/** Round glass button used on the globe (alerts, zoom). */
export function RoundButton({ icon, label, onPress, color = C.cyan }: { icon: string; label: string; onPress: () => void; color?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        tap("light");
        onPress();
      }}
      hitSlop={6}
    >
      <Glass style={styles.round} intensity={40}>
        <View style={styles.roundInner}>
          <Icon name={icon} size={20} color={color} />
        </View>
      </Glass>
    </Pressable>
  );
}

/** Bottom sheet with grabber, large title and a close button; swipe down to dismiss. */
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
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_e, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_e, g) => drag.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_e, g) => {
        if (g.dy > 80 || g.vy > 0.8) {
          tap("light");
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
    <Animated.View style={[styles.panelWrap, { height, bottom, opacity, transform: [{ translateY }] }]} pointerEvents={active ? "auto" : "none"}>
      <Glass style={styles.panel} intensity={70}>
        <View {...responder.panHandlers} style={styles.panelHead}>
          <View style={styles.grabber} />
          <View style={styles.headRow}>
            <Text style={T.largeTitle}>{titles[mounted]}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => { tap("light"); onClose(); }} hitSlop={8} style={styles.closeBtn}>
              <Icon name="close" size={20} color="#dbeaf3" />
            </Pressable>
          </View>
        </View>
        <View style={styles.panelBody}>{children(mounted)}</View>
      </Glass>
    </Animated.View>
  );
}

export function NextPanel({ launch, onWatch, onShow }: { launch: LaunchSummary | null; onWatch: () => void; onShow: () => void }) {
  const now = useNow();
  if (!launch) {
    return <Text style={T.sub}>No upcoming launch is listed right now.</Text>;
  }
  const red = vehicleHue(launch.vehicle.family) === "red";
  return (
    <ScrollView contentContainerStyle={styles.nextBody} showsVerticalScrollIndicator={false}>
      <Text style={[T.title, red && { color: C.red }]}>{missionShortName(launch.name)}</Text>
      <Text style={[styles.nextClock, red && { color: C.red }]}>{countdownText(launch, now)}</Text>
      <Text style={T.sub}>{formatWhen(launch)}</Text>
      <View style={styles.actions}>
        <Pressable onPress={() => { tap("medium"); onWatch(); }} style={[styles.action, styles.actionOn]}>
          <Icon name="navigate" size={16} color="#03060c" />
          <Text style={styles.actionTextOn}>Preview flight path</Text>
        </Pressable>
        <Pressable onPress={() => { tap("light"); onShow(); }} style={styles.action}>
          <Text style={styles.actionText}>Show on globe</Text>
        </Pressable>
      </View>
      <Group style={{ marginTop: 14 }}>
        <Row title="Pad" subtitle={`${launch.pad.name}${launch.pad.locationName ? ` · ${launch.pad.locationName}` : ""}`} chevron={false} />
        <Row title="Rocket" subtitle={launch.vehicle.fullName || launch.vehicle.name} chevron={false} />
        <Row title="Status" subtitle={launch.status.name} chevron={false} />
      </Group>
      <Text style={styles.takeKicker}>STARGLOBE TAKE</Text>
      <Text style={T.body}>{starglobeTake(launch, null, now)}</Text>
      <Text style={[T.caption, { marginTop: 14 }]}>The preview draws the planned path (approximate) from the pad, with landing zones. Unofficial fan project, not affiliated with SpaceX.</Text>
    </ScrollView>
  );
}

export const hudStyles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(126,240,255,0.22)",
    borderRadius: 14,
    padding: 14,
    marginBottom: 8,
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  cardOn: { borderColor: "#7ef0ff" },
  title: { color: "white", fontSize: 17 },
  meta: { color: "#93b0c4", marginTop: 4 },
  red: { color: "#ff3355" },
  list: { paddingBottom: 28 },
});

const styles = StyleSheet.create({
  pillWrap: { position: "absolute", left: 64, right: 84, alignItems: "center", zIndex: 50 },
  pill: {
    maxWidth: "100%",
    height: 32,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingHorizontal: 13,
    borderRadius: 16,
    backgroundColor: "rgba(38,5,12,0.74)",
    borderWidth: 1,
    borderColor: "rgba(255,51,85,0.7)",
  },
  pillDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#ff3355" },
  pillName: { color: "#ff6b84", fontSize: 11, letterSpacing: 0.4, flexShrink: 1 },
  pillTime: { color: "#ff3355", flexShrink: 0, fontSize: 12, fontFamily: MONO, fontWeight: "700", fontVariant: ["tabular-nums"] },
  tabBar: {
    position: "absolute",
    left: 12,
    right: 12,
    height: TAB_BAR_HEIGHT,
    borderRadius: 31,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(126,240,255,0.32)",
    zIndex: 60,
  },
  tabRow: { flex: 1, flexDirection: "row", alignItems: "center", paddingHorizontal: 6 },
  tab: { flex: 1, height: 52, alignItems: "center", justifyContent: "center", gap: 2 },
  tabText: { fontSize: 10, letterSpacing: 0.2 },
  round: { width: 40, height: 40, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(126,240,255,0.4)" },
  roundInner: { flex: 1, alignItems: "center", justifyContent: "center" },
  panelWrap: { position: "absolute", left: 8, right: 8, zIndex: 40 },
  panel: { flex: 1, borderRadius: 28, borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(126,240,255,0.3)" },
  panelHead: { paddingTop: 8, paddingHorizontal: 18, paddingBottom: 6 },
  grabber: { alignSelf: "center", width: 38, height: 5, borderRadius: 3, backgroundColor: "rgba(185,211,226,0.4)", marginBottom: 6 },
  headRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  closeBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.1)", marginRight: -6 },
  panelBody: { flex: 1, paddingHorizontal: 14, minHeight: 0 },
  nextBody: { paddingBottom: 28 },
  nextClock: { color: C.cyan, fontSize: 34, marginTop: 6, fontFamily: MONO, fontWeight: "700", fontVariant: ["tabular-nums"] },
  actions: { flexDirection: "row", gap: 10, marginTop: 16 },
  action: { flex: 1, flexDirection: "row", gap: 6, justifyContent: "center", alignItems: "center", borderRadius: 14, borderWidth: 1, borderColor: "rgba(126,240,255,0.45)", minHeight: 46, paddingHorizontal: 10 },
  actionOn: { backgroundColor: C.cyan, borderColor: C.cyan },
  actionText: { color: C.cyan, fontSize: 15, fontWeight: "600" },
  actionTextOn: { color: "#03060c", fontSize: 15, fontWeight: "700" },
  takeKicker: { color: C.redSoft, fontSize: 11, letterSpacing: 1.8, marginTop: 18, marginBottom: 4 },
});
