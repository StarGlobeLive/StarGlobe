import { LAUNCH_BASES, basesByRegion, findBase, type CadenceTier, t } from "@starglobe/data";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { setSelectedBase } from "./globe/globe-prefs";
import { C, Glass, Icon, tap } from "./ui";

const TIER: Record<CadenceTier, { color: string; label: string }> = {
  major: { color: "#ff3b5c", label: "Major launch hub" },
  medium: { color: "#22e58b", label: "Active launch base" },
  small: { color: "#10d876", label: "Small / emerging base" },
};

/** Red = major hubs, green = active & emerging bases (matches the pinging beacons on the globe). */
function Legend({ center }: { center?: boolean }) {
  return (
    <View style={[s.legend, center && { justifyContent: "center" }]}>
      <View style={[s.legendDot, { backgroundColor: TIER.major.color, shadowColor: TIER.major.color }]} />
      <Text style={s.legendText}>{t("Major hubs")}</Text>
      <Text style={s.legendText}>·</Text>
      <View style={[s.legendDot, { backgroundColor: TIER.medium.color, shadowColor: TIER.medium.color }]} />
      <Text style={s.legendText}>{t("Active & emerging bases")}</Text>
    </View>
  );
}

/**
 * Launch Bases mode bottom card: the selected base (name, country, operators, cadence, rockets) with a close
 * button, and a "Browse all bases" list grouped by region. With nothing selected it is a compact browse pill.
 */
export function BaseCard({ baseId, bottom, maxListHeight }: { baseId: string | null; bottom: number; maxListHeight: number }) {
  const base = findBase(baseId);
  const [browsing, setBrowsing] = useState(false);
  const groups = useMemo(() => basesByRegion(), []);
  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    enter.setValue(0);
    Animated.timing(enter, { toValue: 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [baseId, browsing, enter]);
  const style = { opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] };

  if (browsing) {
    return (
      <Animated.View style={[s.wrap, { bottom }, style]}>
        <Glass style={s.card} intensity={70}>
          <View style={s.head}>
            <View style={{ flex: 1 }}>
              <Text style={s.kicker}>{t("ORBITAL LAUNCH BASES")}</Text>
              <Text style={s.title}>{LAUNCH_BASES.length} sites worldwide</Text>
              <Legend />
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={t("Close the base list")} onPress={() => { tap("light"); setBrowsing(false); }} style={s.close} hitSlop={8}>
              <Icon name="close" size={24} color="#fff" />
            </Pressable>
          </View>
          <ScrollView style={{ maxHeight: maxListHeight, marginTop: 8 }} showsVerticalScrollIndicator={false}>
            {groups.map((group) => (
              <View key={group.region} style={{ marginBottom: 10 }}>
                <Text style={s.region}>{group.region.toUpperCase()}</Text>
                {group.bases.map((item) => (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    onPress={() => {
                      tap("select");
                      setSelectedBase(item.id);
                      setBrowsing(false);
                    }}
                    style={[s.row, item.id === baseId && { backgroundColor: "rgba(255,255,255,0.08)" }]}
                  >
                    <View style={[s.dot, { backgroundColor: TIER[item.cadenceTier].color }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.rowName} numberOfLines={1}>{item.name}</Text>
                      <Text style={s.rowMeta} numberOfLines={1}>{item.country} · {item.launchesPerYear}</Text>
                    </View>
                    <Icon name="chevron-forward" size={16} color="rgba(185,211,226,0.6)" />
                  </Pressable>
                ))}
              </View>
            ))}
          </ScrollView>
        </Glass>
      </Animated.View>
    );
  }

  if (!base) {
    return (
      <Animated.View style={[s.pillWrap, { bottom }, style]} pointerEvents="box-none">
        <Pressable accessibilityRole="button" onPress={() => { tap("light"); setBrowsing(true); }}>
          <Glass style={s.pill} intensity={60}>
            <Icon name="location" size={16} color={TIER.major.color} />
            <Text style={s.pillText}>{LAUNCH_BASES.length} launch bases · Browse all</Text>
          </Glass>
          <View style={s.legendBar}>
            <Legend center />
          </View>
        </Pressable>
      </Animated.View>
    );
  }

  const tier = TIER[base.cadenceTier];
  return (
    <Animated.View style={[s.wrap, { bottom }, style]}>
      <Glass style={[s.card, { borderColor: tier.color + "88" }]} intensity={70}>
        <View style={s.head}>
          <View style={{ flex: 1 }}>
            <Text style={[s.kicker, { color: tier.color }]}>{t(tier.label).toUpperCase()}</Text>
            <Text style={s.title}>{base.name}</Text>
            <Text style={s.country}>{base.country}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t("Close base info")} onPress={() => { tap("light"); setSelectedBase(null); }} style={s.close} hitSlop={8}>
            <Icon name="close" size={24} color="#fff" />
          </Pressable>
        </View>
        <ScrollView style={{ maxHeight: maxListHeight }} showsVerticalScrollIndicator={false}>
          <View style={s.facts}>
            <Fact label={t("Launch company / entity")} value={base.entities} />
            <Fact label={t("Launches per year")} value={base.launchesPerYear} accent={tier.color} />
            <Fact label={t("Rockets")} value={base.vehicles} />
            <Fact label={t("Founded")} value={base.founded} />
            <Fact label={t("First orbital launch")} value={base.firstOrbital} />
            <Fact label={t("Notable pads")} value={base.notablePads} />
          </View>
          <Text style={s.notes}>{base.notes}</Text>
          {base.anecdote ? (
            <View style={[s.lore, { borderColor: tier.color + "66" }]}>
              <Text style={[s.loreHead, { color: tier.color }]}>{t("✦ DID YOU KNOW")}</Text>
              <Text style={s.loreText}>{base.anecdote}</Text>
            </View>
          ) : null}
        </ScrollView>
        <Pressable accessibilityRole="button" onPress={() => { tap("light"); setBrowsing(true); }} style={s.browse}>
          <Icon name="list" size={16} color={C.cyan} />
          <Text style={s.browseText}>{t("Browse all bases")}</Text>
        </Pressable>
      </Glass>
    </Animated.View>
  );
}

