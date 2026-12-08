import { formatWhen, groupByProvider, missionShortName, vehicleHue, type LaunchDetail, type LaunchSummary, isUpcoming, starglobeTake } from "@starglobe/data";
import { useEffect, useMemo, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { countdownText, hudStyles, useNow } from "./hud";

/** Upcoming and recent launches grouped by launch provider; collapsible, SpaceX first and open. */
export function ProviderList({ launches, onOpen }: { launches: LaunchSummary[]; onOpen: (launch: LaunchSummary) => void }) {
  const minute = Math.floor(useNow(60000) / 60000);
  const groups = useMemo(() => groupByProvider(launches, Date.now()), [launches, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  const [open, setOpen] = useState<Record<string, boolean>>({ SpaceX: true });
  return (
    <ScrollView contentContainerStyle={hudStyles.list} showsVerticalScrollIndicator={false}>
      {groups.map((group) => {
        const on = open[group.provider] ?? false;
        return (
          <View key={group.provider} style={styles.group}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: on }} onPress={() => setOpen((state) => ({ ...state, [group.provider]: !on }))} style={styles.groupHead}>
              <Text style={styles.groupName}>{group.provider}</Text>
              <Text style={styles.count}>{group.upcoming.length} upcoming</Text>
              {group.recent.length ? <Text style={styles.countDim}>{group.recent.length} recent</Text> : null}
              <Text style={styles.chev}>{on ? "▾" : "▸"}</Text>
            </Pressable>
            {on ? (
              <View style={{ paddingHorizontal: 6, paddingBottom: 6 }}>
                {group.upcoming.length ? <Text style={styles.section}>UPCOMING</Text> : null}
                {group.upcoming.slice(0, 30).map((launch) => (
                  <Row key={launch.id} launch={launch} onOpen={onOpen} />
                ))}
                {group.recent.length ? <Text style={styles.section}>RECENT</Text> : null}
                {group.recent.slice(0, 12).map((launch) => (
                  <Row key={launch.id} launch={launch} onOpen={onOpen} />
                ))}
              </View>
            ) : null}
          </View>
        );
      })}
      {!groups.length ? <Text style={hudStyles.meta}>No launches in the feed right now.</Text> : null}
    </ScrollView>
  );
}

function Row({ launch, onOpen }: { launch: LaunchSummary; onOpen: (launch: LaunchSummary) => void }) {
  return (
    <Pressable onPress={() => onOpen(launch)} style={styles.row}>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={[styles.rowTitle, vehicleHue(launch.vehicle.family) === "red" && hudStyles.red]}>
          {missionShortName(launch.name)}
        </Text>
        <Text numberOfLines={1} style={styles.rowMeta}>
          {formatWhen(launch)} · {launch.vehicle.name} · {launch.pad.locationName || launch.pad.name}
        </Text>
      </View>
      <Text style={styles.badge}>{launch.status.abbrev}</Text>
    </Pressable>
  );
}

function Fact({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label.toUpperCase()}</Text>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  );
}

