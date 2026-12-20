/**
 * Approximate positions of the Sun's planets from JPL's "Keplerian Elements for Approximate Positions of the
 * Major Planets" (E. M. Standish, Table 1, valid 1800-2050, J2000 ecliptic and equinox). Good to well under a
 * degree for the inner planets and a few arcminutes to ~1 degree for the outer ones: plenty for a not-to-scale
 * solar-system overview. Also the compressed (logarithmic) distance scale the globe uses to fit it all on screen.
 */

export type PlanetId = "mercury" | "venus" | "earth" | "mars" | "jupiter" | "saturn" | "uranus" | "neptune";

type Elements = {
  /** a (AU), e, I (deg), L (deg), long. perihelion (deg), long. ascending node (deg): value and rate per Julian century. */
  a: [number, number];
  e: [number, number];
  i: [number, number];
  L: [number, number];
  peri: [number, number];
  node: [number, number];
};

const ELEMENTS: Record<PlanetId, Elements> = {
  mercury: { a: [0.38709927, 0.00000037], e: [0.20563593, 0.00001906], i: [7.00497902, -0.00594749], L: [252.2503235, 149472.67411175], peri: [77.45779628, 0.16047689], node: [48.33076593, -0.12534081] },
  venus: { a: [0.72333566, 0.0000039], e: [0.00677672, -0.00004107], i: [3.39467605, -0.0007889], L: [181.9790995, 58517.81538729], peri: [131.60246718, 0.00268329], node: [76.67984255, -0.27769418] },
  // Earth-Moon barycentre.
  earth: { a: [1.00000261, 0.00000562], e: [0.01671123, -0.00004392], i: [-0.00001531, -0.01294668], L: [100.46457166, 35999.37244981], peri: [102.93768193, 0.32327364], node: [0, 0] },
  mars: { a: [1.52371034, 0.00001847], e: [0.0933941, 0.00007882], i: [1.84969142, -0.00813131], L: [-4.55343205, 19140.30268499], peri: [-23.94362959, 0.44441088], node: [49.55953891, -0.29257343] },
  jupiter: { a: [5.202887, -0.00011607], e: [0.04838624, -0.00013253], i: [1.30439695, -0.00183714], L: [34.39644051, 3034.74612775], peri: [14.72847983, 0.21252668], node: [100.47390909, 0.20469106] },
  saturn: { a: [9.53667594, -0.0012506], e: [0.05386179, -0.00050991], i: [2.48599187, 0.00193609], L: [49.95424423, 1222.49362201], peri: [92.59887831, -0.41897216], node: [113.66242448, -0.28867794] },
  uranus: { a: [19.18916464, -0.00196176], e: [0.04725744, -0.00004397], i: [0.77263783, -0.00242939], L: [313.23810451, 428.48202785], peri: [170.9542763, 0.40805281], node: [74.01692503, 0.04240589] },
  neptune: { a: [30.06992276, 0.00026291], e: [0.00859048, 0.00005105], i: [1.77004347, 0.00035372], L: [-55.12002969, 218.45945325], peri: [44.96476227, -0.32241464], node: [131.78422574, -0.00508664] },
};

export type PlanetInfo = {
  id: PlanetId;
  /** English name (UI translates it). */
  name: string;
  /** Mean radius in km. */
  radiusKm: number;
  /** Main and secondary colour (hex) for the simple procedural look. */
  color: string;
  color2: string;
  /** Band strength for the gas and ice giants (0 = plain). */
  bands: number;
};

