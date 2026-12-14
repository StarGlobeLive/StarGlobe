import { countdownParts, formatWhen, missionShortName, pad2, starglobeTake, tickerInfo, vehicleHue, type LaunchSummary, t } from "@starglobe/data";
import { NotifyButton } from "./launch-day";
import { SightingCard } from "./sighting-card";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { C, Glass, Group, Icon, Row, T, tap } from "./ui";
import { shareLaunch } from "./share";
import Svg, { Defs, LinearGradient, Rect, Stop, Text as SvgText } from "react-native-svg";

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

const TITLE_FONT = Platform.OS === "ios" ? "Georgia-Bold" : "serif";
const TITLE_W = 236;
const TITLE_H = 30;
const AnimatedLinearGradient = Animated.createAnimatedComponent(LinearGradient);

/**
 * "NEXT LAUNCH" in glossy silver/chrome: a vertical white-silver-grey gradient fill (SVG, already in Expo Go),
 * a crisp darker offset for depth, a cool glow, and a shiny white light sweep that only shows on the letters
 * (the sweep is a second text layer masked by the same glyphs).
 */
function SilverTitle({ sweepX }: { sweepX: Animated.AnimatedInterpolation<number> }) {
  const font = { fontFamily: TITLE_FONT, fontWeight: "bold" as const, fontSize: 16, letterSpacing: 5 };
  const text = (extra: object, fill: string) => (
    <SvgText x={TITLE_W / 2 + 2.5} y={22} textAnchor="middle" fill={fill} {...font} {...extra}>
      {t("NEXT LAUNCH")}
    </SvgText>
  );
  return (
    <Svg width={TITLE_W} height={TITLE_H} style={styles.tkTitleSvg} pointerEvents="none">
      <Defs>
        <LinearGradient id="nlChrome" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#ffffff" />
          <Stop offset="0.38" stopColor="#eef2f7" />
          <Stop offset="0.5" stopColor="#9aa6b5" />
          <Stop offset="0.56" stopColor="#c9d2dd" />
          <Stop offset="0.8" stopColor="#f4f7fa" />
          <Stop offset="1" stopColor="#a7b2c0" />
        </LinearGradient>
        <AnimatedLinearGradient id="nlShine" gradientUnits="userSpaceOnUse" x1={sweepX} y1={0} x2={Animated.add(sweepX, 46) as unknown as number} y2={0}>
          <Stop offset="0" stopColor="#ffffff" stopOpacity={0} />
          <Stop offset="0.35" stopColor="#ffffff" stopOpacity={0.55} />
          <Stop offset="0.5" stopColor="#ffffff" stopOpacity={1} />
          <Stop offset="0.65" stopColor="#ffffff" stopOpacity={0.55} />
          <Stop offset="1" stopColor="#ffffff" stopOpacity={0} />
        </AnimatedLinearGradient>
      </Defs>
      {/* cool glow */}
      {text({ opacity: 0.35, stroke: "#cfe6ff", strokeWidth: 2.2 }, "#cfe6ff")}
      {/* depth */}
      {text({ y: 23.4 }, "#0a1018")}
      {/* chrome face */}
      {text({}, "url(#nlChrome)")}
      {/* shiny sweep */}
      {text({ skewX: -14 }, "url(#nlShine)")}
    </Svg>
  );
}

