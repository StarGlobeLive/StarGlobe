import { t } from "@starglobe/data";
/* eslint-disable @typescript-eslint/no-require-imports */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

// Native niceties (haptics, blur, icons) are loaded defensively: if one is missing the app still works.
type HapticsModule = { impactAsync: (style: unknown) => Promise<void>; selectionAsync: () => Promise<void>; ImpactFeedbackStyle: { Light: unknown; Medium: unknown; Heavy?: unknown } };
let haptics: HapticsModule | null | undefined;
function loadHaptics() {
  if (haptics === undefined) {
    try {
      haptics = require("expo-haptics") as HapticsModule;
    } catch {
      haptics = null;
    }
  }
  return haptics;
}

/** Light tap feedback. Never throws. */
export function tap(kind: "light" | "select" | "medium" | "heavy" = "light") {
  try {
    const h = loadHaptics();
    if (!h) return;
    if (kind === "select") h.selectionAsync().catch(() => undefined);
    else {
      const style = kind === "heavy" ? h.ImpactFeedbackStyle.Heavy ?? h.ImpactFeedbackStyle.Medium : kind === "medium" ? h.ImpactFeedbackStyle.Medium : h.ImpactFeedbackStyle.Light;
      h.impactAsync(style).catch(() => undefined);
    }
  } catch {
    // ignore
  }
}

type BlurModule = { BlurView: (props: { intensity?: number; tint?: string; style?: StyleProp<ViewStyle>; children?: ReactNode }) => ReactNode };
let blur: BlurModule | null | undefined;
function loadBlur() {
  if (blur === undefined) {
    try {
      blur = require("expo-blur") as BlurModule;
    } catch {
      blur = null;
    }
  }
  return blur;
}

/** Frosted glass background (iOS blur when available, translucent fill otherwise). */
export function Glass({ style, intensity = 45, children }: { style?: StyleProp<ViewStyle>; intensity?: number; children?: ReactNode }) {
  const mod = Platform.OS === "ios" ? loadBlur() : null;
  if (mod) {
    const Blur = mod.BlurView;
    return (
      <View style={[{ overflow: "hidden" }, style]}>
        <Blur intensity={intensity} tint="dark" style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(7,13,26,0.55)" }]} />
        {children}
      </View>
    );
  }
  return <View style={[{ overflow: "hidden", backgroundColor: "rgba(6,12,22,0.9)" }, style]}>{children}</View>;
}

type IconModule = { Ionicons: (props: { name: string; size?: number; color?: string }) => ReactNode };
// Import only the Ionicons set (not the whole package) so just one icon font is bundled.
let icons: IconModule | null | undefined;
function loadIcons() {
  if (icons === undefined) {
    try {
      const mod = require("@expo/vector-icons/Ionicons") as { default?: IconModule["Ionicons"] } & IconModule["Ionicons"];
      icons = { Ionicons: (mod.default ?? mod) as IconModule["Ionicons"] };
    } catch {
      icons = null;
    }
  }
  return icons;
}

export type IconName = string;

/** SF-style Ionicons glyph; falls back to a dot if the icon font is unavailable. */
export function Icon({ name, size = 22, color = "#fff" }: { name: IconName; size?: number; color?: string }) {
  const mod = loadIcons();
  if (!mod) return <View style={{ width: size * 0.4, height: size * 0.4, borderRadius: size, backgroundColor: color }} />;
  const I = mod.Ionicons;
  return <I name={name} size={size} color={color} />;
}

export const C = {
  cyan: "#8fe3ff",
  /** Live signal only (countdowns, failures). */
  red: "#ff4457",
  redSoft: "#ff6b84",
  /** Warm secondary for highlights (Starship, firsts). */
  warm: "#ffc78a",
  navy: "#070e1b",
  text: "#ffffff",
  dim: "#93b0c4",
  faint: "#6e8796",
  line: "rgba(143,227,255,0.14)",
  fill: "rgba(255,255,255,0.06)",
  fillStrong: "rgba(255,255,255,0.1)",
  green: "#5ee6a0",
  amber: "#ffc65a",
} as const;