export const PLANETS: PlanetInfo[] = [
  { id: "mercury", name: "Mercury", radiusKm: 2439.7, color: "#a39d97", color2: "#6f6a66", bands: 0 },
  { id: "venus", name: "Venus", radiusKm: 6051.8, color: "#e8d3a2", color2: "#cdb07a", bands: 0.15 },
  { id: "earth", name: "Earth", radiusKm: 6371.0, color: "#5aa0ff", color2: "#2f6fd0", bands: 0 },
  { id: "mars", name: "Mars", radiusKm: 3389.5, color: "#d0623a", color2: "#8f3a22", bands: 0 },
  { id: "jupiter", name: "Jupiter", radiusKm: 69911, color: "#d9b48c", color2: "#a8754c", bands: 1 },
  { id: "saturn", name: "Saturn", radiusKm: 58232, color: "#e6d2a0", color2: "#bfa06a", bands: 0.6 },
  { id: "uranus", name: "Uranus", radiusKm: 25362, color: "#a9e3ea", color2: "#86c6d2", bands: 0.15 },
  { id: "neptune", name: "Neptune", radiusKm: 24622, color: "#5a7fe6", color2: "#3c5bc0", bands: 0.3 },
];

export const SUN_RADIUS_KM = 695700;
export const EARTH_RADIUS_KM = 6371;
/** Mean obliquity of the ecliptic at J2000 (degrees). */
export const OBLIQUITY_DEG = 23.43928;
/** Saturn's north pole (J2000 equatorial, degrees): sets the ring tilt. */
export const SATURN_POLE = { ra: 40.589, dec: 83.537 };

const RAD = Math.PI / 180;
export type Vec3 = { x: number; y: number; z: number };

export function julianCenturies(ms: number): number {
  return (ms / 86400000 + 2440587.5 - 2451545.0) / 36525;
}

function solveKepler(M: number, e: number): number {
  let E = M + e * Math.sin(M);
  for (let k = 0; k < 8; k += 1) {
    const dE = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= dE;
    if (Math.abs(dE) < 1e-9) break;
  }
  return E;
}

function elementsAt(id: PlanetId, T: number) {
  const el = ELEMENTS[id];
  const v = (pair: [number, number]) => pair[0] + pair[1] * T;
  return { a: v(el.a), e: v(el.e), i: v(el.i) * RAD, L: v(el.L), peri: v(el.peri), node: v(el.node) };
}

/** Orbital-plane point (x', y') to J2000 ecliptic coordinates. */
function toEcliptic(xp: number, yp: number, w: number, node: number, inc: number): Vec3 {
  const cw = Math.cos(w);
  const sw = Math.sin(w);
  const cn = Math.cos(node);
  const sn = Math.sin(node);
  const ci = Math.cos(inc);
  const si = Math.sin(inc);
  return {
    x: (cw * cn - sw * sn * ci) * xp + (-sw * cn - cw * sn * ci) * yp,
    y: (cw * sn + sw * cn * ci) * xp + (-sw * sn + cw * cn * ci) * yp,
    z: sw * si * xp + cw * si * yp,
  };
}

/** Heliocentric position (AU, J2000 ecliptic) of a planet at a UTC timestamp. */
export function heliocentric(id: PlanetId, ms: number): Vec3 {
  const el = elementsAt(id, julianCenturies(ms));
  const w = (el.peri - el.node) * RAD;
  let M = ((el.L - el.peri) % 360) * RAD;
  if (M > Math.PI) M -= 2 * Math.PI;
  if (M < -Math.PI) M += 2 * Math.PI;
  const E = solveKepler(M, el.e);
  const xp = el.a * (Math.cos(E) - el.e);
  const yp = el.a * Math.sqrt(1 - el.e * el.e) * Math.sin(E);
  return toEcliptic(xp, yp, w, el.node * RAD, el.i);
}

/** The planet's current orbit as a closed loop of heliocentric points (AU, J2000 ecliptic). */
export function orbitPath(id: PlanetId, ms: number, steps = 128): Vec3[] {
  const el = elementsAt(id, julianCenturies(ms));
  const w = (el.peri - el.node) * RAD;
  const out: Vec3[] = [];
  for (let k = 0; k <= steps; k += 1) {
    const E = (k / steps) * Math.PI * 2;
    out.push(toEcliptic(el.a * (Math.cos(E) - el.e), el.a * Math.sqrt(1 - el.e * el.e) * Math.sin(E), w, el.node * RAD, el.i));
  }
  return out;
}