function Fact({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <View style={s.fact}>
      <Text style={s.factLabel}>{label.toUpperCase()}</Text>
      <Text style={[s.factValue, accent ? { color: accent } : null]}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { position: "absolute", left: 10, right: 10, zIndex: 68, alignItems: "center" },
  card: { width: "100%", maxWidth: 520, borderRadius: 26, padding: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(126,240,255,0.35)" },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  kicker: { color: "#93b0c4", fontSize: 11, fontWeight: "800", letterSpacing: 1.6 },
  title: { color: "#fff", fontSize: 19, fontWeight: "700", marginTop: 3 },
  country: { color: "#93b0c4", fontSize: 13, marginTop: 2 },
  close: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.16)" },
  facts: { marginTop: 10, gap: 8 },
  fact: {},
  factLabel: { color: "#6e8796", fontSize: 10, fontWeight: "700", letterSpacing: 1.2 },
  factValue: { color: "#e3eef5", fontSize: 14, marginTop: 1 },
  notes: { color: "#93b0c4", fontSize: 12.5, marginTop: 10, fontStyle: "italic" },
  browse: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 12, height: 42, borderRadius: 14, borderWidth: 1, borderColor: "rgba(126,240,255,0.45)" },
  browseText: { color: C.cyan, fontSize: 14, fontWeight: "600" },
  lore: { marginTop: 12, padding: 12, borderRadius: 16, borderWidth: 1, backgroundColor: "rgba(255,255,255,0.05)" },
  loreHead: { fontSize: 11, fontWeight: "800", letterSpacing: 1.6 },
  loreText: { color: "#e3eef5", fontSize: 14, lineHeight: 20, marginTop: 6 },
  legend: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6, flexWrap: "wrap" },
  legendDot: { width: 10, height: 10, borderRadius: 5, shadowOpacity: 0.9, shadowRadius: 5, shadowOffset: { width: 0, height: 0 } },
  legendBar: { alignSelf: "center", marginTop: 6, paddingHorizontal: 12, paddingBottom: 5, borderRadius: 12, backgroundColor: "rgba(4,10,20,0.6)" },
  legendText: { color: "#c9dbe6", fontSize: 12, fontWeight: "600" },
  region: { color: "#ff6b84", fontSize: 11, fontWeight: "800", letterSpacing: 1.6, marginBottom: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, paddingHorizontal: 6, borderRadius: 12, minHeight: 44 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  rowName: { color: "#fff", fontSize: 14, fontWeight: "600" },
  rowMeta: { color: "#93b0c4", fontSize: 12, marginTop: 1 },
  pillWrap: { position: "absolute", left: 0, right: 0, alignItems: "center", zIndex: 68 },
  pill: { flexDirection: "row", alignItems: "center", gap: 8, height: 44, paddingHorizontal: 18, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(255,59,92,0.6)", overflow: "hidden" },
  pillText: { color: "#ffd6dd", fontSize: 14, fontWeight: "700" },
});
