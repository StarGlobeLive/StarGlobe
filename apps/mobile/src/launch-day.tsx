import AsyncStorage from "@react-native-async-storage/async-storage";
import { LAUNCH_DAY_TEXT, alertsSuggested, formatLiveClock, formatWhen, missionShortName, orbitalMissionProgress, pickLaunchDay, pickMissionControlLaunch, rememberNets, type LaunchDayKind, type LaunchSummary, type NetMemory, t } from "@starglobe/data";
import { useEffect, useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { countdownText, useNow } from "./hud";
import { canRemind, emptyPrefs, ensurePermission, isNotifying, loadPrefs, notificationsSupported, reconcileReminders, savePrefs, watchedIds, withAll, type ReminderPrefs } from "./reminders";
import { C, Icon, tap } from "./ui";

const NETS_KEY = "starglobe:nets:v1";

// One shared copy of the reminder choices so the banner, the alerts tab and every Notify button agree.
let current: ReminderPrefs | null = null;
let allLaunches: LaunchSummary[] = [];
const listeners = new Set<(prefs: ReminderPrefs) => void>();
let loading: Promise<ReminderPrefs> | null = null;

export function publishPrefs(prefs: ReminderPrefs) {
  current = prefs;
  listeners.forEach((listener) => listener(prefs));
}

function useReminderPrefs() {
  const [prefs, setPrefs] = useState<ReminderPrefs>(current ?? emptyPrefs);
  useEffect(() => {
    listeners.add(setPrefs);
    if (!current) {
      loading ??= loadPrefs();
      loading.then((stored) => {
        if (!current) publishPrefs(stored);
      });
    }
    return () => {
      listeners.delete(setPrefs);
    };
  }, []);
  return prefs;
}

/** "Notify me" for one launch: T-24h, T-1h, T-10 min and liftoff as local notifications (no push server). */
export function NotifyButton({ launch }: { launch: LaunchSummary }) {
  const prefs = useReminderPrefs();
  const [note, setNote] = useState<string | null>(null);
  const on = isNotifying(prefs, launch);
  const precise = canRemind(launch);
  const suggested = alertsSuggested(launch) && !on;
  const press = async () => {
    tap("select");
    const next = withAll(prefs, launch.id, !on);
    if (!on && notificationsSupported()) {
      const allowed = await ensurePermission();
      if (!allowed) {
        setNote(t("Notifications are off for StarGlobe. Enable them in system settings, then try again."));
        return;
      }
    }
    publishPrefs(next);
    await savePrefs(next).catch(() => undefined);
    const result = await reconcileReminders(next, allLaunches.length ? allLaunches : [launch]);
    setNote(result.message);
  };
  return (
    <View style={{ marginTop: 10 }}>
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: on }}
        accessibilityLabel={LAUNCH_DAY_TEXT.notifyMe}
        onPress={press}
        style={[styles.notify, on && styles.notifyOn, suggested && styles.notifySuggested]}
      >
        <Icon name={on ? "notifications" : "notifications-outline"} size={16} color={on ? "#03060c" : C.cyan} />
        <Text style={[styles.notifyText, on && { color: "#03060c" }]}>{on ? LAUNCH_DAY_TEXT.notifying : LAUNCH_DAY_TEXT.notifyMe}</Text>
        {suggested ? <Text style={styles.badge}>{LAUNCH_DAY_TEXT.suggested}</Text> : null}
      </Pressable>
      <Text style={styles.caption}>{precise ? LAUNCH_DAY_TEXT.offsetsLine : LAUNCH_DAY_TEXT.needPrecise}</Text>
      {note ? <Text style={styles.caption}>{note}</Text> : null}
    </View>
  );
}


interface StarbaseFeed {
  readinessPct?: number;
  webcasts?: { url: string; title: string; official: boolean }[];
  fallbackStreams?: { label: string; url: string }[];
  weather?: { tempC: number | null; windKmh: number | null; rainPct: number | null; summary: string } | null;
}

