import AsyncStorage from "@react-native-async-storage/async-storage";
import { DEFAULT_SKY_PREFS, normalizeSkyPrefs, type SkyAlertPrefs } from "@starglobe/data";

/** Starlink-train / ISS pass alert preferences + viewing city, shared by the orbit card, Alerts and the Starship tab. Local only. */
const KEY = "starglobe.sky-alerts.v1";
let prefs: SkyAlertPrefs = DEFAULT_SKY_PREFS;
let loaded = false;
let touched = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function getSkyPrefs() {
  return prefs;
}

export function subscribeSkyPrefs(listener: () => void) {
  listeners.add(listener);
  if (!loaded) {
    loaded = true;
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (raw && !touched) {
          prefs = normalizeSkyPrefs(JSON.parse(raw));
          emit();
        }
      })
      .catch(() => undefined);
  }
  return () => {
    listeners.delete(listener);
  };
}

export function setSkyPrefs(next: Partial<SkyAlertPrefs>) {
  prefs = normalizeSkyPrefs({ ...prefs, ...next });
  loaded = true;
  touched = true;
  emit();
  AsyncStorage.setItem(KEY, JSON.stringify(prefs)).catch(() => undefined);
}
