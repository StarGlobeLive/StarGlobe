/** Globe display preferences shared by the 3D scene, the labels and the HUD (no React state needed in the scene). */
export type GlobeMode = "realistic" | "holographic" | "bases";

export interface GlobePrefs {
  mode: GlobeMode;
  grid: boolean;
  /** Launch base selected in Launch Bases mode (id from LAUNCH_BASES), or null. */
  base: string | null;
}

let prefs: GlobePrefs = { mode: "realistic", grid: true, base: null };
const listeners = new Set<() => void>();

export function getGlobePrefs(): GlobePrefs {
  return prefs;
}

export function subscribeGlobePrefs(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function update(next: Partial<GlobePrefs>) {
  prefs = { ...prefs, ...next };
  listeners.forEach((listener) => listener());
}

export function setGlobeMode(mode: GlobeMode) {
  if (prefs.mode !== mode) update({ mode });
}

export function setSelectedBase(id: string | null) {
  if (prefs.base !== id) update({ base: id });
}

export function setGridLayer(on: boolean) {
  if (prefs.grid !== on) update({ grid: on });
}

/** Screen positions of launch-base markers (CSS px / RN points), refreshed by the scene for tap hit-testing. */
export const baseScreen = new Map<string, { x: number; y: number; on: boolean }>();

/** The nearest visible base marker within `radius` px of a tap, or null. */
export function hitBase(x: number, y: number, radius = 26): string | null {
  if (prefs.mode !== "bases") return null;
  let best: string | null = null;
  let bestD = radius;
  baseScreen.forEach((point, id) => {
    if (!point.on) return;
    const d = Math.hypot(point.x - x, point.y - y);
    if (d < bestD) {
      bestD = d;
      best = id;
    }
  });
  return best;
}

/** Tappable orbiting objects on the globe (illustrative tracks). */
export type OrbitPick = "starlink" | "iss";

let orbitPick: OrbitPick | null = null;
const orbitListeners = new Set<() => void>();

export function getOrbitPick() {
  return orbitPick;
}

export function subscribeOrbitPick(listener: () => void) {
  orbitListeners.add(listener);
  return () => {
    orbitListeners.delete(listener);
  };
}

export function setOrbitPick(id: OrbitPick | null) {
  if (orbitPick === id) return;
  orbitPick = id;
  orbitListeners.forEach((listener) => listener());
}

/** Screen positions of the visible ISS dot and Starlink train dots, refreshed by the scene. */
export const orbitScreen = new Map<OrbitPick, { x: number; y: number }[]>();

/** The ISS or Starlink train if a tap lands within `radius` px of one of its visible dots. */
export function hitOrbit(x: number, y: number, radius = 34): OrbitPick | null {
  let best: OrbitPick | null = null;
  let bestD = radius;
  orbitScreen.forEach((points, id) => {
    for (const point of points) {
      const d = Math.hypot(point.x - x, point.y - y);
      if (d < bestD) {
        bestD = d;
        best = id;
      }
    }
  });
  return best;
}

/** The user's sky-planner spot ("Can I see it?"), drawn on the globe as a small green marker. */
export const observerPoint = { on: false, lat: 0, lon: 0 };
export function setObserver(lat: number, lon: number) {
  observerPoint.on = true;
  observerPoint.lat = lat;
  observerPoint.lon = lon;
}
export function clearObserver() {
  observerPoint.on = false;
}

export type Spin = {
  yaw: number;
  pitch: number;
  dist: number;
  dragging: boolean;
  hold: boolean;
  holdUntil: number;
  lastTouch: number;
  baseDist: number;
  ready: boolean;
  /** Fling velocity after a swipe (radians per second); the Rig glides it to a stop. */
  vYaw: number;
  vPitch: number;
  /** Widest zoom (solar-system view), set by the camera rig; gestures clamp to it. */
  maxDist?: number;
};

/** Device memory in GB where known (the app sets __starglobeMemGB from expo-device; Chromium reports deviceMemory). */
function memGB(): number | undefined {
  return (globalThis as { __starglobeMemGB?: number }).__starglobeMemGB ?? (typeof navigator !== "undefined" ? (navigator as { deviceMemory?: number }).deviceMemory : undefined);
}

/** Low-memory devices skip the optional extras (live clouds, terrain, pad models) and use lighter effects. */
export function isLite() {
  const mem = memGB();
  return mem !== undefined && mem < 3.2;
}

/** Tappable solar-system destinations when zoomed out past Earth. */
export type SolarPick = "mars" | "moon";

let solarPick: SolarPick | null = null;
const solarPickListeners = new Set<() => void>();

export function getSolarPick(): SolarPick | null {
  return solarPick;
}

export function subscribeSolarPick(listener: () => void) {
  solarPickListeners.add(listener);
  return () => {
    solarPickListeners.delete(listener);
  };
}

export function setSolarPick(id: SolarPick | null) {
  if (solarPick === id) return;
  solarPick = id;
  solarPickListeners.forEach((listener) => listener());
}

/** Screen positions of Mars & Moon in solar-system view, refreshed by SolarSystem each frame. */
export const solarScreen = new Map<SolarPick, { x: number; y: number }>();

/** Hit-test Mars or Moon in solar-system view within `radius` px. */
export function hitSolar(x: number, y: number, radius = 42): SolarPick | null {
  let best: SolarPick | null = null;
  let bestD = radius;
  solarScreen.forEach((pt, id) => {
    const d = Math.hypot(pt.x - x, pt.y - y);
    if (d < bestD) {
      bestD = d;
      best = id;
    }
  });
  return best;
}