/** J2000 ecliptic to J2000 equatorial (x to the vernal equinox, z to the celestial north pole). */
export function eclipticToEquatorial(v: Vec3): Vec3 {
  const e = OBLIQUITY_DEG * RAD;
  const c = Math.cos(e);
  const s = Math.sin(e);
  return { x: v.x, y: c * v.y - s * v.z, z: s * v.y + c * v.z };
}

/** Greenwich mean sidereal time in degrees. */
export function gmstDegrees(ms: number): number {
  const n = ms / 86400000 + 2440587.5 - 2451545.0;
  return (((280.46061837 + 360.98564736629 * n) % 360) + 360) % 360;
}

/** Equatorial vector to Earth-fixed latitude/longitude (degrees) and length. */
export function equatorialToLatLon(v: Vec3, ms: number): { lat: number; lon: number; r: number } {
  const r = Math.hypot(v.x, v.y, v.z) || 1e-12;
  const ra = Math.atan2(v.y, v.x) / RAD;
  const lon = ((((ra - gmstDegrees(ms) + 180) % 360) + 360) % 360) - 180;
  return { lat: Math.asin(Math.max(-1, Math.min(1, v.z / r))) / RAD, lon, r };
}

/**
 * Compressed solar-system distance: a log scale around the Sun so Mercury and Neptune both fit on one screen.
 * Returns scene units (Earth radius = 1). NOT to scale: at true scale Neptune would sit ~700,000 Earth radii out.
 */
export const SOLAR_SCALE = { k: 60, a: 0.25 };
export function compressAu(rAu: number): number {
  return SOLAR_SCALE.k * Math.log(1 + Math.max(0, rAu) / SOLAR_SCALE.a);
}

export function compressVec(v: Vec3): Vec3 {
  const r = Math.hypot(v.x, v.y, v.z);
  if (r < 1e-12) return { x: 0, y: 0, z: 0 };
  const f = compressAu(r) / r;
  return { x: v.x * f, y: v.y * f, z: v.z * f };
}

/** Exaggerated display radius in Earth radii (square-root scale, Earth = 1). */
export function displayRadius(radiusKm: number): number {
  return Math.sqrt(radiusKm / EARTH_RADIUS_KM);
}

export type SolarSnapshot = {
  ms: number;
  /** Heliocentric ecliptic positions in AU. */
  helio: Record<PlanetId, Vec3>;
  /** Positions relative to Earth in compressed scene units, J2000 ecliptic axes. */
  scene: Record<PlanetId, Vec3>;
  /** The Sun relative to Earth in compressed units (ecliptic axes). */
  sun: Vec3;
};

export function solarSnapshot(ms: number): SolarSnapshot {
  const helio = {} as Record<PlanetId, Vec3>;
  const comp = {} as Record<PlanetId, Vec3>;
  for (const planet of PLANETS) {
    helio[planet.id] = heliocentric(planet.id, ms);
    comp[planet.id] = compressVec(helio[planet.id]);
  }
  const earth = comp.earth;
  const scene = {} as Record<PlanetId, Vec3>;
  for (const planet of PLANETS) {
    const c = comp[planet.id];
    scene[planet.id] = { x: c.x - earth.x, y: c.y - earth.y, z: c.z - earth.z };
  }
  return { ms, helio, scene, sun: { x: -earth.x, y: -earth.y, z: -earth.z } };
}

const AU_KM = 149_597_870.7;
const C_KMS = 299_792.458;

export interface MarsTelemetry {
  distanceAu: number;
  distanceKm: number;
  lightTimeSec: number;
  lightTimeLabel: string;
  nextWindowIso: string;
  daysToWindow: number;
  phaseAngleDeg: number;
}

export interface MoonTelemetry {
  distanceKm: number;
  lightTimeSec: number;
  lightTimeLabel: string;
}

export interface SolarBodyMilestone {
  label: string;
  detail: string;
  unconfirmed?: boolean;
}

export interface SolarBodyCard {
  id: "mars" | "moon";
  title: string;
  subtitle: string;
  program: string;
  milestones: SolarBodyMilestone[];
}

export function formatLightTime(sec: number): string {
  const s = Math.max(0, sec);
  if (s < 60) return `${s.toFixed(2)}s`;
  const m = Math.floor(s / 60);
  const rem = Math.round(s % 60);
  return `${m}m ${String(rem).padStart(2, "0")}s`;
}

