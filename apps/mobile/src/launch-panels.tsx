import { formatWhen, groupByProvider, isUpcoming, missionShortName, starglobeTake, vehicleHue, type LaunchDetail, type LaunchSummary, t } from "@starglobe/data";
import { useEffect, useMemo, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { countdownText, hudStyles, useNow } from "./hud";
import { C, Group, Icon, Row, SectionLabel, T, tap } from "./ui";
import { shareLaunch } from "./share";
import { NotifyButton } from "./launch-day";
import { SightingCard } from "./sighting-card";
import { LaunchExtrasMobile } from "./drop2-ui";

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
          <View key={group.provider} style={{ marginBottom: 10 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: on }}
              onPress={() => {
                tap("light");
                setOpen((state) => ({ ...state, [group.provider]: !on }));
              }}
              style={styles.groupHead}
            >
              <Text style={styles.groupName}>{group.provider}</Text>
              <Text style={styles.count}>{group.upcoming.length} upcoming</Text>
              {group.recent.length ? <Text style={styles.countDim}>{group.recent.length} recent</Text> : null}
              <View style={{ marginLeft: "auto" }}>
                <Icon name={on ? "chevron-down" : "chevron-forward"} size={16} color={C.dim} />
              </View>
            </Pressable>
            {on ? (
              <View>
                {group.upcoming.length ? <SectionLabel>{t("Upcoming")}</SectionLabel> : null}
                {group.upcoming.length ? <Group>{group.upcoming.slice(0, 30).map((launch) => <LaunchRow key={launch.id} launch={launch} onOpen={onOpen} />)}</Group> : null}
                {group.recent.length ? <SectionLabel>{t("Recent")}</SectionLabel> : null}
                {group.recent.length ? <Group>{group.recent.slice(0, 12).map((launch) => <LaunchRow key={launch.id} launch={launch} onOpen={onOpen} />)}</Group> : null}
              </View>
            ) : null}
          </View>
        );
      })}
      {!groups.length ? <Text style={T.sub}>{t("No launches in the feed right now.")}</Text> : null}
    </ScrollView>
  );
}

function LaunchRow({ launch, onOpen }: { launch: LaunchSummary; onOpen: (launch: LaunchSummary) => void }) {
  const red = vehicleHue(launch.vehicle.family) === "red";
  return (
    <Row
      title={missionShortName(launch.name)}
      titleColor={red ? C.warm : undefined}
      subtitle={`${formatWhen(launch)} · ${launch.vehicle.name} · ${launch.pad.locationName || launch.pad.name}`}
      trailing={<Text style={styles.badge}>{launch.status.abbrev}</Text>}
      onPress={() => onOpen(launch)}
    />
  );
}

function Fact({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  );
}