function useStarbaseFeed(active: boolean) {
  const [feed, setFeed] = useState<StarbaseFeed | null>(null);
  useEffect(() => {
    if (!active) return;
    let alive = true;
    const load = () => {
      fetch("https://star-globe.vercel.app/api/starbase")
        .then((r) => (r.ok ? r.json() : null))
        .then((d: StarbaseFeed | null) => {
          if (alive && d) setFeed(d);
        })
        .catch(() => undefined);
    };
    load();
    const id = setInterval(load, 5 * 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [active]);
  return feed;
}

function shortDuration(sec: number) {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

const KIND_COLOR: Record<LaunchDayKind, string> = { go: C.green, hold: C.amber, scrub: C.red, tbc: C.dim, liftoff: C.warm, done: C.dim };

/** Slim launch-day banner (watched launches and Starship flights within a day): GO / HOLD / SCRUB / LIFTOFF. */
export function LaunchDayBanner({ launches, top = 0, onOpen }: { launches: LaunchSummary[]; top?: number; onOpen: (launch: LaunchSummary) => void }) {
  const prefs = useReminderPrefs();
  const now = useNow(1000);
  const [memory, setMemory] = useState<Record<string, NetMemory>>({});
  allLaunches = launches;
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(NETS_KEY)
      .then((raw) => {
        const stored = raw ? (JSON.parse(raw) as Record<string, NetMemory>) : {};
        const next = rememberNets(stored && typeof stored === "object" ? stored : {}, launches);
        if (alive) setMemory(next);
        return AsyncStorage.setItem(NETS_KEY, JSON.stringify(next));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [launches]);
  const mc = pickMissionControlLaunch(launches, now);
  const showMc = Boolean(mc && (mc.phase === "prelaunch" || mc.phase === "orbital"));
  const starbase = useStarbaseFeed(showMc);
  if (mc && (mc.phase === "prelaunch" || mc.phase === "orbital")) {
    const streamUrl = starbase?.webcasts?.[0]?.url ?? starbase?.fallbackStreams?.[0]?.url ?? "https://x.com/SpaceX";
    const w = starbase?.weather;
    const wxText = w
      ? [
          w.tempC !== null ? `${Math.round(w.tempC)}°C` : null,
          w.windKmh !== null ? `${Math.round(w.windKmh)} km/h` : null,
          w.rainPct !== null ? `${Math.round(w.rainPct)}% rain` : null,
        ].filter(Boolean).join(" · ")
      : null;
    const isOrbital = mc.phase === "orbital";
    const orb = isOrbital ? orbitalMissionProgress(mc.tSec) : null;
    return (
      <View pointerEvents="box-none" style={[styles.bannerWrap, top > 0 ? { marginTop: top } : null]}>
        <View style={[styles.mcBanner, isOrbital && styles.mcBannerOrbital]}>
          <Pressable accessibilityRole="button" onPress={() => onOpen(mc.launch)} style={{ flex: 1 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Text style={[styles.kicker, isOrbital && { color: C.cyan }]}>{isOrbital ? orb!.phaseLabel : "MISSION CONTROL"}</Text>
              <Text style={[styles.mcClock, isOrbital && { color: C.cyan }]}>{formatLiveClock(mc.tSec)}</Text>
            </View>
            <Text numberOfLines={1} style={styles.name}>
              {missionShortName(mc.launch.name)}
              {isOrbital ? ` · ${orb!.nextEventLabel} in ${shortDuration(orb!.nextEventInSec)}` : wxText ? ` · ${wxText}` : ""}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              tap("light");
              Linking.openURL(streamUrl).catch(() => undefined);
            }}
            style={[styles.watchBtn, isOrbital && styles.watchBtnOrbital]}
          >
            <Text style={[styles.watchText, isOrbital && { color: C.cyan }]}>LIVE</Text>
          </Pressable>
        </View>
      </View>
    );
  }
  const state = pickLaunchDay(launches, watchedIds(prefs, launches), memory, now);
  if (!state) return null;
  const { launch, kind, label } = state;
  const detail =
    kind === "scrub"
      ? LAUNCH_DAY_TEXT.scrubDetail(formatWhen(launch))
      : kind === "hold"
        ? LAUNCH_DAY_TEXT.holdDetail
        : kind === "tbc"
          ? LAUNCH_DAY_TEXT.tbcDetail
          : kind === "liftoff"
            ? LAUNCH_DAY_TEXT.liftoffDetail
            : kind === "done"
              ? LAUNCH_DAY_TEXT.doneDetail
              : countdownText(launch, now);
  return (
    <View pointerEvents="box-none" style={[styles.bannerWrap, top > 0 ? { marginTop: top } : null]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${LAUNCH_DAY_TEXT.bannerKicker}: ${missionShortName(launch.name)}, ${label}`} onPress={() => onOpen(launch)} style={styles.banner}>
        <Text style={styles.kicker}>{LAUNCH_DAY_TEXT.bannerKicker}</Text>
        <Text style={[styles.state, { color: KIND_COLOR[kind], borderColor: KIND_COLOR[kind] }]}>{label}</Text>
        <Text numberOfLines={1} style={styles.name}>
          {missionShortName(launch.name)} · {detail}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  notify: { minHeight: 44, borderRadius: 14, borderWidth: 1, borderColor: "rgba(126,240,255,0.5)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 12 },
  notifyOn: { backgroundColor: C.cyan, borderColor: C.cyan },
  notifySuggested: { borderColor: C.warm },
  notifyText: { color: C.cyan, fontSize: 14, fontWeight: "600" },
  badge: { color: C.warm, fontSize: 10, letterSpacing: 1, borderWidth: StyleSheet.hairlineWidth, borderColor: C.warm, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 1, overflow: "hidden" },
  caption: { color: C.dim, fontSize: 11, marginTop: 4, textAlign: "center" },
  bannerWrap: { width: "100%", alignItems: "center" },
  banner: { flexDirection: "row", alignItems: "center", gap: 6, maxWidth: "100%", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, backgroundColor: "rgba(7,14,27,0.86)", borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(143,227,255,0.35)" },
  kicker: { color: C.warm, fontSize: 9, letterSpacing: 1.4, fontWeight: "700" },
  state: { fontSize: 10, fontWeight: "800", letterSpacing: 1, borderWidth: 1, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1, overflow: "hidden" },
  mcBanner: { maxWidth: "100%", flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18, backgroundColor: "rgba(5,12,22,0.88)", borderWidth: 1, borderColor: "rgba(255,198,90,0.5)" },
  mcBannerOrbital: { borderColor: "rgba(126,240,255,0.5)" },
  mcClock: { color: C.warm, fontSize: 11, fontWeight: "700", fontVariant: ["tabular-nums"] },
  watchBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: "rgba(255,198,90,0.6)", backgroundColor: "rgba(255,198,90,0.16)" },
  watchBtnOrbital: { borderColor: "rgba(126,240,255,0.6)", backgroundColor: "rgba(126,240,255,0.16)" },
  watchText: { color: C.warm, fontSize: 10, fontWeight: "800", letterSpacing: 1.1 },
  name: { color: C.text, fontSize: 12, flexShrink: 1 },
});
