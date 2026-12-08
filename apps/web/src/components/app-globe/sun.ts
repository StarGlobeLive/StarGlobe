import * as THREE from "three";
import { latLonToVec } from "./math";

const RAD = Math.PI / 180;
const norm360 = (value: number) => ((value % 360) + 360) % 360;
const norm180 = (value: number) => norm360(value + 180) - 180;

function daysSinceJ2000(ms: number) {
  return ms / 86400000 + 2440587.5 - 2451545.0;
}

function gmstDeg(n: number) {
  return norm360(280.46061837 + 360.98564736629 * n);
}

/** Subsolar point (declination + right ascension incl. equation of time) for a UTC timestamp. */
export function subsolarPoint(ms: number) {
  const n = daysSinceJ2000(ms);
  const L = norm360(280.46 + 0.9856474 * n);
  const g = norm360(357.528 + 0.9856003 * n) * RAD;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const eps = (23.439 - 0.0000004 * n) * RAD;
  const dec = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda)) / RAD;
  return { lat: dec / RAD, lon: norm180(ra - gmstDeg(n)) };
}

/** Low precision sub-lunar point (good to ~0.3 degrees). */
export function sublunarPoint(ms: number) {
  const n = daysSinceJ2000(ms);
  const Lp = norm360(218.316 + 13.176396 * n);
  const Mp = norm360(134.963 + 13.064993 * n) * RAD;
  const F = norm360(93.272 + 13.22935 * n) * RAD;
  const lambda = (Lp + 6.289 * Math.sin(Mp)) * RAD;
  const beta = 5.128 * Math.sin(F) * RAD;
  const eps = 23.439 * RAD;
  const x = Math.cos(beta) * Math.cos(lambda);
  const y = Math.cos(beta) * Math.sin(lambda) * Math.cos(eps) - Math.sin(beta) * Math.sin(eps);
  const z = Math.cos(beta) * Math.sin(lambda) * Math.sin(eps) + Math.sin(beta) * Math.cos(eps);
  return { lat: Math.asin(z) / RAD, lon: norm180(Math.atan2(y, x) / RAD - gmstDeg(n)) };
}

// Live, shared unit vectors in the geo-fixed (Earth) frame. Updated in place.
export const sunDir = new THREE.Vector3(0, 0, 1);
export const moonDir = new THREE.Vector3(1, 0, 0);
export const sunState = { lat: 0, lon: 0 };

export function updateSun(ms: number) {
  const sun = subsolarPoint(ms);
  const sv = latLonToVec(sun.lat, sun.lon, 1);
  sunDir.set(sv.x, sv.y, sv.z);
  sunState.lat = sun.lat;
  sunState.lon = sun.lon;
  const moon = sublunarPoint(ms);
  const mv = latLonToVec(moon.lat, moon.lon, 1);
  moonDir.set(mv.x, mv.y, mv.z);
}
updateSun(Date.now());
