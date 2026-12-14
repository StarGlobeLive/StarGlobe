import { ORBIT_INFO, SKY_ALERT_STATUS, SKY_CITIES, skyLinks, type LaunchSummary, type OrbitObjectId, t } from "@starglobe/data";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Animated, Easing, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { ensurePermission, loadPrefs, notificationsSupported, reconcileReminders, savePrefs, type ReminderPrefs } from "./reminders";
import { getSkyPrefs, setSkyPrefs, subscribeSkyPrefs } from "./sky-alerts";
import { C, Glass, Icon, tap } from "./ui";

const open = (url: string) => Linking.openURL(url).catch(() => undefined);

/**
 * City picker + Starlink-train / ISS pass alert switches (and optionally the Starship launch switch).
 * Shared by the orbit card, the Alerts sheet and the Starship tab; the city syncs everywhere.
 */
export function SkyAlertsControls({ launches, links, compact }: { launches?: LaunchSummary[]; links?: OrbitObjectId; compact?: boolean }) {
  const sky = useSyncExternalStore(subscribeSkyPrefs, getSkyPrefs, getSkyPrefs);
  const [draft, setDraft] = useState("");
  const [rem, setRem] = useState<ReminderPrefs | null>(null);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (!launches) return;
    let alive = true;
    loadPrefs().then((stored) => alive && setRem(stored));
    return () => {
      alive = false;
    };
  }, [launches]);

  async function toggleStarship() {
    if (!rem || !launches) return;
    tap("select");
    const next = { ...rem, allStarship: !rem.allStarship };
    if (next.allStarship && notificationsSupported()) {
      const allowed = await ensurePermission();
      if (!allowed) {
        setNote(t("Notifications are off for StarGlobe. Enable them in system settings, then try again."));
        return;
      }
    }
    setRem(next);
    await savePrefs(next);
    const result = await reconcileReminders(next, launches);
    setNote(result.message);
  }

  const commitCity = () => {
    const value = draft.trim();
    if (!value) return;
    tap("select");
    setSkyPrefs({ city: value });
    setDraft("");
  };

  return (
    <View style={{ gap: 10 }}>
      {launches ? (
        <Toggle label={t("Starship launch alerts")} meta={t("T-1 h and T-10 min for every Starship with a precise NET")} on={!!rem?.allStarship} onPress={toggleStarship} color={C.red} />
      ) : null}
      <Toggle label={t("Local Starlink train pass alerts")} meta={t("Fresh satellite trains over {city}", { city: sky.city })} on={sky.starlink} onPress={() => { tap("select"); setSkyPrefs({ starlink: !sky.starlink }); }} color={C.cyan} />
      <Toggle label={t("Bright ISS pass alerts")} meta={t("Bright evening/morning ISS passes over {city}", { city: sky.city })} on={sky.iss} onPress={() => { tap("select"); setSkyPrefs({ iss: !sky.iss }); }} color={C.cyan} />
      <View>
        <Text style={s.label}>{t("VIEWING LOCATION · {city}", { city: sky.city.toUpperCase() })}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips} keyboardShouldPersistTaps="handled">
          {SKY_CITIES.map((city) => {
            const on = city.name === sky.city;
            return (
              <Pressable key={city.name} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => { tap("select"); setSkyPrefs({ city: city.name }); }} style={[s.chip, on && s.chipOn]}>
                <Text style={[s.chipText, on && s.chipTextOn]}>{city.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <View style={s.inputRow}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={commitCity}
            placeholder={t("Any other city…")}
            placeholderTextColor="rgba(185,211,226,0.5)"
            returnKeyType="done"
            autoCorrect={false}
            style={s.input}
            maxLength={60}
          />
          <Pressable accessibilityRole="button" accessibilityLabel={t("Use this city")} onPress={commitCity} style={s.setBtn}>
            <Text style={s.setText}>{t("Set")}</Text>
          </Pressable>
        </View>
      </View>
      <Text style={s.status}>{note ? `${note} ` : ""}{compact ? "Sky alerts are saved on this device; exact pass times come from the live trackers." : SKY_ALERT_STATUS}</Text>
      {links ? (
        <View style={s.links}>
          {skyLinks(links, sky.city).map((link) => (
            <Pressable key={link.url} accessibilityRole="link" onPress={() => open(link.url)} style={s.link}>
              <Icon name="open-outline" size={15} color={C.cyan} />
              <Text style={s.linkText}>{link.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Toggle({ label, meta, on, onPress, color }: { label: string; meta: string; on: boolean; onPress: () => void; color: string }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={onPress} style={s.toggleRow}>
      <View style={{ flex: 1 }}>
        <Text style={s.toggleLabel}>{label}</Text>
        <Text style={s.toggleMeta}>{meta}</Text>
      </View>
      <View style={[s.knob, on && { backgroundColor: color + "55", borderColor: color }]}>
        <View style={[s.dot, on && { backgroundColor: color, transform: [{ translateX: 18 }] }]} />
      </View>
    </Pressable>
  );
}

/** Glass info card for the tapped Starlink train or ISS: orbit facts, viewing tips, alert options and live-tracker links. */
export function OrbitCard({ id, bottom, maxHeight, onClose }: { id: OrbitObjectId; bottom: number; maxHeight: number; onClose: () => void }) {
  const info = ORBIT_INFO[id];
  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    enter.setValue(0);
    Animated.timing(enter, { toValue: 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [id, enter]);
  const style = { opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] };
  return (
    <Animated.View style={[s.wrap, { bottom }, style]}>
      <Glass style={s.card} intensity={70}>
        <View style={s.head}>
          <View style={{ flex: 1 }}>
            <Text style={s.kicker}>{info.kicker}</Text>
            <Text style={s.title}>{info.title}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t("Close")} onPress={() => { tap("light"); onClose(); }} style={s.close} hitSlop={8}>
            <Icon name="close" size={24} color="#fff" />
          </Pressable>
        </View>
        <ScrollView style={{ maxHeight }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={s.facts}>
            {info.facts.map((fact) => (
              <View key={fact.label} style={s.fact}>
                <Text style={s.factLabel}>{fact.label.toUpperCase()}</Text>
                <Text style={s.factValue}>{fact.value}</Text>
              </View>
            ))}
          </View>
          <Text style={s.section}>{t("WHAT YOU'LL SEE")}</Text>
          <Text style={s.body}>{info.looks}</Text>
          <Text style={s.section}>{t("BEST TIME TO LOOK")}</Text>
          <Text style={s.body}>{info.bestTime}</Text>
          <Text style={s.honest}>{info.note}</Text>
          <Text style={[s.section, { marginBottom: 8 }]}>{t("LOCAL PASS ALERTS")}</Text>
          <SkyAlertsControls links={id} />
        </ScrollView>
      </Glass>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  wrap: { position: "absolute", left: 10, right: 10, zIndex: 70, alignItems: "center" },
  card: { width: "100%", maxWidth: 520, borderRadius: 26, padding: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(143,227,255,0.45)" },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginBottom: 6 },
  kicker: { color: C.cyan, fontSize: 11, fontWeight: "800", letterSpacing: 1.6 },
  title: { color: "#fff", fontSize: 19, fontWeight: "700", marginTop: 3 },
  close: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.16)" },
  facts: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 4 },
  fact: { width: "47%" },
  factLabel: { color: "#6e8796", fontSize: 10, fontWeight: "700", letterSpacing: 1.2 },
  factValue: { color: "#e3eef5", fontSize: 13.5, marginTop: 1 },
  section: { color: C.cyan, fontSize: 11, fontWeight: "800", letterSpacing: 1.4, marginTop: 14 },
  body: { color: "#d5e8f2", fontSize: 14, lineHeight: 20, marginTop: 4 },
  honest: { color: "#93b0c4", fontSize: 12.5, fontStyle: "italic", marginTop: 10, lineHeight: 18 },
  label: { color: "#6e8796", fontSize: 10, fontWeight: "700", letterSpacing: 1.2, marginBottom: 6 },
  chips: { gap: 6, paddingRight: 8 },
  chip: { paddingHorizontal: 12, height: 34, borderRadius: 17, justifyContent: "center", borderWidth: 1, borderColor: "rgba(143,227,255,0.25)", backgroundColor: "rgba(255,255,255,0.04)" },
  chipOn: { borderColor: C.cyan, backgroundColor: "rgba(143,227,255,0.18)" },
  chipText: { color: "#c9dbe6", fontSize: 13, fontWeight: "600" },
  chipTextOn: { color: "#fff" },
  inputRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  input: { flex: 1, height: 40, borderRadius: 12, paddingHorizontal: 12, color: "#fff", backgroundColor: "rgba(255,255,255,0.07)", borderWidth: 1, borderColor: "rgba(143,227,255,0.2)", fontSize: 14 },
  setBtn: { height: 40, paddingHorizontal: 16, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(143,227,255,0.18)", borderWidth: 1, borderColor: "rgba(143,227,255,0.5)" },
  setText: { color: C.cyan, fontWeight: "700", fontSize: 14 },
  toggleRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, padding: 10, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.05)" },
  toggleLabel: { color: "#fff", fontSize: 14.5, fontWeight: "600" },
  toggleMeta: { color: "#93b0c4", fontSize: 12, marginTop: 2 },
  knob: { width: 46, height: 28, borderRadius: 14, padding: 3, backgroundColor: "rgba(255,255,255,0.12)", borderWidth: 1, borderColor: "rgba(255,255,255,0.2)" },
  dot: { width: 20, height: 20, borderRadius: 10, backgroundColor: "#cfdbe3" },
  status: { color: "#93b0c4", fontSize: 12, lineHeight: 17 },
  links: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  link: { flexDirection: "row", alignItems: "center", gap: 6, height: 40, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: "rgba(143,227,255,0.4)" },
  linkText: { color: C.cyan, fontSize: 13.5, fontWeight: "600" },
});