export const T = StyleSheet.create({
  largeTitle: { color: C.text, fontSize: 28, fontWeight: "700", letterSpacing: 0.3 },
  title: { color: C.text, fontSize: 20, fontWeight: "700" },
  headline: { color: C.text, fontSize: 16, fontWeight: "600" },
  body: { color: "rgba(255,255,255,0.9)", fontSize: 15, lineHeight: 21 },
  sub: { color: C.dim, fontSize: 13, lineHeight: 18 },
  caption: { color: C.faint, fontSize: 11, lineHeight: 15 },
  section: { color: C.dim, fontSize: 12, fontWeight: "600", letterSpacing: 0.6, textTransform: "uppercase", marginTop: 18, marginBottom: 6, marginLeft: 6 },
});

/** Section header in the iOS grouped-list style. */
export function SectionLabel({ children, red }: { children: ReactNode; red?: boolean }) {
  return <Text style={[T.section, red && { color: C.warm }]}>{children}</Text>;
}

/** Inset grouped container with hairline separators between children. */
export function Group({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const items = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean) as ReactNode[];
  return (
    <View style={[g.group, style]}>
      {items.map((child, index) => (
        <View key={index}>
          {index > 0 ? <View style={g.sep} /> : null}
          {child}
        </View>
      ))}
    </View>
  );
}

/** Tappable list row with title, subtitle, optional trailing text and a chevron. */
export function Row({
  title,
  subtitle,
  trailing,
  leading,
  onPress,
  titleColor,
  chevron = true,
}: {
  title: string;
  subtitle?: string | null;
  trailing?: ReactNode;
  leading?: ReactNode;
  onPress?: () => void;
  titleColor?: string;
  chevron?: boolean;
}) {
  return (
    <Pressable
      onPress={() => {
        tap("light");
        onPress?.();
      }}
      disabled={!onPress}
      style={({ pressed }) => [g.row, pressed && { backgroundColor: C.fillStrong }]}
    >
      {leading}
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={[g.rowTitle, titleColor ? { color: titleColor } : null]}>
          {title}
        </Text>
        {subtitle ? (
          <Text numberOfLines={2} style={g.rowSub}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing}
      {onPress && chevron ? <Icon name="chevron-forward" size={16} color="rgba(147,176,196,0.7)" /> : null}
    </Pressable>
  );
}

/** iOS-style segmented control with a sliding thumb. */
export function Segmented<T extends string>({ options, value, onChange }: { options: { id: T; label: string }[]; value: T; onChange: (id: T) => void }) {
  const index = Math.max(0, options.findIndex((option) => option.id === value));
  const x = useRef(new Animated.Value(index)).current;
  const [w, setW] = useState(0);
  useEffect(() => {
    Animated.timing(x, { toValue: index, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [index, x]);
  const thumb = w > 0 ? (w - 4) / options.length : 0;
  return (
    <View style={g.seg} onLayout={(event) => setW(event.nativeEvent.layout.width)}>
      {thumb > 0 ? <Animated.View pointerEvents="none" style={[g.segThumb, { width: thumb, transform: [{ translateX: Animated.multiply(x, thumb) }] }]} /> : null}
      {options.map((option) => (
        <Pressable
          key={option.id}
          onPress={() => {
            if (option.id !== value) tap("select");
            onChange(option.id);
          }}
          style={g.segItem}
          hitSlop={{ top: 6, bottom: 6 }}
        >
          <Text numberOfLines={1} style={[g.segText, option.id === value && { color: C.text, fontWeight: "700" }]}>
            {t(option.label)}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Fades and slides new content in (push-style screen change) using the Animated API only. */
export function Push({ id, children, style }: { id: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [id, v]);
  return (
    <Animated.View style={[{ opacity: v, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) }] }, style]}>{children}</Animated.View>
  );
}

const g = StyleSheet.create({
  group: { backgroundColor: C.fill, borderRadius: 14, overflow: "hidden", borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: "rgba(126,240,255,0.16)", marginLeft: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 11, minHeight: 48 },
  rowTitle: { color: C.text, fontSize: 16 },
  rowSub: { color: C.dim, fontSize: 13, marginTop: 2 },
  seg: { flexDirection: "row", backgroundColor: "rgba(255,255,255,0.08)", borderRadius: 10, padding: 2, marginBottom: 10 },
  segThumb: { position: "absolute", top: 2, bottom: 2, left: 2, borderRadius: 8, backgroundColor: "rgba(126,240,255,0.22)" },
  segItem: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 7, zIndex: 1 },
  segText: { color: C.dim, fontSize: 13 },
});
