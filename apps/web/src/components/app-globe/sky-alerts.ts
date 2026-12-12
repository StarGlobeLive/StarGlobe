"use client";

import { DEFAULT_SKY_PREFS, normalizeSkyPrefs, type SkyAlertPrefs } from "@starglobe/data";

/** Starlink-train / ISS pass alert preferences + viewing city (web: localStorage). Mirrors apps/mobile/src/sky-alerts.ts. */
const KEY = "starglobe.sky-alerts.v1";
let prefs: SkyAlertPrefs = DEFAULT_SKY_PREFS;
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function getSkyPrefs() {
  return prefs;
}

export function getServerSkyPrefs() {
  return DEFAULT_SKY_PREFS;
}

export function subscribeSkyPrefs(listener: () => void) {
  listeners.add(listener);
  if (!loaded && typeof window !== "undefined") {
    loaded = true;
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw) {
        prefs = normalizeSkyPrefs(JSON.parse(raw));
        queueMicrotask(emit);
      }
    } catch {
      // Private mode or corrupted value: keep defaults.
    }
  }
  return () => {
    listeners.delete(listener);
  };
}

export function setSkyPrefs(next: Partial<SkyAlertPrefs>) {
  prefs = normalizeSkyPrefs({ ...prefs, ...next });
  loaded = true;
  emit();
  try {
    window.localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}
