import { ALERT_OFFSETS, LAUNCH_DAY_TEXT, isUpcoming, missionShortName, preciseForAlerts, type AlertOffsetId, type LaunchSummary, t } from "@starglobe/data";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

const KEY = "starglobe.reminders.v1";
// iOS keeps at most 64 pending local notifications per app.
const MAX_SCHEDULED = 56;

export type Offset = AlertOffsetId;

export type ReminderPrefs = {
  allStarship: boolean;
  choices: Record<string, Partial<Record<Offset, boolean>>>;
};

export const emptyPrefs: ReminderPrefs = { allStarship: false, choices: {} };

type NotificationsModule = typeof import("expo-notifications");
let notificationsModule: NotificationsModule | null | undefined;

// Load expo-notifications lazily so a native-module problem can never crash app startup.
function loadNotifications(): NotificationsModule | null {
  if (notificationsModule === undefined) {
    try {
      notificationsModule = require("expo-notifications") as NotificationsModule;
    } catch {
      notificationsModule = null;
    }
  }
  return notificationsModule;
}

const Notifications = new Proxy({} as NotificationsModule, {
  get(_target, key) {
    const module = loadNotifications();
    if (!module) throw new Error("expo-notifications is unavailable");
    return (module as unknown as Record<string | symbol, unknown>)[key];
  },
});

export function notificationsSupported() {
  return (Platform.OS === "ios" || Platform.OS === "android") && loadNotifications() !== null;
}

export function canRemind(launch: LaunchSummary, now = Date.now()) {
  const abbrev = launch.status?.abbrev ?? "";
  if (abbrev === "Hold" || abbrev === "TBD" || abbrev === "TBC" || abbrev === "Failure" || abbrev === "Partial Failure") return false;
  // Past the NET without a liftoff confirmation (hold at T-1 min, late liftoff): don't schedule T-0 alerts on a guess.
  const net = Date.parse(launch.net);
  if (Number.isFinite(net) && net <= now && !["In Flight", "Success"].includes(abbrev)) return false;
  return preciseForAlerts(launch) && isUpcoming(launch, now);
}

export function effectiveReminder(prefs: ReminderPrefs, launch: LaunchSummary): Record<Offset, boolean> {
  const choice = prefs.choices[launch.id] ?? {};
  const fallback = prefs.allStarship && launch.vehicle.family === "starship";
  return { t24h: choice.t24h ?? fallback, t1h: choice.t1h ?? fallback, t10: choice.t10 ?? fallback, t0: choice.t0 ?? fallback };
}

/** "Notify me": every alert moment for one launch on or off. */
export function withAll(prefs: ReminderPrefs, launchId: string, value: boolean): ReminderPrefs {
  return { ...prefs, choices: { ...prefs.choices, [launchId]: { t24h: value, t1h: value, t10: value, t0: value } } };
}

export function isNotifying(prefs: ReminderPrefs, launch: LaunchSummary) {
  const flags = effectiveReminder(prefs, launch);
  return flags.t24h || flags.t1h || flags.t10 || flags.t0;
}

/** Launch ids with at least one alert on (drives the launch-day banner). */
export function watchedIds(prefs: ReminderPrefs, launches: LaunchSummary[]) {
  return new Set(launches.filter((launch) => isNotifying(prefs, launch)).map((launch) => launch.id));
}

export function withOffset(prefs: ReminderPrefs, launchId: string, offset: Offset, value: boolean): ReminderPrefs {
  return {
    ...prefs,
    choices: {
      ...prefs.choices,
      [launchId]: { ...prefs.choices[launchId], [offset]: value },
    },
  };
}

export function enabledCount(prefs: ReminderPrefs, launches: LaunchSummary[]) {
  return launches.reduce((sum, launch) => {
    const flags = effectiveReminder(prefs, launch);
    return sum + ALERT_OFFSETS.filter((offset) => flags[offset.id]).length;
  }, 0);
}

export async function loadPrefs(): Promise<ReminderPrefs> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return emptyPrefs;
    const parsed = JSON.parse(raw) as Partial<ReminderPrefs>;
    return {
      allStarship: Boolean(parsed.allStarship),
      choices: parsed.choices && typeof parsed.choices === "object" ? parsed.choices : {},
    };
  } catch {
    return emptyPrefs;
  }
}