/** One launch: mission, rocket, pad and site, NET with countdown, status, description, orbit, customers, booster, webcast. */
export function LaunchDetailPanel({
  launch,
  api,
  onBack,
  onShow,
  onWatch,
}: {
  launch: LaunchSummary;
  api: string;
  onBack: () => void;
  onShow: (launch: LaunchSummary) => void;
  onWatch: (launch: LaunchSummary) => void;
}) {
  const now = useNow();
  const spacex = launch.provider === "SpaceX";
  const [detail, setDetail] = useState<LaunchDetail | null>(null);
  useEffect(() => {
    setDetail(null);
    if (!spacex) return;
    let alive = true;
    fetch(`${api}/api/launches/${encodeURIComponent(launch.slug)}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data: LaunchDetail | null) => {
        if (alive && data && data.id) setDetail(data);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [api, launch.slug, spacex]);
  const booster = detail?.boosters?.[0];
  const webcast = detail?.vidUrls?.[0];
  const payloads = detail?.payloads?.map((item) => item.name).filter(Boolean).join(", ");
  const upcoming = isUpcoming(launch, now);
  const take = starglobeTake(launch, detail, now);
  const landing = booster?.landing ? [booster.landing.type, booster.landing.location].filter(Boolean).join(" · ") || (booster.landing.attempt ? "Attempt" : "None") : null;
  return (
    <ScrollView contentContainerStyle={hudStyles.list} showsVerticalScrollIndicator={false}>
      <Pressable onPress={onBack} hitSlop={8}>
        <Text style={styles.back}>← All launches</Text>
      </Pressable>
      <Text style={styles.provider}>{launch.provider.toUpperCase()}</Text>
      <Text style={[styles.title, vehicleHue(launch.vehicle.family) === "red" && hudStyles.red]}>{launch.missionName || missionShortName(launch.name)}</Text>
      <Text style={styles.count2}>{countdownText(launch, now)}</Text>
      <Text style={hudStyles.meta}>NET {formatWhen(launch)}</Text>
      <View style={[hudStyles.card, { marginTop: 10 }]}>
        <Fact label="Status" value={launch.status.name} />
        <Fact label="Rocket" value={launch.vehicle.fullName || launch.vehicle.name} />
        <Fact label="Pad" value={launch.pad.name} />
        <Fact label="Site" value={launch.pad.locationName} />
        <Fact label="Orbit" value={launch.orbit} />
        <Fact label="Type" value={launch.missionType} />
        <Fact label="Customer" value={launch.customers.join(", ") || null} />
        <Fact label="Payload" value={payloads || null} />
        <Fact label="Booster" value={booster ? `${booster.serial}${booster.flightNumber ? ` · flight ${booster.flightNumber}` : ""}` : null} />
        <Fact label="Landing" value={landing} />
      </View>
      <View style={styles.take}>
        <Text style={styles.takeKicker}>STARGLOBE TAKE</Text>
        <Text style={styles.takeText}>{take}</Text>
      </View>
      {launch.missionDescription ? <Text style={styles.desc}>{launch.missionDescription}</Text> : null}
      <View style={styles.actions}>
        <Pressable onPress={() => onShow(launch)} style={styles.btn}>
          <Text style={styles.btnText}>Show on globe</Text>
        </Pressable>
        <Pressable onPress={() => onWatch(launch)} style={[styles.btn, styles.btnFill]}>
          <Text style={[styles.btnText, { color: "#03060c" }]}>{upcoming ? "Preview flight path" : "Watch replay"}</Text>
        </Pressable>
      </View>
      {webcast ? (
        <Pressable onPress={() => Linking.openURL(webcast.url).catch(() => undefined)} style={[styles.btn, styles.btnRed]}>
          <Text style={[styles.btnText, { color: "#ff5a70" }]}>Webcast · {webcast.publisher ?? webcast.title}</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  group: { borderWidth: 1, borderColor: "rgba(126,240,255,0.22)", borderRadius: 18, marginBottom: 8, backgroundColor: "rgba(7,17,29,0.55)" },
  groupHead: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 12 },
  groupName: { color: "white", fontSize: 16, fontWeight: "600" },
  count: { color: "#7ef0ff", fontSize: 11, backgroundColor: "rgba(126,240,255,0.1)", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: "hidden" },
  countDim: { color: "#93b0c4", fontSize: 11 },
  chev: { marginLeft: "auto", color: "#93b0c4", fontSize: 14 },
  section: { color: "rgba(126,240,255,0.7)", fontSize: 10, letterSpacing: 1.6, marginTop: 4, marginBottom: 4, marginLeft: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: "rgba(126,240,255,0.12)", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, marginBottom: 6 },
  rowTitle: { color: "white", fontSize: 14 },
  rowMeta: { color: "#93b0c4", fontSize: 12, marginTop: 2 },
  badge: { color: "#93b0c4", fontSize: 10, borderWidth: 1, borderColor: "rgba(126,240,255,0.25)", borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  back: { color: "#7ef0ff", fontSize: 14, marginBottom: 8 },
  provider: { color: "#93b0c4", fontSize: 10, letterSpacing: 1.6 },
  title: { color: "white", fontSize: 20, fontWeight: "600", marginTop: 2 },
  count2: { color: "#ff3355", fontSize: 22, fontVariant: ["tabular-nums"], marginTop: 6 },
  fact: { flexDirection: "row", gap: 8, marginBottom: 6 },
  factLabel: { width: 78, color: "rgba(147,176,196,0.85)", fontSize: 10, letterSpacing: 1.2, paddingTop: 2 },
  factValue: { flex: 1, color: "rgba(255,255,255,0.92)", fontSize: 13 },
  take: { borderWidth: 1, borderColor: "rgba(255,51,85,0.45)", borderRadius: 16, padding: 12, backgroundColor: "rgba(60,6,16,0.35)", marginBottom: 6 },
  takeKicker: { color: "#ff6b84", fontSize: 10, letterSpacing: 1.8, marginBottom: 4 },
  takeText: { color: "rgba(255,255,255,0.9)", fontSize: 13, lineHeight: 19 },
  desc: { color: "#93b0c4", fontSize: 13, lineHeight: 19, marginTop: 4 },
  actions: { flexDirection: "row", gap: 8, marginTop: 12 },
  btn: { flex: 1, minHeight: 42, borderRadius: 21, borderWidth: 1, borderColor: "#7ef0ff", alignItems: "center", justifyContent: "center", paddingHorizontal: 10, marginTop: 8 },
  btnFill: { backgroundColor: "#7ef0ff" },
  btnRed: { borderColor: "rgba(255,51,85,0.7)" },
  btnText: { color: "#7ef0ff", fontSize: 14, fontWeight: "600" },
});
