import AsyncStorage from "@react-native-async-storage/async-storage";
import { LAUNCH_DAY_TEXT, alertsSuggested, formatWhen, missionShortName, pickLaunchDay, rememberNets, type LaunchDayKind, type LaunchSummary, type NetMemory, t } from "@starglobe/data";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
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

const KIND_COLOR: Record<LaunchDayKind, string> = { go: C.green, hold: C.amber, scrub: C.red, tbc: C.dim, liftoff: C.warm, done: C.dim };

/** Slim launch-day banner (watched launches and Starship flights within a day): GO / HOLD / SCRUB / LIFTOFF. */
export function LaunchDayBanner({ launches, top, onOpen }: { launches: LaunchSummary[]; top: number; onOpen: (launch: LaunchSummary) => void }) {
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
    <View pointerEvents="box-none" style={[styles.bannerWrap, { top }]}>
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
  bannerWrap: { position: "absolute", left: 62, right: 62, alignItems: "center" },
  banner: { flexDirection: "row", alignItems: "center", gap: 6, maxWidth: "100%", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, backgroundColor: "rgba(7,14,27,0.86)", borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(143,227,255,0.35)" },
  kicker: { color: C.warm, fontSize: 9, letterSpacing: 1.4, fontWeight: "700" },
  state: { fontSize: 10, fontWeight: "800", letterSpacing: 1, borderWidth: 1, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1, overflow: "hidden" },
  name: { color: C.text, fontSize: 12, flexShrink: 1 },
});
