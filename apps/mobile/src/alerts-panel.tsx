import { ALERT_OFFSETS, LANGS, LAUNCH_DAY_TEXT, alertsSuggested, formatWhen, isUpcoming, missionShortName, vehicleHue, type LaunchSummary, t } from "@starglobe/data";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  canRemind,
  effectiveReminder,
  emptyPrefs,
  enabledCount,
  ensurePermission,
  loadPrefs,
  notificationsSupported,
  reconcileReminders,
  savePrefs,
  withOffset,
  type ReminderPrefs,
} from "./reminders";
import { SkyAlertsControls } from "./sky-card";
import { publishPrefs } from "./launch-day";
import { chooseLang, getLangChoice, type LangChoice } from "./i18n";

export function AlertsPanel({ launches }: { launches: LaunchSummary[] }) {
  const [prefs, setPrefs] = useState<ReminderPrefs>(emptyPrefs);
  const [ready, setReady] = useState(false);
  const [langChoice, setLangChoice] = useState<LangChoice>(getLangChoice);
  const [status, setStatus] = useState(t("Local reminders stay on this phone. Nothing is sent to a server."));
  const shown = useMemo(
    () =>
      launches
        .filter((launch) => isUpcoming(launch))
        .slice()
        .sort((a, b) => Date.parse(a.net) - Date.parse(b.net))
        .slice(0, 12),
    [launches],
  );

  useEffect(() => {
    let alive = true;
    loadPrefs().then((stored) => {
      if (!alive) return;
      setPrefs(stored);
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    reconcileReminders(prefs, launches).then((result) => {
      if (alive) setStatus(result.message);
    });
    return () => {
      alive = false;
    };
  }, [launches, prefs, ready]);

  async function commit(next: ReminderPrefs) {
    const turningOn = enabledCount(next, launches) > enabledCount(prefs, launches);
    if (turningOn && notificationsSupported()) {
      const allowed = await ensurePermission();
      if (!allowed) {
        setStatus(t("Notifications are off for StarGlobe. Enable them in system settings, then try the switch again."));
        return;
      }
    }
    setPrefs(next);
    publishPrefs(next);
    await savePrefs(next);
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.list}>
      <Text style={styles.kicker}>{t("LOCAL ONLY")}</Text>
      <Text style={styles.lead}>{t("{offsets}. Scheduled on this device: no account and no push server.", { offsets: t(LAUNCH_DAY_TEXT.offsetsLine) })}</Text>
      <View style={styles.starship}>
        <View style={{ flex: 1 }}>
          <Text style={styles.starshipTitle}>{t("All Starship launches")}</Text>
          <Text style={styles.meta}>{t("Every upcoming Starship with a precise NET gets both reminders. Turn a single flight off below.")}</Text>
        </View>
        <Switch
          on={prefs.allStarship}
          label={t("All Starship launches")}
          onPress={() => commit({ ...prefs, allStarship: !prefs.allStarship })}
        />
      </View>
      <Text style={styles.status}>{status}</Text>
      <Text style={[styles.kicker, { marginTop: 10 }]}>{t("SKY WATCHING · STARLINK & ISS")}</Text>
      <View style={styles.card}>
        <SkyAlertsControls links="starlink" />
      </View>
      <Text style={[styles.kicker, { marginTop: 10 }]}>{t("LANGUAGE")}</Text>
      <View style={styles.pills}>
        {[{ id: "auto" as LangChoice, label: t("Automatic (device)") }, ...LANGS].map((option) => (
          <Pill
            key={option.id}
            label={option.label}
            on={langChoice === option.id}
            onPress={() => {
              setLangChoice(option.id);
              chooseLang(option.id);
            }}
          />
        ))}
      </View>
      <Text style={[styles.kicker, { marginTop: 10 }]}>{t("UPCOMING LAUNCHES")}</Text>
      {shown.map((launch) => {
        const flags = effectiveReminder(prefs, launch);
        const precise = canRemind(launch);
        const red = vehicleHue(launch.vehicle.family) === "red";
        return (
          <View key={launch.id} style={styles.card}>
            <Text style={[styles.title, red && styles.red]}>{missionShortName(launch.name)}</Text>
            {alertsSuggested(launch) ? <Text style={styles.meta}>{LAUNCH_DAY_TEXT.suggestedHint}</Text> : null}
            <Text style={styles.meta}>
              {formatWhen(launch)} · {launch.pad.name}
            </Text>
            {precise ? (
              <View style={styles.pills}>
                {ALERT_OFFSETS.map((offset) => (
                  <Pill key={offset.id} label={offset.label} on={flags[offset.id]} onPress={() => commit(withOffset(prefs, launch.id, offset.id, !flags[offset.id]))} />
                ))}
              </View>
            ) : (
              <Text style={styles.meta}>{t(LAUNCH_DAY_TEXT.needPrecise)}</Text>
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}

function Switch({ on, onPress, label }: { on: boolean; onPress: () => void; label: string }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={onPress} style={[styles.knob, on && styles.knobOn]}>
      <View style={[styles.dot, on && styles.dotOn]} />
    </Pressable>
  );
}

function Pill({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={onPress} style={[styles.pill, on && styles.pillOn]}>
      <Text style={[styles.pillText, on && styles.pillTextOn]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, minHeight: 0 },
  list: { paddingBottom: 28, gap: 8 },
  kicker: { color: "#7ef0ff", letterSpacing: 2, fontSize: 11 },
  lead: { color: "#d5e8f2", marginTop: 6, marginBottom: 8, lineHeight: 20 },
  starship: {
    borderWidth: 1,
    borderColor: "rgba(255,199,138,0.6)",
    borderRadius: 16,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  starshipTitle: { color: "#ffc78a", fontSize: 16 },
  status: { color: "#93b0c4", marginVertical: 8, lineHeight: 18 },
  card: {
    borderWidth: 1,
    borderColor: "rgba(126,240,255,0.28)",
    borderRadius: 18,
    padding: 14,
    marginBottom: 8,
    backgroundColor: "rgba(7,17,29,0.62)",
  },
  title: { color: "white", fontSize: 17 },
  red: { color: "#ffc78a" },
  meta: { color: "#93b0c4", marginTop: 4, lineHeight: 18 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  pill: { borderRadius: 999, borderWidth: 1, borderColor: "#245", paddingHorizontal: 14, paddingVertical: 7 },
  pillOn: { backgroundColor: "#123", borderColor: "#7ef0ff" },
  pillText: { color: "#93b0c4" },
  pillTextOn: { color: "#7ef0ff" },
  knob: { width: 52, height: 32, borderRadius: 16, backgroundColor: "#14202a", justifyContent: "center", paddingHorizontal: 3 },
  knobOn: { backgroundColor: "#145", },
  dot: { width: 26, height: 26, borderRadius: 13, backgroundColor: "#6e8796" },
  dotOn: { alignSelf: "flex-end", backgroundColor: "#7ef0ff" },
});