/** 24-style "NEXT LAUNCH" ticker: glowing segmented T- clock over a red info window. */
export function CountdownPill({ launch, top, onPress }: { launch: LaunchSummary | null; top: number; onPress: () => void }) {
  const now = useNow();
  // Slow Hollywood light sweep across the gold "NEXT LAUNCH" title.
  const sweep = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(sweep, { toValue: 1, duration: 2600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.delay(2400),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [sweep]);
  const sweepX = sweep.interpolate({ inputRange: [0, 1], outputRange: [-60, 250] });
  if (!launch) return null;
  const info = tickerInfo(launch, now);
  return (
    // Side padding keeps the bell (left) and Expo Go's floating gear button (right) clear of the ticker.
    <View style={[styles.pillWrap, { top: top + 4 }]} pointerEvents="box-none">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("Open the next launch")}
        onPress={() => {
          tap("light");
          onPress();
        }}
        style={styles.tk}
        hitSlop={6}
      >
        <SilverTitle sweepX={sweepX} />
        {info.digits ? (
          <View style={styles.tkDigitsBox}>
            <Text style={[styles.tkDigits, styles.tkGhost]} numberOfLines={1}>
              T-88:88:88:88
            </Text>
            <Text style={[styles.tkDigits, styles.tkLive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {info.digits}
            </Text>
          </View>
        ) : (
          <Text style={[styles.tkDigits, styles.tkLive, styles.tkWhen]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
            {info.when}
          </Text>
        )}
        <View style={styles.tkWindow}>
          <Text numberOfLines={1} style={styles.tkOp}>
            {info.operator.toUpperCase()} · {info.rocket.toUpperCase()}
          </Text>
          <Text numberOfLines={1} style={styles.tkMission}>
            {info.mission}
          </Text>
          {info.payload ? (
            <Text numberOfLines={1} style={styles.tkPayload}>
              {info.payload}
            </Text>
          ) : null}
        </View>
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
          const color = on ? (tab.id === "registry" ? C.warm : C.cyan) : tab.id === "registry" ? "#e8c9a6" : "#a9c3d3";
          return (
            <Pressable
              key={tab.id}
              accessibilityRole="tab"
              accessibilityLabel={t(tab.label)}
              accessibilityState={{ selected: on }}
              onPress={() => {
                tap("select");
                onSelect(tab.id);
              }}
              style={styles.tab}
            >
              <Icon name={on ? tab.iconOn : tab.icon} size={23} color={color} />
              <Text numberOfLines={1} style={[styles.tabText, { color }, on && { fontWeight: "700" }]}>
                {t(tab.label)}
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
            <Pressable accessibilityRole="button" accessibilityLabel={t("Close")} onPress={() => { tap("light"); onClose(); }} hitSlop={8} style={styles.closeBtn}>
              <Icon name="close" size={20} color="#dbeaf3" />
            </Pressable>
          </View>
        </View>
        <View style={styles.panelBody}>{children(mounted)}</View>
      </Glass>
    </Animated.View>
  );
}

export function NextPanel({ launch, onWatch, onShow, onSimulate }: { launch: LaunchSummary | null; onWatch: () => void; onShow: () => void; onSimulate?: () => void }) {
  const now = useNow();
  if (!launch) {
    return <Text style={T.sub}>{t("No upcoming launch is listed right now.")}</Text>;
  }
  const red = vehicleHue(launch.vehicle.family) === "red";
  return (
    <ScrollView contentContainerStyle={styles.nextBody} showsVerticalScrollIndicator={false}>
      <Text style={[T.title, red && { color: C.warm }]}>{missionShortName(launch.name)}</Text>
      <Text style={styles.nextClock}>{countdownText(launch, now)}</Text>
      <Text style={T.sub}>{formatWhen(launch)}</Text>
      <View style={styles.actions}>
        <Pressable onPress={() => { tap("medium"); onWatch(); }} style={[styles.action, styles.actionOn]}>
          <Icon name="navigate" size={16} color="#03060c" />
          <Text style={styles.actionTextOn}>{t("Preview flight path")}</Text>
        </Pressable>
        <Pressable onPress={() => { tap("light"); onShow(); }} style={styles.action}>
          <Text style={styles.actionText}>{t("Show on globe")}</Text>
        </Pressable>
        <Pressable accessibilityLabel={t("Share launch")} onPress={() => { tap("light"); void shareLaunch(launch); }} style={styles.action}>
          <Icon name="share-outline" size={16} color={C.cyan} />
        </Pressable>
      </View>
      <NotifyButton launch={launch} />
      {onSimulate ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => { tap("medium"); onSimulate(); }}
          style={[styles.action, styles.simAction]}
        >
          <Icon name="rocket" size={16} color="#ffd9b0" />
          <Text style={[styles.actionText, { color: "#ffd9b0" }]}>{t("Simulate live launch")}</Text>
        </Pressable>
      ) : null}
      <Group style={{ marginTop: 14 }}>
        <Row title={t("Pad")} subtitle={`${launch.pad.name}${launch.pad.locationName ? ` · ${launch.pad.locationName}` : ""}`} chevron={false} />
        <Row title={t("Rocket")} subtitle={launch.vehicle.fullName || launch.vehicle.name} chevron={false} />
        <Row title={t("Status")} subtitle={launch.status.name} chevron={false} />
      </Group>
      <SightingCard launch={launch} onShow={() => onShow()} />
      <Text style={styles.takeKicker}>{t("STARGLOBE TAKE")}</Text>
      <Text style={T.body}>{starglobeTake(launch, null, now)}</Text>
      <Text style={[T.caption, { marginTop: 14 }]}>{t("The preview draws the planned path (approximate) from the pad, with landing zones. Unofficial fan project, not affiliated with SpaceX.")}</Text>
      <Text style={[T.caption, { marginTop: 6 }]}>{t("Deep-space backdrop: Astrophotography © Wim Bocanete.")}</Text>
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
  red: { color: "#ffc78a" },
  list: { paddingBottom: 28 },
});

const styles = StyleSheet.create({
  pillWrap: { position: "absolute", left: 60, right: 80, alignItems: "center", zIndex: 50 },
  tk: { maxWidth: "100%", alignItems: "center" },
  tkTitleSvg: { marginBottom: -2 },
  tkDigitsBox: { alignItems: "center", justifyContent: "center", marginTop: 1 },
  tkDigits: { fontSize: 25, fontFamily: MONO, fontWeight: "700", letterSpacing: 1, fontVariant: ["tabular-nums"] },
  tkGhost: { position: "absolute", color: "rgba(255,68,87,0.10)" },
  tkLive: { color: "#ff4457", textShadowColor: "rgba(255,40,70,0.95)", textShadowRadius: 11, textShadowOffset: { width: 0, height: 0 } },
  tkWhen: { fontSize: 21, marginTop: 1 },
  tkWindow: {
    marginTop: 4,
    maxWidth: "100%",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: "rgba(38,5,12,0.74)",
    borderWidth: 1,
    borderColor: "rgba(255,68,87,0.55)",
  },
  tkOp: { color: "#ff6b84", fontSize: 10, letterSpacing: 1.1, fontWeight: "700" },
  tkMission: { color: "#ffffff", fontSize: 12.5, fontWeight: "600", marginTop: 1 },
  tkPayload: { color: "rgba(255,255,255,0.62)", fontSize: 10.5, marginTop: 1 },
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
  simAction: { flex: 0, marginTop: 10, borderColor: "rgba(255,180,110,0.55)", backgroundColor: "rgba(255,120,60,0.12)" },
  actionText: { color: C.cyan, fontSize: 15, fontWeight: "600" },
  actionTextOn: { color: "#03060c", fontSize: 15, fontWeight: "700" },
  takeKicker: { color: C.warm, fontSize: 11, letterSpacing: 1.8, marginTop: 18, marginBottom: 4 },
});