/** One launch (push-style detail): mission, countdown, StarGlobe take, facts, booster, webcast. */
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
  const landing = booster?.landing ? [booster.landing.type, booster.landing.location].filter(Boolean).join(" · ") || (booster.landing.attempt ? t("Attempt") : t("None")) : null;
  return (
    <ScrollView contentContainerStyle={hudStyles.list} showsVerticalScrollIndicator={false}>
      <Pressable onPress={() => { tap("light"); onBack(); }} hitSlop={10} style={styles.backRow}>
        <Icon name="chevron-back" size={18} color={C.cyan} />
        <Text style={styles.back}>{t("Launches")}</Text>
      </Pressable>
      <Text style={T.caption}>{launch.provider.toUpperCase()}</Text>
      <Text style={[T.title, vehicleHue(launch.vehicle.family) === "red" && { color: C.warm }]}>{launch.missionName || missionShortName(launch.name)}</Text>
      <Text style={styles.count2}>{countdownText(launch, now)}</Text>
      <Text style={T.sub}>NET {formatWhen(launch)}</Text>
      <View style={styles.actions}>
        <Pressable onPress={() => { tap("medium"); onWatch(launch); }} style={[styles.btn, styles.btnFill]}>
          <Icon name={upcoming ? "navigate" : "play"} size={15} color="#03060c" />
          <Text style={[styles.btnText, { color: "#03060c" }]}>{upcoming ? t("Preview flight path") : t("Watch replay")}</Text>
        </Pressable>
        <Pressable onPress={() => { tap("light"); onShow(launch); }} style={styles.btn}>
          <Text style={styles.btnText}>{t("Show on globe")}</Text>
        </Pressable>
        <Pressable accessibilityLabel={t("Share launch")} onPress={() => { tap("light"); void shareLaunch(launch); }} style={styles.btn}>
          <Icon name="share-outline" size={15} color={C.cyan} />
        </Pressable>
      </View>
      {upcoming ? <NotifyButton launch={launch} /> : null}
      {upcoming ? <SightingCard launch={launch} onShow={onShow} /> : null}
        <LaunchExtrasMobile launch={launch} />
      <View style={styles.take}>
        <Text style={styles.takeKicker}>{t("STARGLOBE TAKE")}</Text>
        <Text style={styles.takeText}>{take}</Text>
      </View>
      <View style={[hudStyles.card, { marginTop: 8 }]}>
        <Fact label={t("Status")} value={launch.status.name} />
        <Fact label={t("Rocket")} value={launch.vehicle.fullName || launch.vehicle.name} />
        <Fact label={t("Pad")} value={launch.pad.name} />
        <Fact label={t("Site")} value={launch.pad.locationName} />
        <Fact label={t("Orbit")} value={launch.orbit} />
        <Fact label={t("Type")} value={launch.missionType} />
        <Fact label={t("Customer")} value={launch.customers.join(", ") || null} />
        <Fact label={t("Payload")} value={payloads || null} />
        <Fact label={t("Booster")} value={booster ? `${booster.serial}${booster.flightNumber ? ` · ${t("flight {n}", { n: booster.flightNumber })}` : ""}` : null} />
        <Fact label={t("Landing")} value={landing} />
      </View>
      {launch.missionDescription ? <Text style={styles.desc}>{launch.missionDescription}</Text> : null}
      {webcast ? (
        <Pressable onPress={() => Linking.openURL(webcast.url).catch(() => undefined)} style={[styles.btn, styles.btnRed, { marginTop: 8 }]}>
          <Icon name="logo-youtube" size={16} color="#dbeaf3" />
          <Text style={[styles.btnText, { color: "#dbeaf3" }]}>Webcast · {webcast.publisher ?? webcast.title}</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  groupHead: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 6, paddingVertical: 8, minHeight: 44 },
  groupName: { color: C.text, fontSize: 19, fontWeight: "700" },
  count: { color: C.cyan, fontSize: 11, backgroundColor: "rgba(126,240,255,0.12)", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: "hidden" },
  countDim: { color: C.dim, fontSize: 11 },
  badge: { color: C.dim, fontSize: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(126,240,255,0.35)", borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2, overflow: "hidden" },
  backRow: { flexDirection: "row", alignItems: "center", gap: 2, marginBottom: 8, minHeight: 36 },
  back: { color: C.cyan, fontSize: 16 },
  count2: { color: C.red, fontSize: 26, fontVariant: ["tabular-nums"], marginTop: 6, fontWeight: "700" },
  fact: { flexDirection: "row", gap: 8, marginBottom: 6 },
  factLabel: { width: 78, color: "rgba(147,176,196,0.85)", fontSize: 12, paddingTop: 1 },
  factValue: { flex: 1, color: "rgba(255,255,255,0.92)", fontSize: 14 },
  desc: { color: C.dim, fontSize: 13, lineHeight: 19, marginTop: 6 },
  take: { borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(143,227,255,0.3)", borderRadius: 16, padding: 12, backgroundColor: "rgba(143,227,255,0.06)", marginTop: 12 },
  takeKicker: { color: C.warm, fontSize: 10, letterSpacing: 1.8, marginBottom: 4 },
  takeText: { color: "rgba(255,255,255,0.92)", fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: "row", gap: 8, marginTop: 14 },
  btn: { flex: 1, minHeight: 46, borderRadius: 14, borderWidth: 1, borderColor: "rgba(126,240,255,0.5)", flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", paddingHorizontal: 10 },
  btnFill: { backgroundColor: C.cyan, borderColor: C.cyan },
  btnRed: { borderColor: "rgba(143,227,255,0.4)" },
  btnText: { color: C.cyan, fontSize: 14, fontWeight: "600" },
});
