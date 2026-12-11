import { LAUNCH_BASES, basesByRegion, findBase, type CadenceTier } from "@starglobe/data";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { setSelectedBase } from "./globe/globe-prefs";
import { C, Glass, Icon, tap } from "./ui";

const TIER: Record<CadenceTier, { color: string; label: string }> = {
  major: { color: "#ffc857", label: "High cadence hub" },
  medium: { color: "#7ef0ff", label: "Regular launches" },
  small: { color: "#b9d3ff", label: "Small / emerging" },
};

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
              <Text style={s.kicker}>ORBITAL LAUNCH BASES</Text>
              <Text style={s.title}>{LAUNCH_BASES.length} sites worldwide</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close the base list" onPress={() => { tap("light"); setBrowsing(false); }} style={s.close} hitSlop={8}>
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
            <Icon name="location" size={16} color="#ffc857" />
            <Text style={s.pillText}>{LAUNCH_BASES.length} launch bases · Browse all</Text>
          </Glass>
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
            <Text style={[s.kicker, { color: tier.color }]}>{tier.label.toUpperCase()}</Text>
            <Text style={s.title}>{base.name}</Text>
            <Text style={s.country}>{base.country}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close base info" onPress={() => { tap("light"); setSelectedBase(null); }} style={s.close} hitSlop={8}>
            <Icon name="close" size={24} color="#fff" />
          </Pressable>
        </View>
        <View style={s.facts}>
          <Fact label="Launch company / entity" value={base.entities} />
          <Fact label="Launches per year" value={base.launchesPerYear} accent={tier.color} />
          <Fact label="Rockets" value={base.vehicles} />
        </View>
        <Text style={s.notes}>{base.notes}</Text>
        <Pressable accessibilityRole="button" onPress={() => { tap("light"); setBrowsing(true); }} style={s.browse}>
          <Icon name="list" size={16} color={C.cyan} />
          <Text style={s.browseText}>Browse all bases</Text>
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
  region: { color: "#ffc857", fontSize: 11, fontWeight: "800", letterSpacing: 1.6, marginBottom: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, paddingHorizontal: 6, borderRadius: 12, minHeight: 44 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  rowName: { color: "#fff", fontSize: 14, fontWeight: "600" },
  rowMeta: { color: "#93b0c4", fontSize: 12, marginTop: 1 },
  pillWrap: { position: "absolute", left: 0, right: 0, alignItems: "center", zIndex: 68 },
  pill: { flexDirection: "row", alignItems: "center", gap: 8, height: 44, paddingHorizontal: 18, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(255,200,87,0.55)", overflow: "hidden" },
  pillText: { color: "#ffe3a3", fontSize: 14, fontWeight: "700" },
});