/** Real-time Earth-Mars distance, one-way light delay, and next Hohmann transfer window (~44.3 deg lead). */
export function earthMarsTelemetry(ms = Date.now()): MarsTelemetry {
  const e = heliocentric("earth", ms);
  const m = heliocentric("mars", ms);
  const distanceAu = Math.hypot(m.x - e.x, m.y - e.y, m.z - e.z);
  const distanceKm = distanceAu * AU_KM;
  const lightTimeSec = distanceKm / C_KMS;

  const angleAt = (t: number) => {
    const pe = heliocentric("earth", t);
    const pm = heliocentric("mars", t);
    const ae = Math.atan2(pe.y, pe.x) * (180 / Math.PI);
    const am = Math.atan2(pm.y, pm.x) * (180 / Math.PI);
    return (((am - ae) % 360) + 360) % 360;
  };

  const targetPhase = 44.3;
  const phaseAngleDeg = angleAt(ms);
  const dayMs = 86_400_000;
  let bestDay = 0;
  let prevDiff = ((angleAt(ms) - targetPhase + 540) % 360) - 180;
  for (let d = 1; d <= 800; d += 1) {
    const diff = ((angleAt(ms + d * dayMs) - targetPhase + 540) % 360) - 180;
    // Mars moves slower than Earth, so phase angle decreases across 44.3 deg
    if (prevDiff >= 0 && diff <= 0 && Math.abs(prevDiff - diff) < 40) {
      bestDay = d;
      break;
    }
    prevDiff = diff;
  }
  const nextWindowIso = new Date(ms + bestDay * dayMs).toISOString().slice(0, 10);

  return {
    distanceAu,
    distanceKm,
    lightTimeSec,
    lightTimeLabel: formatLightTime(lightTimeSec),
    nextWindowIso,
    daysToWindow: bestDay,
    phaseAngleDeg,
  };
}

/** Approximate live Earth-Moon distance (anomalistic cycle) and light-time delay. */
export function earthMoonTelemetry(ms = Date.now()): MoonTelemetry {
  // Reference perigee J2000-anchored anomalistic month = 27.55455 days
  const refPerigee = Date.UTC(2026, 11, 24, 0, 0, 0);
  const anomMonthMs = 27.55455 * 86_400_000;
  const phase = ((ms - refPerigee) / anomMonthMs) * Math.PI * 2;
  const distanceKm = Math.round(384_400 - 21_000 * Math.cos(phase));
  const lightTimeSec = distanceKm / C_KMS;
  return {
    distanceKm,
    lightTimeSec,
    lightTimeLabel: formatLightTime(lightTimeSec),
  };
}

export const SOLAR_BODY_CARDS: Record<"mars" | "moon", SolarBodyCard> = {
  mars: {
    id: "mars",
    title: "Mars",
    subtitle: "Hohmann Transfer · Earth → Mars",
    program: "Starship Mars Architecture",
    milestones: [
      { label: "Orbital refueling demo", detail: "Ship-to-ship cryogenic propellant transfer in LEO (prerequisite for deep space)." },
      { label: "First uncrewed Mars transit", detail: "Targeted for an upcoming 26-month Earth–Mars transfer window.", unconfirmed: true },
      { label: "Crewed Mars landing", detail: "Follow-on synodic window after successful uncrewed landings.", unconfirmed: true },
    ],
  },
  moon: {
    id: "moon",
    title: "The Moon",
    subtitle: "Translunar Trajectory · Artemis HLS",
    program: "NASA Artemis · Starship HLS",
    milestones: [
      { label: "Starship HLS contract", detail: "Selected by NASA as the Human Landing System for Artemis III & IV." },
      { label: "Uncrewed lunar landing demo", detail: "Required prior to crewed lunar surface operations." },
      { label: "Artemis III crewed landing", detail: "South Pole lunar landing with Orion rendezvous in NRHO (schedule subject to updates).", unconfirmed: true },
    ],
  },
};
