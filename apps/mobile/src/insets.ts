import { Platform, StatusBar } from "react-native";

export type Insets = { top: number; bottom: number };

let cached: Insets | null = null;

/** Safe-area insets without a provider; falls back to Dynamic Island sized defaults. */
export function getInsets(): Insets {
  if (cached) return cached;
  let top = Platform.OS === "ios" ? 59 : (StatusBar.currentHeight ?? 28);
  let bottom = Platform.OS === "ios" ? 34 : 0;
  try {
    const metrics = (require("react-native-safe-area-context") as typeof import("react-native-safe-area-context")).initialWindowMetrics;
    if (metrics?.insets) {
      top = metrics.insets.top || top;
      bottom = metrics.insets.bottom;
    }
  } catch {
    // keep the defaults
  }
  cached = { top, bottom };
  return cached;
}