export async function savePrefs(prefs: ReminderPrefs) {
  await AsyncStorage.setItem(KEY, JSON.stringify(prefs));
}

let handlerReady = false;

function ensureHandler() {
  if (handlerReady || !notificationsSupported()) return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  handlerReady = true;
}

export async function ensurePermission() {
  if (!notificationsSupported()) return false;
  try {
    ensureHandler();
    const existing = await Notifications.getPermissionsAsync();
    const granted = existing.granted || existing.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
    if (!granted) {
      const asked = await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowBadge: false, allowSound: true },
      });
      if (!asked.granted) return false;
    }
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("launches", {
        name: t("Launch reminders"),
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 180, 80, 180],
        lightColor: "#7ef0ff",
      });
    }
    return true;
  } catch {
    return false;
  }
}

let chain: Promise<unknown> = Promise.resolve();

export function reconcileReminders(prefs: ReminderPrefs, launches: LaunchSummary[]) {
  const run = chain.then(() => reconcileBody(prefs, launches));
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function reconcileBody(prefs: ReminderPrefs, launches: LaunchSummary[]) {
  if (!notificationsSupported()) {
    const wanted = countWanted(prefs, launches);
    return {
      scheduled: 0,
      message: wanted
        ? t("Choices are saved on this device. iPhone and Android schedule the local alerts. This preview has no notification center.")
        : prefs.allStarship
          ? t("Saved. A local alert is created when a Starship NET is down to the hour.")
          : t("Local reminders stay on this phone. Nothing is sent to a server."),
    };
  }
  ensureHandler();
  const wanted = collect(prefs, launches);
  if (!wanted.length) {
    await cancelOurs();
    return {
      scheduled: 0,
      message: prefs.allStarship
        ? t("Saved. A local alert is created when a Starship NET is down to the hour.")
        : t("No reminders scheduled. Turn one on and it stays on this device."),
    };
  }
  const allowed = await ensurePermission();
  if (!allowed) {
    return {
      scheduled: 0,
      message: t("Notifications are off for StarGlobe. Enable them in system settings, then try the switch again."),
    };
  }
  try {
    await cancelOurs();
    for (const item of wanted) {
      await Notifications.scheduleNotificationAsync({
        identifier: item.id,
        content: {
          title: item.title,
          body: item.body,
          data: { launchId: item.launchId },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: item.date,
          channelId: "launches",
          delivery: item.offset === "t10" || item.offset === "t0" ? "alarmClock" : "bestEffort",
        },
      });
    }
    const noun = wanted.length === 1 ? "reminder" : "reminders";
    return { scheduled: wanted.length, message: `${wanted.length} local ${noun} on this device. No push server.` };
  } catch {
    return { scheduled: 0, message: t("Could not schedule local reminders on this device.") };
  }
}

function countWanted(prefs: ReminderPrefs, launches: LaunchSummary[]) {
  return collect(prefs, launches).length;
}

function collect(prefs: ReminderPrefs, launches: LaunchSummary[], now = Date.now()) {
  const items: { id: string; launchId: string; offset: Offset; date: Date; title: string; body: string }[] = [];
  const ordered = launches.slice().sort((a, b) => Date.parse(a.net) - Date.parse(b.net));
  for (const launch of ordered) {
    if (!canRemind(launch, now)) continue;
    const flags = effectiveReminder(prefs, launch);
    const net = Date.parse(launch.net);
    const name = missionShortName(launch.name);
    const body = LAUNCH_DAY_TEXT.alertBody(launch.vehicle.fullName || launch.vehicle.name, launch.pad.name);
    for (const offset of ALERT_OFFSETS) {
      if (!flags[offset.id] || net - offset.ms <= now + 15_000 || items.length >= MAX_SCHEDULED) continue;
      items.push({ id: `sg:${launch.id}:${offset.id}`, launchId: launch.id, offset: offset.id, date: new Date(net - offset.ms), title: `${offset.title} · ${name}`, body });
    }
  }
  return items;
}

async function cancelOurs() {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((item) => item.identifier.startsWith("sg:"))
      .map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)),
  );
}
