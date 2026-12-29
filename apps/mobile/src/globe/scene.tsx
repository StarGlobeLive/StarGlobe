import {
  approximateTrajectory,
  boosterProgress,
  currentReadiness,
  clusterSites,
  replayProfileFor,
  liveMilestones,
  LAUNCH_BASES,
  sampleReplay,
  autoCameraShot,
  plasmaIntensity,
  shortSiteName,
  simRate,
  trackPointAt,
  vehicleHue,
  type LaunchSummary,
  type TrackPoint,
} from "@starglobe/data";
import { publishReplay, replayClock, liveClockTSec, autoCamera } from "./replay-clock";
import { STACK, buildBoosterOnly, buildShipOnly, buildStarshipStack, buildTower, plumeFragment, plumeVertex, plasmaFragment, plasmaVertex, wakeFragment, type VehicleModel } from "./starship-model";
import { GeoLabels } from "./glyph-labels";
import { baseScreen, getGlobePrefs, getOrbitPick, observerPoint, orbitScreen, type GlobeMode } from "./globe-prefs";
import { moonDir, sunDir, updateSun } from "./sun";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type MutableRefObject, type ReactNode, type RefObject } from "react";
import * as THREE from "three";
import { decimateTrack, latLonToVec, lerpAngle, viewAngles } from "./math";
import { SatelliteTiles, setCreditPart, viewCenter, viewState } from "./tiles";
import { SolarSystem, setSolarFar, solarFrame, solarView, updateSolarFrame } from "./solar";
import { atmosFragment, atmosVertex, billVertex, cloudFragment, cloudVertex, earthFragment, earthVertex, moonFragment, skyFragment, skyVertex, ghostFragment, starFragment, starVertex, sparkFragment, sparkVertex, sunGlowFragment, trailFragment, trailVertex, ribbonFragment, ribbonVertex } from "./shaders";

const ALT = 4.6;
const earthAsset = require("../../assets/textures/earth.jpg") as number;
const earth2kAsset = require("../../assets/textures/earth-2k.jpg") as number;
const relief2kAsset = require("../../assets/textures/relief-2k.jpg") as number;
const lights2kAsset = require("../../assets/textures/lights-2k.jpg") as number;
const reliefAsset = require("../../assets/textures/relief.jpg") as number;
const geoAsset = require("../../assets/textures/geo.png") as number;
const earth8kAsset = require("../../assets/textures/earth-8k.jpg") as number;
const geo8kAsset = require("../../assets/textures/geo-8k.png") as number;
const lightsAsset = require("../../assets/textures/lights.jpg") as number;
const cloudsAsset = require("../../assets/textures/clouds.jpg") as number;
const milkyAsset = require("../../assets/textures/milkyway.jpg") as number;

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

export const BASE_PITCH = 1.15;
/** Closest camera distance from the Earth centre in Earth radii: 1.0025 = ~16 km above the surface. */
export const MIN_DIST = 1.0025;
/** Below the old 1.9-radii floor, markers shrink with altitude so they stay pad-sized up close. */
export function nearScale(dist: number) {
  return Math.min(1, Math.max(0.0005, (dist - 1) / 0.9));
}
/** Base field of view; the camera widens toward BASE_FOV + 14 degrees in the low horizon view for a stronger sense of scale. */
export const BASE_FOV = 38;
/** Live camera field of view (degrees), read by the gesture handlers so the globe keeps following the finger. */
export const camFov = { value: BASE_FOV };
/** Marker height above the ground (Earth radii): the full lift from afar, settling onto the surface up close. */
function markerRadius(lift: number, dist: number) {
  return 1 + Math.max(lift * nearScale(dist), 0.00012);
}
/** 0..1 visibility of a surface point (unit vector) from the camera: it fades out as it drops behind the horizon. */
function horizonFade(unit: THREE.Vector3, cam: THREE.Vector3) {
  const dist = Math.max(1.00001, cam.length());
  const facing = (unit.x * cam.x + unit.y * cam.y + unit.z * cam.z) / dist;
  const edge = Math.acos(Math.min(1, 1 / dist));
  const ang = Math.acos(Math.max(-1, Math.min(1, facing)));
  return Math.max(0, Math.min(1, (edge - ang) / (0.12 * edge + 1e-4)));
}
/** Device memory in GB where known (the app sets __starglobeMemGB from expo-device; Chromium reports deviceMemory). */
function memGB(): number | undefined {
  return (globalThis as { __starglobeMemGB?: number }).__starglobeMemGB ?? (typeof navigator !== "undefined" ? (navigator as { deviceMemory?: number }).deviceMemory : undefined);
}
/** Low-memory devices skip the optional extras (live clouds, terrain, pad models) and use lighter effects. */
export function isLite() {
  const mem = memGB();
  return mem !== undefined && mem < 3.2;
}
/** Same-origin on the website; absolute for the app. */
const SITE_ORIGIN = typeof window !== "undefined" && typeof window.location?.origin === "string" && window.location.origin.startsWith("http") ? "" : "https://star-globe.vercel.app";
/** Remote image as a texture, with a timeout so a slow server never blocks anything (the caller keeps its fallback). */
function loadUrlTexture(url: string, color: boolean, timeoutMs: number) {
  return new Promise<THREE.Texture>((resolve, reject) => {
    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      reject(new Error("timeout"));
    }, timeoutMs);
    new THREE.TextureLoader().load(
      url,
      (texture) => {
        clearTimeout(timer);
        if (done) {
          texture.dispose();
          return;
        }
        done = true;
        texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        texture.anisotropy = 4;
        texture.needsUpdate = true;
        resolve(texture);
      },
      undefined,
      () => {
        clearTimeout(timer);
        if (done) return;
        done = true;
        reject(new Error("load"));
      },
    );
  });
}
const utcDay = (offsetDays = 0) => new Date(Date.now() + offsetDays * 86400000).toISOString().slice(0, 10);

/** Aurora strength from NOAA SWPC's planetary Kp index (refreshed every 30 min; 2.7 = the old fixed look). */
const kpUniform = { value: 2.7 };
const kpState = { kp: NaN, at: 0 };
function refreshKp() {
  if (Date.now() - kpState.at < 30 * 60 * 1000) return;
  kpState.at = Date.now();
  const abort = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = setTimeout(() => abort?.abort(), 10000);
  fetch("https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json", abort ? { signal: abort.signal } : undefined)
    .then((response) => (response.ok ? response.json() : null))
    .then((rows: unknown) => {
      if (!Array.isArray(rows) || !rows.length) return;
      const last = rows[rows.length - 1] as unknown;
      const raw = Array.isArray(last) ? last[1] : (last as { Kp?: unknown; kp_index?: unknown })?.Kp ?? (last as { kp_index?: unknown })?.kp_index;
      const kp = typeof raw === "number" ? raw : Number.parseFloat(String(raw));
      if (Number.isFinite(kp) && kp >= 0 && kp <= 9) {
        kpState.kp = kp;
        kpUniform.value = kp;
      }
    })
    .catch(() => {
      kpState.at = Date.now() - 25 * 60 * 1000;
    })
    .finally(() => clearTimeout(timer));
}

/** Same-day clouds (NASA GIBS VIIRS, processed by the website's /api/clouds route); the bundled map stays as fallback. */
const liveClouds = { day: "", imagery: "", on: false };
const lineUniform = { value: 0 };
/** The cinematic intro plays once per app launch (module scope), and any touch skips it. */
let introPlayed = false;
const sunUniform = { value: sunDir };

type PointerLike = {
  offsetX?: number;
  offsetY?: number;
  clientX?: number;
  clientY?: number;
  nativeEvent?: { locationX?: number; locationY?: number; offsetX?: number; offsetY?: number };
};

function pointer(event: PointerLike) {
  const native = event.nativeEvent;
  return {
    x: native?.locationX ?? native?.offsetX ?? event.offsetX ?? event.clientX ?? 0,
    y: native?.locationY ?? native?.offsetY ?? event.offsetY ?? event.clientY ?? 0,
  };
}

function blankTexture() {
  const texture = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  texture.needsUpdate = true;
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
}

function loadTexture(source: number, color: boolean, anisotropy = 4) {
  const loader = new THREE.TextureLoader();
  return new Promise<THREE.Texture>((resolve, reject) => {
    loader.load(
      source as unknown as string,
      (texture) => {
        texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.anisotropy = anisotropy;
        texture.needsUpdate = true;
        resolve(texture);
      },
      undefined,
      () => reject(new Error("texture")),
    );
  });
}

/** Cloud layer visibility (eased in the frame loop); toggled from the HUD, on by default. */
const cloudUniform = { value: 1 };
let cloudTarget = 1;
export function setCloudLayer(on: boolean) {
  cloudTarget = on ? 1 : 0;
}
export function cloudLayerOn() {
  return cloudTarget > 0.5;
}

/** Globe mode weights (realistic, holographic, bases) and grid visibility, eased toward the HUD prefs each frame. */
const modeUniform = { value: new THREE.Vector3(1, 0, 0) };
const gridUniform = { value: 1 };
const MODE_TARGET: Record<GlobeMode, [number, number, number]> = { realistic: [1, 0, 0], holographic: [0, 1, 0], bases: [0, 0, 1] };
let prefsStamp = -1;
/** Eases the shared mode/grid uniforms once per frame (called from Earth). */
function easePrefs(elapsed: number, delta: number) {
  if (elapsed === prefsStamp) return;
  prefsStamp = elapsed;
  const prefs = getGlobePrefs();
  const k = 1 - Math.pow(0.015, Math.min(delta, 0.1));
  const target = MODE_TARGET[prefs.mode];
  const v = modeUniform.value;
  v.set(v.x + (target[0] - v.x) * k, v.y + (target[1] - v.y) * k, v.z + (target[2] - v.z) * k);
  gridUniform.value += ((prefs.grid ? 1 : 0) - gridUniform.value) * k;
}

/** Load the 8K map when the GPU allows it (falls back to the 4K copy on any failure). */
function loadBest(hi: Parameters<typeof loadTexture>[0] | null, lo: Parameters<typeof loadTexture>[0], color: boolean, anisotropy = 4) {
  return hi ? loadTexture(hi, color, anisotropy).catch(() => loadTexture(lo, color, anisotropy)) : loadTexture(lo, color, anisotropy);
}

/** Photoreal Earth: NASA day/night/relief maps on a smooth sphere, plus an elevated cloud shell sharing the cloud map. */
function Earth() {
  const gl = useThree((state) => state.gl);
  const size = useThree((state) => state.size);
  // 8K day map on tablets/desktops (GPU max texture >= 8192 and a large screen); 8K coastline/border lines
  // whenever the GPU allows 8192 textures. Phones keep the 4K day map to stay light on memory.
  const hiRes = useMemo(() => {
    const max = gl.capabilities?.maxTextureSize ?? 4096;
    // Low-memory devices (navigator.deviceMemory where the platform reports it, or a small GPU) stay on lighter maps.
    // The app sets __starglobeMemGB from expo-device; browsers report navigator.deviceMemory (Chromium only).
    const mem = (globalThis as { __starglobeMemGB?: number }).__starglobeMemGB ?? (typeof navigator !== "undefined" ? (navigator as { deviceMemory?: number }).deviceMemory : undefined);
    const tiny = max < 4096 || (mem !== undefined && mem <= 2.2);
    const lite = tiny || (mem !== undefined && mem < 3.2);
    return { earth: !lite && max >= 8192 && Math.min(size.width, size.height) >= 700, geo: !lite && max >= 8192, tiny, lite };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl]);
  const [material, cloudMaterial] = useMemo(() => {
    const blank = blankTexture();
    // One uniform object shared by both materials, so the clouds see the same city-lights map as the ground.
    const lightsU = { value: blank as THREE.Texture };
    // Cloud drift clock shared by the ground shadows and the shell (slowed right down for real same-day clouds).
    const driftU = { value: 0 };
    const earth = new THREE.ShaderMaterial({
      uniforms: {
        uEarth: { value: blank },
        uRelief: { value: blank },
        uGeo: { value: blank },
        uLights: lightsU,
        uClouds: { value: blank },
        uSun: sunUniform,
        uHasMap: { value: 0 },
        uTime: { value: 0 },
        uLine: lineUniform,
        uCloudAmt: { value: 1 },
        uMode: modeUniform,
        uGrid: gridUniform,
        uKp: kpUniform,
        uDrift: driftU,
      },
      vertexShader: earthVertex,
      fragmentShader: earthFragment,
      toneMapped: false,
    });
    const clouds = new THREE.ShaderMaterial({
      uniforms: { uClouds: { value: blank }, uLights: lightsU, uSun: sunUniform, uTime: { value: 0 }, uAmt: { value: 0 }, uDrift: driftU },
      vertexShader: cloudVertex,
      fragmentShader: cloudFragment,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    return [earth, clouds];
  }, []);

  // Same-day clouds: fetched once the bundled maps are in, re-checked every 30 min for a new UTC day.
  const loadLiveRef = useRef<() => void>(() => undefined);
  const loadLive = () => loadLiveRef.current();
  useEffect(() => {
    let alive = true;
    loadLiveRef.current = () => {
      const day = utcDay();
      if (liveClouds.day === day) return;
      liveClouds.day = day;
      loadUrlTexture(SITE_ORIGIN + "/api/clouds?d=" + day, false, 30000)
        .then((texture) => {
          if (!alive) {
            texture.dispose();
            return;
          }
          texture.wrapS = THREE.RepeatWrapping;
          texture.needsUpdate = true;
          const old = cloudMaterial.uniforms.uClouds!.value as THREE.Texture;
          material.uniforms.uClouds!.value = texture;
          cloudMaterial.uniforms.uClouds!.value = texture;
          if (old && old !== texture && old.image) old.dispose();
          liveClouds.on = true;
          liveClouds.imagery = utcDay(-1);
          (material.uniforms.uDrift as { value: number }).value = 0;
        })
        .catch(() => {
          // Keep the current map; try again on the next check.
          liveClouds.day = "";
        });
    };
    refreshKp();
    const timer = setInterval(() => {
      refreshKp();
      if (!hiRes.lite && (liveClouds.on || liveClouds.day === "")) loadLiveRef.current();
    }, 30 * 60 * 1000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [material, cloudMaterial, hiRes.lite]);

  useEffect(() => {
    let alive = true;
    let full = false;
    let quick: THREE.Texture[] = [];
    // Progressive: small 2K day/relief/lights maps first so the globe appears fast, then the full set swaps in.
    const first = Promise.all([loadTexture(earth2kAsset, true, 4), loadTexture(relief2kAsset, false, 4), loadTexture(lights2kAsset, false)])
      .then(([earth, relief, lights]) => {
        if (!alive || full) {
          earth.dispose();
          relief.dispose();
          lights.dispose();
          return;
        }
        quick = [earth, relief, lights];
        material.uniforms.uEarth!.value = earth;
        material.uniforms.uRelief!.value = relief;
        material.uniforms.uLights!.value = lights;
        material.uniforms.uHasMap!.value = 1;
      })
      .catch(() => undefined);
    first
      .then(() =>
        Promise.all([
          hiRes.tiny ? Promise.resolve(null) : loadBest(hiRes.earth ? earth8kAsset : null, earthAsset, true, 8),
          hiRes.tiny ? Promise.resolve(null) : loadTexture(reliefAsset, false, 8),
          loadBest(hiRes.geo ? geo8kAsset : null, geoAsset, false, 8),
          hiRes.tiny ? Promise.resolve(null) : loadTexture(lightsAsset, false),
          loadTexture(cloudsAsset, false),
        ]),
      )
      .then(([earth, relief, geo, lights, clouds]) => {
        if (!alive) return;
        full = true;
        if (earth) material.uniforms.uEarth!.value = earth;
        if (relief) material.uniforms.uRelief!.value = relief;
        material.uniforms.uGeo!.value = geo;
        if (lights) material.uniforms.uLights!.value = lights;
        clouds.wrapS = THREE.RepeatWrapping;
        clouds.needsUpdate = true;
        material.uniforms.uClouds!.value = clouds;
        cloudMaterial.uniforms.uClouds!.value = clouds;
        material.uniforms.uHasMap!.value = 1;
        // Free the quick 2K copies that were replaced.
        const inUse = new Set([material.uniforms.uEarth!.value, material.uniforms.uRelief!.value, material.uniforms.uLights!.value]);
        for (const texture of quick) if (!inUse.has(texture)) texture.dispose();
        if (!hiRes.lite) loadLive();
      })
      .catch(() => {
        if (!quick.length) material.uniforms.uHasMap!.value = 0;
      });
    return () => {
      alive = false;
    };
  }, [material, cloudMaterial, hiRes]);

  const creditTick = useRef(0);
  useFrame(({ clock, camera }, delta) => {
    easePrefs(clock.elapsedTime, delta);
    material.uniforms.uTime!.value = clock.elapsedTime;
    (material.uniforms.uDrift as { value: number }).value += Math.min(delta, 0.1) * (liveClouds.on ? 0.01 : 1);
    creditTick.current += delta;
    if (creditTick.current > 1) {
      creditTick.current = 0;
      // Credits only while zoomed in (between the cloud fade-out and ~9,000 km), so the overview stays clean.
      const h = camera.position.length() - 1;
      const mid = h > 0.11 && h < 1.4;
      const realistic = modeUniform.value.x > 0.5;
      setCreditPart("clouds", mid && realistic && liveClouds.on && cloudTarget > 0.5 ? "Clouds: NASA GIBS, NOAA-20/21 VIIRS (" + liveClouds.imagery + ")" : "");
      setCreditPart("kp", mid && realistic && Number.isFinite(kpState.kp) ? "Aurora: Kp " + kpState.kp.toFixed(1) + ", NOAA SWPC" : "");
    }
    // Clouds clear away below ~700 km so the deep-zoom imagery stays visible.
    const alt = camera.position.length() - 1;
    const clear = Math.min(1, Math.max(0, (alt - 0.03) / 0.08));
    cloudMaterial.uniforms.uTime!.value = clock.elapsedTime;
    cloudUniform.value += (cloudTarget - cloudUniform.value) * (1 - Math.pow(0.02, Math.min(delta, 0.1)));
    // The shell fades in only once the real cloud map is loaded.
    // Clouds belong to the realistic look only.
    material.uniforms.uCloudAmt!.value = cloudUniform.value * modeUniform.value.x * clear;
    cloudMaterial.uniforms.uAmt!.value = cloudUniform.value * modeUniform.value.x * clear * (material.uniforms.uHasMap!.value as number);
  });

  return (
    <group>
      <mesh material={material}>
        {/* Dense enough that the surface stays smooth toward the horizon in the low, tilted close-up view. */}
        <sphereGeometry args={[1, 256, 160]} />
      </mesh>
      {/* Drawn first among transparent objects so launch markers, orbits and labels stay on top. */}
      <mesh material={cloudMaterial} scale={1.007} renderOrder={-1}>
        <sphereGeometry args={[1, 96, 64]} />
      </mesh>
      <SatelliteTiles uniforms={material.uniforms} terrain={!hiRes.lite && (gl.capabilities?.maxVertexTextures ?? 0) > 0} />
    </group>
  );
}

const skyTmp = new THREE.Vector3();

function Sky({ spin }: { spin: MutableRefObject<Spin> }) {
  const drift = useRef<THREE.Group>(null);
  // Own sun-glare direction for the backdrop: the true sun direction at the globe, moved behind the camera in the
  // solar-system view so the stars around the Sun are not dimmed there.
  const skySun = useMemo(() => ({ value: new THREE.Vector3().copy(sunDir) }), []);
  const gl = useThree((state) => state.gl);
  const size = useThree((state) => state.size);
  // iPad/desktop: a sharper 4K Milky Way (NASA SVS Deep Star Maps 2020) streamed from the website after the bundled one.
  const sharpSky = useMemo(() => !isLite() && (gl.capabilities?.maxTextureSize ?? 4096) >= 8192 && Math.min(size.width, size.height) >= 700, [gl]); // eslint-disable-line react-hooks/exhaustive-deps
  // Slow drift plus parallax: the backdrop follows the camera yaw (82%), so it moves far less than the globe.
  useFrame(({ clock, camera }) => {
    const g = drift.current;
    if (!g) return;
    g.rotation.y = spin.current.yaw * 0.82 + clock.elapsedTime * 0.004;
    // Solar-system zoom: the backdrop recentres on the camera and grows past the outermost orbit.
    const k = Math.min(1, solarView.s * 6);
    skySun.value.copy(sunDir);
    if (k > 0) {
      camera.getWorldDirection(skyTmp).multiplyScalar(-k);
      skySun.value.multiplyScalar(1 - k).add(skyTmp);
      if (skySun.value.lengthSq() < 1e-6) skySun.value.copy(skyTmp);
      skySun.value.normalize();
      g.position.copy(camera.position).multiplyScalar(k);
      g.scale.setScalar(1 + (k * (spin.current.dist + 450)) / 12);
    } else if (g.scale.x !== 1) {
      g.position.set(0, 0, 0);
      g.scale.setScalar(1);
    }
  });
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uMilky: { value: blankTexture() }, uHasSky: { value: 0 }, uSun: skySun, uTexel: { value: new THREE.Vector2(1 / 3072, 1 / 1536) }, uSharp: { value: 0 } },
        vertexShader: skyVertex,
        fragmentShader: skyFragment,
        side: THREE.BackSide,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      loadTexture(milkyAsset, true)
        .then((texture) => {
          if (!alive) return;
          material.uniforms.uMilky!.value = texture;
          material.uniforms.uHasSky!.value = 1;
          if (!sharpSky) return;
          loadUrlTexture(SITE_ORIGIN + "/textures/milkyway-4k.jpg", true, 30000)
            .then((big) => {
              if (!alive) {
                big.dispose();
                return;
              }
              material.uniforms.uMilky!.value = big;
              (material.uniforms.uTexel!.value as THREE.Vector2).set(1 / 4096, 1 / 2048);
              material.uniforms.uSharp!.value = 0.3;
              texture.dispose();
            })
            .catch(() => undefined);
        })
        .catch(() => undefined);
    }, 350);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [material, sharpSky]);
  const { dim, bright, dimMat, brightMat } = useMemo(() => {
    // Star colours by rough spectral class share (blue-white, white, yellow-white, orange, red).
    const palette: [number, number, number, number][] = [
      [0.2, 0.72, 0.82, 1.0],
      [0.55, 1.0, 1.0, 1.0],
      [0.8, 1.0, 0.94, 0.84],
      [0.95, 1.0, 0.8, 0.6],
      [1.0, 1.0, 0.66, 0.5],
    ];
    const make = (count: number, minSize: number, maxSize: number) => {
      const positions = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const phases = new Float32Array(count);
      const sizes = new Float32Array(count);
      for (let index = 0; index < count; index += 1) {
        const pick = Math.random();
        const tone = palette.find((entry) => pick <= entry[0]) ?? palette[1]!;
        colors.set([tone[1], tone[2], tone[3]], index * 3);
        phases[index] = Math.random();
        sizes[index] = minSize + Math.random() * (maxSize - minSize);
        const radius = 12 + Math.random() * 6;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        positions[index * 3] = radius * Math.sin(phi) * Math.cos(theta);
        positions[index * 3 + 1] = radius * Math.cos(phi);
        positions[index * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
      }
      return { positions, colors, phases, sizes };
    };
    const starMaterial = (color: string, size: number, opacity: number) =>
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(color) }, uSize: { value: size }, uOpacity: { value: opacity }, uSun: skySun, uTime: { value: 0 }, uTwinkle: { value: 0.22 } },
        vertexShader: starVertex,
        fragmentShader: starFragment,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      });
    return { dim: make(1100, 0.8, 1.25), bright: make(130, 0.9, 1.45), dimMat: starMaterial("#d6e6f2", 1.5, 0.7), brightMat: starMaterial("#f4fbff", 2.6, 0.95) };
  }, []);
  useFrame(({ clock }) => {
    dimMat.uniforms.uTime!.value = clock.elapsedTime;
    brightMat.uniforms.uTime!.value = clock.elapsedTime;
  });
  return (
    <group ref={drift}>
      <mesh material={material}>
        <sphereGeometry args={[22, 32, 24]} />
      </mesh>
      <points material={dimMat}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[dim.positions, 3]} />
          <bufferAttribute attach="attributes-aColor" args={[dim.colors, 3]} />
          <bufferAttribute attach="attributes-aPhase" args={[dim.phases, 1]} />
          <bufferAttribute attach="attributes-aSize" args={[dim.sizes, 1]} />
        </bufferGeometry>
      </points>
      <points material={brightMat}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[bright.positions, 3]} />
          <bufferAttribute attach="attributes-aColor" args={[bright.colors, 3]} />
          <bufferAttribute attach="attributes-aPhase" args={[bright.phases, 1]} />
          <bufferAttribute attach="attributes-aSize" args={[bright.sizes, 1]} />
        </bufferGeometry>
      </points>
    </group>
  );
}

function Atmosphere() {
  const make = (pow: number, gain: number, tint: THREE.Vector3) =>
    new THREE.ShaderMaterial({
      uniforms: { uSun: sunUniform, uPow: { value: pow }, uGain: { value: gain }, uTint: { value: tint } },
      vertexShader: atmosVertex,
      fragmentShader: atmosFragment,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      toneMapped: false,
    });
  // Inner rim plus a wide, soft scattering halo.
  const [inner, halo] = useMemo(() => [make(3, 1, new THREE.Vector3(1, 1, 1)), make(2.2, 0.34, new THREE.Vector3(0.75, 0.92, 1.1))], []); // eslint-disable-line react-hooks/exhaustive-deps
  // Holographic: a cyan glowing shell; launch bases: a faint, neutral rim so the map stays clean.
  useFrame(({ camera }) => {
    // From inside a shell (low altitude), draw its far side instead so the sky glows along the horizon.
    const r = camera.position.length();
    const innerSide = r < 1.05 ? THREE.BackSide : THREE.FrontSide;
    const haloSide = r < 1.14 ? THREE.BackSide : THREE.FrontSide;
    if (inner.side !== innerSide) {
      inner.side = innerSide;
      inner.needsUpdate = true;
    }
    if (halo.side !== haloSide) {
      halo.side = haloSide;
      halo.needsUpdate = true;
    }
    const m = modeUniform.value;
    inner.uniforms.uGain!.value = m.x + 1.15 * m.y + 0.3 * m.z;
    halo.uniforms.uGain!.value = 0.34 * m.x + 0.5 * m.y + 0.12 * m.z;
    (inner.uniforms.uTint!.value as THREE.Vector3).set(m.x + 0.35 * m.y + 0.8 * m.z, m.x + 1.1 * m.y + 0.9 * m.z, m.x + 1.25 * m.y + 1.0 * m.z);
    (halo.uniforms.uTint!.value as THREE.Vector3).set(0.75 * m.x + 0.2 * m.y + 0.6 * m.z, 0.92 * m.x + 0.95 * m.y + 0.75 * m.z, 1.1 * m.x + 1.2 * m.y + 0.9 * m.z);
  });
  return (
    <group>
      <mesh material={inner} scale={1.05}>
        <sphereGeometry args={[1, 56, 40]} />
      </mesh>
      <mesh material={halo} scale={1.14}>
        <sphereGeometry args={[1, 40, 28]} />
      </mesh>
    </group>
  );
}

function useBillboard(fragment: string, extra: Record<string, THREE.IUniform>, blending: THREE.Blending, depthTest: boolean) {
  return useMemo(() => {
    const material = new THREE.ShaderMaterial({
      uniforms: { uCenter: { value: new THREE.Vector3() }, uView: { value: new THREE.Vector2(390, 844) }, uSize: { value: 100 }, uColor: { value: new THREE.Color(1, 0.86, 0.55) }, uIntensity: { value: 1 }, ...extra },
      vertexShader: billVertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      depthTest,
      blending,
      toneMapped: false,
    });
    const geometry = new THREE.PlaneGeometry(2, 2);
    return { material, geometry };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** Sun bloom, subsolar marker and Moon: additive billboards in the true directions (no post-processing). */
function SunBodies({ spin }: { spin: MutableRefObject<Spin> }) {
  const { camera, size } = useThree();
  const far = useBillboard(sunGlowFragment, {}, THREE.AdditiveBlending, true);
  const mark = useBillboard(sunGlowFragment, {}, THREE.AdditiveBlending, false);
  const moon = useBillboard(moonFragment, { uSunView: { value: new THREE.Vector3(0, 0, 1) } }, THREE.NormalBlending, true);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const ghosts = [
    useBillboard(ghostFragment, {}, THREE.AdditiveBlending, false),
    useBillboard(ghostFragment, {}, THREE.AdditiveBlending, false),
    useBillboard(ghostFragment, {}, THREE.AdditiveBlending, false),
  ];
  const flare = useMemo(
    () => [
      { k: -0.42, size: 70, color: new THREE.Color(1, 0.82, 0.55), gain: 0.2 },
      { k: -0.85, size: 46, color: new THREE.Color(0.55, 0.82, 1), gain: 0.22 },
      { k: 0.5, size: 110, color: new THREE.Color(1, 0.62, 0.45), gain: 0.12 },
    ],
    [],
  );
  const sunNdc = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const state = spin.current;
    if (!state.ready) return;
    const cam = camera as THREE.PerspectiveCamera;
    const dist = Math.max(1.0005, state.dist);
    const cx = cam.position.x / dist;
    const cy = cam.position.y / dist;
    const cz = cam.position.z / dist;
    const horizon = 1 / dist;
    const zoom = dist / Math.max(1, state.baseDist);
    const view = far.material.uniforms.uView!.value as THREE.Vector2;
    view.set(size.width, size.height);
    (mark.material.uniforms.uView!.value as THREE.Vector2).copy(view);
    (moon.material.uniforms.uView!.value as THREE.Vector2).copy(view);
    const keep = 1 - Math.min(1, solarView.s / 0.06);
    (far.material.uniforms.uCenter!.value as THREE.Vector3).copy(sunDir).multiplyScalar(16);
    far.material.uniforms.uSize!.value = 420;
    far.material.uniforms.uIntensity!.value = 0.95 * keep;
    (mark.material.uniforms.uCenter!.value as THREE.Vector3).copy(sunDir).multiplyScalar(1.012);
    mark.material.uniforms.uSize!.value = 54 / Math.max(0.7, Math.min(1.3, zoom));
    const facing = sunDir.x * cx + sunDir.y * cy + sunDir.z * cz;
    mark.material.uniforms.uIntensity!.value = Math.max(0, Math.min(1, (facing - horizon - 0.04) / 0.16)) * 0.95 * keep;
    (moon.material.uniforms.uCenter!.value as THREE.Vector3).copy(moonDir).multiplyScalar(13);
    moon.material.uniforms.uSize!.value = 34;
    cam.updateMatrixWorld();
    tmp.copy(sunDir).transformDirection(cam.matrixWorldInverse);
    (moon.material.uniforms.uSunView!.value as THREE.Vector3).copy(tmp);
    moon.material.uniforms.uIntensity!.value = 0.92 * keep;
    // Subtle lens flare: ghosts on the line from the sun through the screen centre, hidden when the Earth covers the sun.
    sunNdc.copy(sunDir).multiplyScalar(16).project(cam);
    const along = cam.position.x * sunDir.x + cam.position.y * sunDir.y + cam.position.z * sunDir.z;
    const perp = Math.sqrt(Math.max(0, cam.position.lengthSq() - along * along));
    const open = along > 0 ? 1 : Math.max(0, Math.min(1, (perp - 1.0) / 0.25));
    const onScreen = sunNdc.z < 1 ? Math.max(0, Math.min(1, 1.5 - Math.hypot(sunNdc.x, sunNdc.y))) : 0;
    ghosts.forEach((ghost, index) => {
      const spec = flare[index]!;
      const uniforms = ghost.material.uniforms;
      (uniforms.uView!.value as THREE.Vector2).copy(view);
      tmp.set(sunNdc.x * spec.k, sunNdc.y * spec.k, 0.6).unproject(cam);
      (uniforms.uCenter!.value as THREE.Vector3).copy(tmp);
      uniforms.uSize!.value = spec.size;
      (uniforms.uColor!.value as THREE.Color).copy(spec.color);
      uniforms.uIntensity!.value = open * onScreen * spec.gain * keep;
    });
  });
  return (
    <group>
      <mesh geometry={far.geometry} material={far.material} frustumCulled={false} renderOrder={4} />
      <mesh geometry={moon.geometry} material={moon.material} frustumCulled={false} renderOrder={3} />
      <mesh geometry={mark.geometry} material={mark.material} frustumCulled={false} renderOrder={6} />
      {ghosts.map((ghost, index) => (
        <mesh key={index} geometry={ghost.geometry} material={ghost.material} frustumCulled={false} renderOrder={7} />
      ))}
    </group>
  );
}

function Trail({ points, color, animate }: { points: TrackPoint[]; color: string; animate: boolean }) {
  const geometry = useMemo(() => {
    const positions = new Float32Array(points.length * 3);
    const fades = new Float32Array(points.length);
    points.forEach((point, index) => {
      const radius = 1 + (point.altKm / 6371) * ALT;
      const vec = latLonToVec(point.lat, point.lon, radius);
      positions[index * 3] = vec.x;
      positions[index * 3 + 1] = vec.y;
      positions[index * 3 + 2] = vec.z;
      fades[index] = index / Math.max(1, points.length - 1);
    });
    const next = new THREE.BufferGeometry();
    next.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    next.setAttribute("aFade", new THREE.BufferAttribute(fades, 1));
    return next;
  }, [points]);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(color) },
          uHead: { value: animate ? 0 : 1 },
          uSettle: { value: animate ? 0 : 1 },
        },
        vertexShader: trailVertex,
        fragmentShader: trailFragment,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [animate, color],
  );
  const line = useMemo(() => {
    const next = new THREE.Line(geometry, material);
    next.frustumCulled = false;
    return next;
  }, [geometry, material]);
  const head = useRef<THREE.Mesh>(null);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  useFrame(({ clock }) => {
    if (!animate) {
      material.uniforms.uHead!.value = 1;
      material.uniforms.uSettle!.value = 1;
      return;
    }
    const cycle = (clock.elapsedTime % 7) / 7;
    material.uniforms.uHead!.value = cycle;
    material.uniforms.uSettle!.value = cycle > 0.92 ? 1 : 0;
    const count = geometry.getAttribute("position").count;
    const index = Math.min(count - 1, Math.floor(cycle * (count - 1)));
    const position = geometry.getAttribute("position") as THREE.BufferAttribute;
    if (head.current) head.current.position.set(position.getX(index), position.getY(index), position.getZ(index));
  });
  return (
    <group>
      <primitive object={line} />
      {animate ? (
        <mesh ref={head}>
          <sphereGeometry args={[0.014, 10, 10]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
      ) : null}
    </group>
  );
}

function PadMarker({ launch, spin }: { launch: LaunchSummary; spin: MutableRefObject<Spin> }) {
  const inner = useRef<THREE.Group>(null);
  const outer = useRef<THREE.Group>(null);
  const camera = useThree((state) => state.camera);
  const position = latLonToVec(launch.pad.latitude, launch.pad.longitude, 1.012);
  const unit = useMemo(() => new THREE.Vector3(position.x, position.y, position.z).normalize(), [position.x, position.y, position.z]);
  const quaternion = useMemo(
    () => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(position.x, position.y, position.z).normalize()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [launch.pad.latitude, launch.pad.longitude],
  );
  const color = vehicleHue(launch.vehicle.family) === "red" ? "#ffb35c" : "#7ef0ff";
  useFrame(() => {
    const state = spin.current;
    const scale = Math.max(0.55, Math.min(1.9, state.dist / Math.max(1, state.baseDist || 3.5))) * nearScale(state.dist);
    // Hidden behind the horizon (the tilted close-up view) and lowered onto the ground when zoomed in.
    const fade = horizonFade(unit, camera.position);
    inner.current?.scale.setScalar(Math.max(1e-4, scale * 0.9 * fade));
    if (outer.current) {
      outer.current.visible = fade > 0.01;
      outer.current.position.copy(unit).multiplyScalar(markerRadius(0.012, state.dist));
    }
  });
  return (
    <group ref={outer} position={[position.x, position.y, position.z]} quaternion={quaternion}>
      <group ref={inner}>
        <mesh>
          <sphereGeometry args={[0.014, 12, 12]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.03, 0.0016, 6, 28]} />
          <meshBasicMaterial color={color} transparent opacity={0.9} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

function Markers({ launches, spin }: { launches: LaunchSummary[]; spin: MutableRefObject<Spin> }) {
  const pads = useMemo(() => {
    const map = new Map<number, LaunchSummary>();
    for (const launch of launches) {
      const current = map.get(launch.pad.id);
      if (!current || vehicleHue(launch.vehicle.family) === "red") map.set(launch.pad.id, launch);
    }
    return [...map.values()].filter((launch) => Number.isFinite(launch.pad.latitude) && Number.isFinite(launch.pad.longitude));
  }, [launches]);
  return (
    <group>
      {pads.map((launch) => (
        <PadMarker key={launch.pad.id} launch={launch} spin={spin} />
      ))}
    </group>
  );
}

function liftVec(lat: number, lon: number, altKm: number) {
  const height = 1 + (Math.min(altKm, 300) / 6371) * 3.1;
  const point = latLonToVec(lat, lon, height);
  return new THREE.Vector3(point.x, point.y, point.z);
}

const UP = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const SPARKS_PER_BURST = 80;
const BURSTS = 3;

type Burst = { start: number; life: number; center: THREE.Vector3; dirs: Float32Array; tint: Float32Array; reach: number; halo: number };

function boosterArc(sep: { lat: number; lon: number; altKm: number }, land: { lat: number; lon: number }, p: number) {
  const lift = sep.altKm * ((1 - p) + 0.45 * Math.sin(Math.PI * p));
  return liftVec(sep.lat + (land.lat - sep.lat) * p, sep.lon + (land.lon - sep.lon) * p, Math.max(0, lift));
}

/** A light rocket: lower stage (body, fins, plume) and upper stage (interstage, body, nose, plume). Base sits at the origin, +Y up. */
function useRocketParts(starship: boolean) {
  return useMemo(() => {
    const hull = new THREE.MeshPhongMaterial({ color: starship ? "#c9d2da" : "#f1f4f7", specular: "#ffffff", shininess: 70 });
    const dark = new THREE.MeshPhongMaterial({ color: "#1b2129", specular: "#556070", shininess: 30 });
    const flame = new THREE.MeshBasicMaterial({ color: "#ff9a3c", transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const core = new THREE.MeshBasicMaterial({ color: "#fff4d6", transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const body = new THREE.CylinderGeometry(0.06, 0.06, 1, 16, 1);
    const nose = new THREE.ConeGeometry(0.06, 1, 16, 1);
    const fin = new THREE.BoxGeometry(0.26, 0.12, 0.012);
    const plume = new THREE.ConeGeometry(0.1, 1, 12, 1, true);
    plume.rotateX(Math.PI);
    plume.translate(0, -0.5, 0);
    return { hull, dark, flame, core, body, nose, fin, plume };
  }, [starship]);
}

type Parts = ReturnType<typeof useRocketParts>;

function Plume({ parts, plumeRef, y = 0, width = 1 }: { parts: Parts; plumeRef: RefObject<THREE.Group | null>; y?: number; width?: number }) {
  return (
    <group ref={plumeRef} position={[0, y, 0]} visible={false}>
      <mesh geometry={parts.plume} material={parts.flame} scale={[width, 0.55, width]} />
      <mesh geometry={parts.plume} material={parts.core} scale={[width * 0.45, 0.28, width * 0.45]} />
    </group>
  );
}

function MobileReplay({ launch }: { launch: LaunchSummary }) {
  const profile = useMemo(() => replayProfileFor(launch), [launch]);
  const points = useMemo(() => approximateTrajectory(launch).points, [launch]);
  const milestones = useMemo(() => liveMilestones(profile), [profile]);
  const starship = profile.id.startsWith("starship");
  const parts = useRocketParts(starship);
  const liteModel = useMemo(() => isLite(), []);
  const vehicles = useMemo(() => {
    if (!starship) return null;
    const stackBooster = buildBoosterOnly(liteModel);
    const stackShip = buildShipOnly(liteModel);
    stackShip.group.position.y = STACK.shipBase;
    const returning = buildBoosterOnly(liteModel);
    const tower = buildTower(liteModel);
    const plumeGeo = new THREE.CylinderGeometry(0.034, 0.012, 1, liteModel ? 10 : 18, 1, true);
    plumeGeo.translate(0, -0.5, 0);
    const makePlume = (vac: boolean) =>
      new THREE.ShaderMaterial({
        vertexShader: plumeVertex,
        fragmentShader: plumeFragment,
        uniforms: { uTime: { value: 0 }, uThrottle: { value: 1 }, uAlt: { value: 0 }, uVac: { value: vac ? 1 : 0 }, uHot: { value: new THREE.Color("#ff8a3a") } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
      });
    const plumeMats = [makePlume(false), makePlume(true), makePlume(false)];
    const plasmaGeo = new THREE.SphereGeometry(1, liteModel ? 12 : 24, liteModel ? 8 : 16);
    const plasmaMat = new THREE.ShaderMaterial({
      vertexShader: plasmaVertex,
      fragmentShader: plasmaFragment,
      uniforms: { uTime: { value: 0 }, uIntensity: { value: 0 }, uLite: { value: liteModel ? 1 : 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const plasma = new THREE.Mesh(plasmaGeo, plasmaMat);
    plasma.visible = false;
    plasma.frustumCulled = false;
    // Ship body centre in stack coordinates, slightly toward the tiled (-Z) side.
    plasma.position.set(0, STACK.shipBase + 0.2, -STACK.radius * 0.35);
    plasma.scale.set(STACK.radius * 1.55, 0.24, STACK.radius * 1.7);
    const wakeGeo = new THREE.CylinderGeometry(0.012, 0.05, 1, liteModel ? 8 : 14, 1, true);
    wakeGeo.translate(0, 0.5, 0);
    const wakeMat = new THREE.ShaderMaterial({
      vertexShader: plumeVertex,
      fragmentShader: wakeFragment,
      uniforms: { uTime: { value: 0 }, uIntensity: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const wake = new THREE.Mesh(wakeGeo, wakeMat);
    wake.visible = false;
    wake.frustumCulled = false;
    const cloudCount = liteModel ? 18 : 42;
    const cloudGeo = new THREE.BufferGeometry();
    cloudGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(cloudCount * 3), 3));
    cloudGeo.setAttribute("aColor", new THREE.BufferAttribute(new Float32Array(cloudCount * 4), 4));
    const cloudMat = new THREE.ShaderMaterial({
      vertexShader: sparkVertex,
      fragmentShader: sparkFragment,
      uniforms: { uScale: { value: 14 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const cloud = new THREE.Points(cloudGeo, cloudMat);
    cloud.frustumCulled = false;
    cloud.visible = false;
    const cloudDirs = new Float32Array(cloudCount * 3);
    for (let i = 0; i < cloudCount; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.35 + Math.random() * 0.65;
      cloudDirs[i * 3] = Math.cos(a) * r;
      cloudDirs[i * 3 + 1] = 0.05 + Math.random() * 0.25;
      cloudDirs[i * 3 + 2] = Math.sin(a) * r;
    }
    return { stackBooster, stackShip, returning, tower, plumeGeo, plumeMats, cloud, cloudDirs, cloudCount, plasma, plasmaGeo, plasmaMat, wake, wakeGeo, wakeMat };
  }, [starship, liteModel]);
  useEffect(() => () => {
    if (!vehicles) return;
    vehicles.stackBooster.dispose();
    vehicles.stackShip.dispose();
    vehicles.returning.dispose();
    vehicles.tower.dispose();
    vehicles.plumeGeo.dispose();
    vehicles.plumeMats.forEach((m) => m.dispose());
    vehicles.cloud.geometry.dispose();
    (vehicles.cloud.material as THREE.Material).dispose();
    vehicles.plasmaGeo.dispose();
    vehicles.plasmaMat.dispose();
    vehicles.wakeGeo.dispose();
    vehicles.wakeMat.dispose();
  }, [vehicles]);
  const towerRoot = useRef<THREE.Group>(null);
  const hotFlash = useRef<THREE.Mesh>(null);
  const ship = useRef<THREE.Group>(null);
  const lower = useRef<THREE.Group>(null);
  const lowerPlume = useRef<THREE.Group>(null);
  const upperPlume = useRef<THREE.Group>(null);
  const booster = useRef<THREE.Group>(null);
  const boosterPlume = useRef<THREE.Group>(null);
  const light = useRef<THREE.DirectionalLight>(null);
  const padPulse = useRef<THREE.Mesh>(null);
  const flash = useRef<THREE.Mesh>(null);
  const shock = useRef<THREE.Mesh>(null);
  const halos = useRef<(THREE.Mesh | null)[]>([]);
  const camera = useThree((state) => state.camera);
  const dpr = useThree((state) => state.viewport.dpr);
  const color = profile.accent === "red" ? "#ffb35c" : "#7ef0ff";
  const ignite = useMemo(() => {
    const ses = profile.events.find((event) => event.id === "ses" || event.id === "hot-staging");
    const meco = profile.events.find((event) => event.id === "meco");
    const seco = profile.events.find((event) => event.id === "seco");
    return { upperOn: ses ? ses.tSec : profile.separationSec + 4, lowerOff: Math.min(meco ? meco.tSec : profile.separationSec, profile.separationSec), upperOff: seco ? seco.tSec : profile.durationSec };
  }, [profile]);
  const landingSec = milestones.find((item) => item.id === "landing")?.tSec ?? profile.boosterEndSec;
  const orbitSec = milestones.find((item) => item.id === "orbit")?.tSec ?? profile.durationSec;
  // Flight path (glowing contrail) drawn progressively behind the rocket.
  const path = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(points.length * 3);
    points.forEach((point, index) => {
      const v = liftVec(point.lat, point.lon, sampleReplay(profile, point.tSec).altKm);
      positions[index * 3] = v.x;
      positions[index * 3 + 1] = v.y;
      positions[index * 3 + 2] = v.z;
    });
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setDrawRange(0, 0);
    return new THREE.Line(geometry, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  }, [points, profile, color]);
  // Where things are: pad, separation point, booster landing zone, the ship's end of track.
  const geo = useMemo(() => {
    const sep = trackPointAt(points, profile.separationSec);
    sep.altKm = sampleReplay(profile, profile.separationSec).altKm;
    const back = profile.boosterReturn === "pad" || profile.boosterReturn === "catch" ? 1 : 0.4;
    const land = { lat: sep.lat + (launch.pad.latitude - sep.lat) * back, lon: sep.lon + (launch.pad.longitude - sep.lon) * back };
    const end = trackPointAt(points, profile.durationSec);
    const place = (lat: number, lon: number) => {
      const position = liftVec(lat, lon, 1.5);
      const quaternion = new THREE.Quaternion().setFromUnitVectors(Z_AXIS, position.clone().normalize());
      return { position, quaternion };
    };
    const pad = place(launch.pad.latitude, launch.pad.longitude);
    return { sep, land, pad, booster: place(land.lat, land.lon), ship: place(end.lat, end.lon), shipLands: end.altKm < 5 };
  }, [points, profile, launch.pad.latitude, launch.pad.longitude]);
  // 3D flight-path curtain from the ground track up to the (approximate, altitude-exaggerated) trajectory, plus its
  // dark ground shadow; both are revealed with the contrail.
  const ribbon = useMemo(() => {
    const n = points.length;
    const positions = new Float32Array(n * 6);
    const heights = new Float32Array(n * 2);
    const ground = new Float32Array(n * 3);
    points.forEach((point, index) => {
      const top = liftVec(point.lat, point.lon, sampleReplay(profile, point.tSec).altKm);
      const low = liftVec(point.lat, point.lon, 0.4);
      const shade = liftVec(point.lat, point.lon, 0.25);
      positions.set([top.x, top.y, top.z, low.x, low.y, low.z], index * 6);
      heights[index * 2] = 1;
      heights[index * 2 + 1] = 0;
      ground.set([shade.x, shade.y, shade.z], index * 3);
    });
    const index: number[] = [];
    for (let i = 0; i < n - 1; i += 1) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aT", new THREE.BufferAttribute(heights, 1));
    geometry.setIndex(index);
    geometry.setDrawRange(0, 0);
    const material = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: 0.85 } },
      vertexShader: ribbonVertex,
      fragmentShader: ribbonFragment,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    const shadowGeometry = new THREE.BufferGeometry();
    shadowGeometry.setAttribute("position", new THREE.BufferAttribute(ground, 3));
    shadowGeometry.setDrawRange(0, 0);
    const shadow = new THREE.Line(shadowGeometry, new THREE.LineBasicMaterial({ color: "#02060c", transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }));
    shadow.frustumCulled = false;
    return { mesh, shadow };
  }, [points, profile, color]);
  // Exhaust plumes and re-entry plasma: one pooled, additive Points draw (smaller pool on low-memory devices).
  const lite = useMemo(() => isLite(), []);
  const fx = useMemo(() => {
    const count = lite ? 56 : 140;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute("aColor", new THREE.BufferAttribute(new Float32Array(count * 4), 4));
    const material = new THREE.ShaderMaterial({
      vertexShader: sparkVertex,
      fragmentShader: sparkFragment,
      uniforms: { uScale: { value: 8 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const object = new THREE.Points(geometry, material);
    object.frustumCulled = false;
    return { object, count, vel: new Float32Array(count * 3), age: new Float32Array(count).fill(9), life: new Float32Array(count).fill(1), tint: new Float32Array(count * 3), next: 0, acc: 0 };
  }, [lite]);
  const glow = useRef<THREE.Mesh>(null);
  const boosterGlow = useRef<THREE.Mesh>(null);
  const travel = useMemo(() => new THREE.Vector3(), []);
  const upTmp = useMemo(() => new THREE.Vector3(), []);
  const nozzle = useMemo(() => new THREE.Vector3(), []);
  // Amber booster return arc.
  const arc = useMemo(() => {
    const count = 48;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const v = boosterArc(geo.sep, geo.land, i / (count - 1));
      positions.set([v.x, v.y, v.z], i * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setDrawRange(0, 0);
    const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: "#ffb547", transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    line.visible = false;
    return { line, count };
  }, [geo]);
  // Celebration sparks: one Points draw call shared by up to three bursts.
  const sparks = useMemo(() => {
    const total = SPARKS_PER_BURST * BURSTS;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(total * 3), 3));
    geometry.setAttribute("aColor", new THREE.BufferAttribute(new Float32Array(total * 4), 4));
    const material = new THREE.ShaderMaterial({
      vertexShader: sparkVertex,
      fragmentShader: sparkFragment,
      uniforms: { uScale: { value: 9 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const object = new THREE.Points(geometry, material);
    object.frustumCulled = false;
    object.visible = false;
    return object;
  }, []);
  const bursts = useRef<(Burst | null)[]>([null, null, null]);
  const lastT = useRef<number | null>(null);
  const flicker = useRef(0);
  useEffect(() => () => {
    [path, arc.line, sparks, ribbon.mesh, ribbon.shadow, fx.object].forEach((object) => {
      object.geometry.dispose();
      (object.material as THREE.Material).dispose();
    });
    Object.values(parts).forEach((item) => (item as { dispose?: () => void }).dispose?.());
  }, [path, arc, sparks, parts, ribbon, fx]);

  /** Spawn up to `n` particles at `from`, streaming along `out` with some spread. */
  const emit = (from: THREE.Vector3, out: THREE.Vector3, speed: number, spread: number, rgb: [number, number, number], life: number, n: number) => {
    const position = fx.object.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let k = 0; k < n; k += 1) {
      const i = fx.next;
      fx.next = (fx.next + 1) % fx.count;
      position.setXYZ(i, from.x, from.y, from.z);
      const r = () => (Math.random() * 2 - 1) * spread;
      fx.vel[i * 3] = out.x * speed + r();
      fx.vel[i * 3 + 1] = out.y * speed + r();
      fx.vel[i * 3 + 2] = out.z * speed + r();
      fx.age[i] = 0;
      fx.life[i] = life * (0.7 + Math.random() * 0.6);
      fx.tint.set(rgb, i * 3);
    }
  };

  const fire = (slot: number, center: THREE.Vector3, palette: "warm" | "gold", count: number, reach: number, now: number) => {
    const normal = center.clone().normalize();
    const dirs = new Float32Array(SPARKS_PER_BURST * 3);
    const tint = new Float32Array(SPARKS_PER_BURST * 3);
    const tmp = new THREE.Vector3();
    for (let i = 0; i < SPARKS_PER_BURST; i += 1) {
      if (i >= count) {
        tint.set([0, 0, 0], i * 3);
        continue;
      }
      tmp.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
      tmp.addScaledVector(normal, 0.55).normalize().multiplyScalar(0.45 + Math.random() * 0.75);
      dirs.set([tmp.x, tmp.y, tmp.z], i * 3);
      const cyan = palette === "gold" && i % 3 === 0;
      if (cyan) tint.set([0.55, 0.95, 1.0], i * 3);
      else if (palette === "warm") tint.set([1.0, 0.62 + Math.random() * 0.25, 0.3], i * 3);
      else tint.set([1.0, 0.82, 0.38], i * 3);
    }
    bursts.current[slot] = { start: now, life: palette === "warm" ? 1.8 : 2.6, center: center.clone(), dirs, tint, reach, halo: palette === "warm" ? 0.07 : 0.12 };
  };

  const drawn = useRef(-1);
  const arcDrawn = useRef(-1);
  const dir = useMemo(() => new THREE.Vector3(), []);
  const quat = useMemo(() => new THREE.Quaternion(), []);
  useFrame((state, delta) => {
    if (!replayClock.active) return;
    const now = state.clock.elapsedTime;
    const live = replayClock.live;
    replayClock.frameMs = Date.now();
    if (live && !replayClock.sim) {
      replayClock.tSec = liveClockTSec(profile.durationSec);
      replayClock.playing = replayClock.tSec < profile.durationSec;
    } else if (replayClock.playing) {
      const rate = live && replayClock.auto ? simRate(replayClock.tSec, profile.durationSec) : replayClock.speed;
      replayClock.tSec = Math.min(profile.durationSec, replayClock.tSec + Math.min(delta, 0.1) * rate);
      if (replayClock.tSec >= profile.durationSec) replayClock.playing = false;
    }
    const t = replayClock.tSec;
    const sample = sampleReplay(profile, t);
    publishReplay(sample);
    const shipPoint = trackPointAt(points, sample.tSec);
    replayClock.lat = shipPoint.lat;
    replayClock.lon = shipPoint.lon;
    replayClock.has = true;
    let count = 0;
    while (count < points.length && points[count]!.tSec <= sample.tSec) count += 1;
    if (count !== drawn.current) {
      drawn.current = count;
      path.geometry.setDrawRange(0, count);
      ribbon.mesh.geometry.setDrawRange(0, Math.max(0, count - 1) * 6);
      ribbon.shadow.geometry.setDrawRange(0, count);
    }
    if (light.current) light.current.position.copy(sunDir).multiplyScalar(6);
    const camAlt = camera.position.length() - 1;
    const markerScale = 0.05 * Math.min(1.8, Math.max(0.85, camera.position.length() / 2.4));
    // Starship shrinks toward the pad-model scale (×6 exaggeration) as the camera drops below ~160 km, so close-ups match the tower.
    const padScale = (123 * PAD_EXAGGERATION) / 6371000;
    const closeK = starship ? Math.min(1, Math.max(0, (camAlt - 0.004) / (0.025 - 0.004))) : 1;
    const closeEase = closeK * closeK * (3 - 2 * closeK);
    const scale = starship ? padScale + (markerScale - padScale) * closeEase : markerScale;
    flicker.current = 0.82 + Math.random() * 0.36;
    if (ship.current) {
      const pos = liftVec(shipPoint.lat, shipPoint.lon, sample.altKm);
      ship.current.position.copy(pos);
      ship.current.scale.setScalar(scale);
      const ahead = Math.max(3, Math.abs(sample.tSec) * 0.08);
      const next = trackPointAt(points, sample.tSec + ahead);
      dir.copy(liftVec(next.lat, next.lon, sampleReplay(profile, sample.tSec + ahead).altKm)).sub(pos);
      if (t < 0.5 || dir.lengthSq() < 1e-12) dir.copy(pos);
      dir.normalize();
      travel.copy(dir);
      if (sample.flip) dir.negate();
      quat.setFromUnitVectors(UP, dir);
      ship.current.quaternion.slerp(quat, t < 1 ? 1 : Math.min(1, delta * 4));
      if (lower.current) lower.current.visible = t < profile.separationSec;
      if (lowerPlume.current) {
        const igniting = t >= -3 && t < 0;
        const burning = t >= 0 && t < ignite.lowerOff;
        lowerPlume.current.visible = igniting || burning;
        const throttle = igniting ? (t + 3) / 3 : 1;
        lowerPlume.current.scale.set(throttle, throttle * flicker.current * (starship ? 1.3 : 1), throttle);
      }
      if (upperPlume.current) {
        upperPlume.current.visible = t >= ignite.upperOn && t < ignite.upperOff && !sample.reentry;
        upperPlume.current.scale.set(0.7, 0.8 * flicker.current, 0.7);
      }
    }
    if (booster.current) {
      const show = sample.separated && t <= profile.boosterEndSec + 8;
      booster.current.visible = show;
      arc.line.visible = sample.separated && t <= profile.boosterEndSec + 30;
      if (show) {
        const progress = boosterProgress(profile, sample.tSec);
        const pos = boosterArc(geo.sep, geo.land, progress);
        booster.current.position.copy(pos);
        booster.current.scale.setScalar(scale);
        const next = boosterArc(geo.sep, geo.land, Math.min(1, progress + 0.02));
        dir.copy(next).sub(pos);
        const radial = pos.clone().normalize();
        if (progress > 0.82 || dir.lengthSq() < 1e-12) dir.copy(radial);
        else dir.normalize().negate();
        quat.setFromUnitVectors(UP, dir.normalize());
        booster.current.quaternion.slerp(quat, Math.min(1, delta * 3));
        if (boosterPlume.current) {
          boosterPlume.current.visible = sample.boosterFlame || (progress > 0.9 && progress < 1);
          boosterPlume.current.scale.set(0.8, 0.7 * flicker.current, 0.8);
        }
        const step = Math.max(1, Math.round(progress * (arc.count - 1)) + 1);
        if (step !== arcDrawn.current) {
          arcDrawn.current = step;
          arc.line.geometry.setDrawRange(0, step);
        }
      }
    }
    // Exhaust and plasma particles: emitted from each burning nozzle (and around the ship during re-entry), then
    // drifting back, expanding and fading. Emission is time-based so the pool load is the same at any frame rate.
    {
      const dt = Math.min(delta, 0.05);
      fx.acc += dt * (lite ? 30 : 60);
      let budget = Math.floor(fx.acc);
      fx.acc -= budget;
      const speed = scale * 4;
      if (ship.current && budget > 0) {
        upTmp.copy(UP).applyQuaternion(ship.current.quaternion);
        if (lowerPlume.current?.visible) {
          emit(ship.current.position, upTmp.clone().negate(), speed, speed * 0.18, [1.0, 0.62, 0.28], 0.8, Math.min(2, budget));
          budget -= 2;
        }
        if (upperPlume.current?.visible && budget > 0) {
          nozzle.copy(ship.current.position).addScaledVector(upTmp, 0.62 * scale);
          emit(nozzle, upTmp.clone().negate(), speed * 0.8, speed * 0.12, [1.0, 0.78, 0.5], 0.6, 1);
          budget -= 1;
        }
        if (sample.reentry && budget > 0) {
          emit(ship.current.position, travel.clone().negate(), speed * 0.9, speed * 0.25, Math.random() < 0.5 ? [1.0, 0.42, 0.62] : [1.0, 0.55, 0.22], 0.7, Math.min(2, budget));
          budget -= 2;
        }
      }
      if (booster.current?.visible && boosterPlume.current?.visible && budget > 0) {
        upTmp.copy(UP).applyQuaternion(booster.current.quaternion);
        emit(booster.current.position, upTmp.clone().negate(), speed * 0.9, speed * 0.16, [1.0, 0.6, 0.3], 0.6, 1);
      }
      const position = fx.object.geometry.getAttribute("position") as THREE.BufferAttribute;
      const tint = fx.object.geometry.getAttribute("aColor") as THREE.BufferAttribute;
      let alive = false;
      for (let i = 0; i < fx.count; i += 1) {
        if (fx.age[i]! >= fx.life[i]!) {
          if (tint.getW(i) !== 0) tint.setW(i, 0);
          continue;
        }
        alive = true;
        fx.age[i] = fx.age[i]! + dt;
        const drag = 1 - dt * 1.6;
        fx.vel[i * 3] = fx.vel[i * 3]! * drag;
        fx.vel[i * 3 + 1] = fx.vel[i * 3 + 1]! * drag;
        fx.vel[i * 3 + 2] = fx.vel[i * 3 + 2]! * drag;
        position.setXYZ(i, position.getX(i) + fx.vel[i * 3]! * dt, position.getY(i) + fx.vel[i * 3 + 1]! * dt, position.getZ(i) + fx.vel[i * 3 + 2]! * dt);
        const fade = Math.pow(Math.max(0, 1 - fx.age[i]! / fx.life[i]!), 1.5);
        tint.setXYZW(i, fx.tint[i * 3]!, fx.tint[i * 3 + 1]!, fx.tint[i * 3 + 2]!, fade * 0.9);
      }
      fx.object.visible = alive;
      position.needsUpdate = true;
      tint.needsUpdate = true;
      (fx.object.material as THREE.ShaderMaterial).uniforms.uScale!.value = (lite ? 6 : 8) * dpr;
      // Re-entry glow: a flickering plasma sheath around the ship, and a dimmer one on the descending booster.
      if (glow.current) {
        const on = Boolean(sample.reentry && ship.current && !vehicles);
        glow.current.visible = on;
        if (on && ship.current) {
          glow.current.position.copy(ship.current.position).addScaledVector(travel, scale * 0.3);
          glow.current.scale.setScalar(scale * (0.42 + 0.08 * flicker.current));
          (glow.current.material as THREE.MeshBasicMaterial).opacity = 0.5 * flicker.current;
        }
      }
      if (boosterGlow.current) {
        const progress = sample.separated ? boosterProgress(profile, sample.tSec) : 0;
        const on = Boolean(booster.current?.visible) && progress > 0.55 && progress < 0.86 && !sample.boosterFlame;
        boosterGlow.current.visible = on;
        if (on && booster.current) {
          boosterGlow.current.position.copy(booster.current.position);
          boosterGlow.current.scale.setScalar(scale * (0.3 + 0.06 * flicker.current));
          (boosterGlow.current.material as THREE.MeshBasicMaterial).opacity = 0.35 * flicker.current;
        }
      }
    }
    if (vehicles) {
      const altFrac = Math.min(1, Math.max(0, sample.altKm / 70));
      const plumeScale = 1 + altFrac * 1.6;
      vehicles.plumeMats.forEach((mat, i) => {
        mat.uniforms.uTime!.value = now;
        mat.uniforms.uAlt!.value = i === 1 ? Math.min(1, altFrac + 0.35) : altFrac;
      });
      if (lowerPlume.current?.visible) lowerPlume.current.scale.set(plumeScale, 0.9 + 0.25 * flicker.current + altFrac * 0.5, plumeScale);
      if (upperPlume.current?.visible) upperPlume.current.scale.set(0.85 + altFrac * 1.3, 0.8 * flicker.current, 0.85 + altFrac * 1.3);
      // Flaps work during re-entry, flip and landing; grid fins steer the booster on the way back.
      const flapAngle = sample.reentry || sample.flip ? 0.45 + 0.18 * Math.sin(now * 1.7) : 0.05;
      vehicles.stackShip.flaps.forEach((flap, i) => {
        flap.rotation.z = (i % 2 === 0 ? 1 : -1) * flapAngle;
      });
      const finAngle = sample.separated ? 0.25 * Math.sin(now * 2.2) : 0;
      vehicles.stackBooster.gridFins.forEach((fin) => {
        fin.rotation.z = finAngle;
      });
      vehicles.returning.gridFins.forEach((fin) => {
        fin.rotation.z = finAngle;
      });
      // Tower only when the camera is close and the flight is at the pad (terminal count, liftoff, catches).
      const nearPad = t < 25 || (profile.boosterReturn === "catch" && Math.abs(t - profile.boosterEndSec) < 40) || t > profile.durationSec - 70;
      const towerOn = camAlt < 0.03 && nearPad;
      if (towerRoot.current) {
        towerRoot.current.visible = towerOn;
        towerRoot.current.scale.setScalar(scale);
      }
      // Steam and dust cloud at the pad from ignition to about T+22 s.
      const cloudOn = t >= -3 && t < 22;
      vehicles.cloud.visible = cloudOn;
      if (cloudOn) {
        const age = Math.max(0, t + 3) / 25;
        const spread = scale * (0.25 + age * 1.8);
        const pos = vehicles.cloud.geometry.getAttribute("position") as THREE.BufferAttribute;
        const tint = vehicles.cloud.geometry.getAttribute("aColor") as THREE.BufferAttribute;
        const base = geo.pad.position;
        const up = base.clone().normalize();
        const east = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), up);
        if (east.lengthSq() < 1e-8) east.set(1, 0, 0);
        east.normalize();
        const north = new THREE.Vector3().crossVectors(up, east).normalize();
        for (let i = 0; i < vehicles.cloudCount; i += 1) {
          const dx = vehicles.cloudDirs[i * 3]!;
          const dy = vehicles.cloudDirs[i * 3 + 1]!;
          const dz = vehicles.cloudDirs[i * 3 + 2]!;
          const px = base.x + (east.x * dx + north.x * dz) * spread + up.x * dy * spread * 0.6;
          const py = base.y + (east.y * dx + north.y * dz) * spread + up.y * dy * spread * 0.6;
          const pz = base.z + (east.z * dx + north.z * dz) * spread + up.z * dy * spread * 0.6;
          pos.setXYZ(i, px, py, pz);
          const fade = Math.max(0, 1 - age) * (0.55 + 0.25 * flicker.current);
          tint.setXYZW(i, 0.92, 0.9, 0.86, fade);
        }
        pos.needsUpdate = true;
        tint.needsUpdate = true;
        (vehicles.cloud.material as THREE.ShaderMaterial).uniforms.uScale!.value = (lite ? 16 : 26) * dpr * Math.max(0.4, scale / 0.02);
      }
      if (hotFlash.current) {
        const hs = profile.events.find((event) => event.id === "hot-staging");
        const on = Boolean(hs && ship.current && t >= hs.tSec - 0.4 && t < hs.tSec + 2.2);
        hotFlash.current.visible = on;
        if (on && hs && ship.current) {
          const k = Math.min(1, Math.max(0, (t - hs.tSec + 0.4) / 2.6));
          hotFlash.current.position.copy(ship.current.position).addScaledVector(upTmp.copy(UP).applyQuaternion(ship.current.quaternion), STACK.shipBase * scale);
          hotFlash.current.scale.setScalar(scale * (0.08 + 0.22 * k) * flicker.current);
          (hotFlash.current.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9;
        }
      }
      // Auto camera shots, unless the user has touched the globe.
      if (autoCamera.gestureSeq !== autoCamera.seenGesture) {
        autoCamera.userTookOver = true;
        autoCamera.seenGesture = autoCamera.gestureSeq;
      }
      const confirmed = replayClock.sim || !replayClock.live || replayClock.liftoffConfirmed;
      const flying = confirmed && t >= 0;
      const shot = autoCameraShot(profile, t, confirmed);
      autoCamera.shot = shot;
      const subject = (shot === "boostback" || shot === "catch") && booster.current?.visible ? booster.current.position : ship.current ? ship.current.position : geo.pad.position;
      const up = subject.clone().normalize();
      const east = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), up);
      if (east.lengthSq() < 1e-8) east.set(1, 0, 0);
      east.normalize();
      const north = new THREE.Vector3().crossVectors(up, east).normalize();
      const dist = shot === "coast" ? Math.max(scale * 7, 0.08) : shot === "pad" ? Math.max(scale * 2.4, 0.0032) : Math.max(scale * 3.1, 0.004);
      const side = shot === "staging" || shot === "belly" || shot === "reentry" || shot === "ship-catch" ? north : east;
      const camPos = subject.clone().addScaledVector(side, dist).addScaledVector(up, dist * (shot === "pad" ? 0.18 : 0.32));
      if (shot === "chase") camPos.addScaledVector(travel, -dist * 0.55);
      if (camPos.length() < MIN_DIST) camPos.setLength(MIN_DIST);
      const look = subject.clone().addScaledVector(up, scale * (shot === "pad" ? 0.45 : 0.2));
      autoCamera.px = camPos.x; autoCamera.py = camPos.y; autoCamera.pz = camPos.z;
      autoCamera.tx = look.x; autoCamera.ty = look.y; autoCamera.tz = look.z;
      const plasmaOn = plasmaIntensity(profile, t);
      vehicles.plasma.visible = plasmaOn > 0.01 && Boolean(ship.current);
      vehicles.plasmaMat.uniforms.uTime!.value = now;
      vehicles.plasmaMat.uniforms.uIntensity!.value = plasmaOn * (0.85 + 0.15 * flicker.current);
      vehicles.wake.visible = !liteModel && plasmaOn > 0.02 && Boolean(ship.current);
      if (vehicles.wake.visible && ship.current) {
        vehicles.wake.position.copy(ship.current.position);
        vehicles.wake.quaternion.setFromUnitVectors(UP, travel.clone().negate());
        vehicles.wake.scale.set(scale * (1.1 + plasmaOn * 0.4), scale * (0.7 + plasmaOn * 0.9), scale * (1.1 + plasmaOn * 0.4));
        vehicles.wakeMat.uniforms.uTime!.value = now;
        vehicles.wakeMat.uniforms.uIntensity!.value = plasmaOn;
      }
      autoCamera.active = replayClock.active && autoCamera.enabled && !autoCamera.userTookOver;
    } else {
      autoCamera.active = false;
    }
    // Live-only effects: faster pad pulse in the terminal count, ignition flash and shockwave, celebration bursts.
    if (padPulse.current) {
      padPulse.current.visible = live && t < 4;
      if (live && t < 4) {
        const urgency = 1 - Math.min(1, Math.max(0, -t / 60));
        const phase = (now * (0.8 + urgency * 2.6)) % 1;
        padPulse.current.scale.setScalar(0.02 + phase * (0.05 + urgency * 0.03));
        (padPulse.current.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * (0.55 + urgency * 0.45);
      }
    }
    if (flash.current) {
      const on = live && t >= -3 && t < 3;
      flash.current.visible = on;
      if (on) {
        const k = t < 0 ? (t + 3) / 3 : 1 - t / 3;
        flash.current.scale.setScalar(0.006 + 0.03 * k * flicker.current);
        (flash.current.material as THREE.MeshBasicMaterial).opacity = Math.max(0, k);
      }
    }
    if (shock.current) {
      const on = live && t >= 0 && t < 4;
      shock.current.visible = on;
      if (on) {
        const k = t / 4;
        shock.current.scale.setScalar(0.01 + 0.17 * (1 - Math.pow(1 - k, 2)));
        (shock.current.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9;
      }
    }
    const prev = lastT.current;
    lastT.current = t;
    if (live && prev !== null && t > prev && t - prev < 30) {
      const crossed = (mark: number) => prev < mark && t >= mark;
      if (crossed(0)) fire(0, geo.pad.position, "warm", 36, 0.05, now);
      if (crossed(landingSec)) fire(1, booster.current?.visible ? booster.current.position : geo.booster.position, "gold", SPARKS_PER_BURST, 0.1, now);
      if (crossed(orbitSec) && ship.current) fire(2, ship.current.position, "gold", SPARKS_PER_BURST, 0.12, now);
    }
    if (!live && bursts.current.some(Boolean)) bursts.current = [null, null, null];
    let any = false;
    const position = sparks.geometry.getAttribute("position") as THREE.BufferAttribute;
    const tint = sparks.geometry.getAttribute("aColor") as THREE.BufferAttribute;
    bursts.current.forEach((burst, slot) => {
      const halo = halos.current[slot];
      if (!burst) {
        if (halo) halo.visible = false;
        return;
      }
      const age = (now - burst.start) / burst.life;
      if (age >= 1 || age < 0) {
        bursts.current[slot] = null;
        if (halo) halo.visible = false;
        for (let i = 0; i < SPARKS_PER_BURST; i += 1) tint.setW(slot * SPARKS_PER_BURST + i, 0);
        any = true;
        return;
      }
      any = true;
      const travel = (1 - Math.pow(1 - age, 3)) * burst.reach;
      const fade = Math.pow(1 - age, 1.6);
      for (let i = 0; i < SPARKS_PER_BURST; i += 1) {
        const at = slot * SPARKS_PER_BURST + i;
        position.setXYZ(at, burst.center.x + burst.dirs[i * 3]! * travel, burst.center.y + burst.dirs[i * 3 + 1]! * travel, burst.center.z + burst.dirs[i * 3 + 2]! * travel);
        const twinkle = 0.7 + 0.3 * Math.sin(now * 23 + i * 1.7);
        tint.setXYZW(at, burst.tint[i * 3]!, burst.tint[i * 3 + 1]!, burst.tint[i * 3 + 2]!, fade * twinkle);
      }
      if (halo) {
        halo.visible = true;
        halo.position.copy(burst.center);
        halo.quaternion.setFromUnitVectors(Z_AXIS, burst.center.clone().normalize());
        halo.scale.setScalar(0.01 + burst.halo * Math.min(1, age * 1.6));
        (halo.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - age * 1.4) * 0.85;
      }
    });
    sparks.visible = bursts.current.some(Boolean);
    if (any) {
      position.needsUpdate = true;
      tint.needsUpdate = true;
    }
    (sparks.material as THREE.ShaderMaterial).uniforms.uScale!.value = 9 * dpr;
  });
  return (
    <group>
      <ambientLight intensity={0.5} />
      <directionalLight ref={light} intensity={2.2} />
      <primitive object={ribbon.shadow} />
      <primitive object={ribbon.mesh} />
      <primitive object={path} />
      <primitive object={arc.line} />
      <primitive object={sparks} />
      <primitive object={fx.object} />
      {vehicles ? <primitive object={vehicles.wake} /> : null}
      <mesh ref={glow} visible={false}>
        <sphereGeometry args={[1, 16, 12]} />
        <meshBasicMaterial color="#ff6a5c" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <mesh ref={boosterGlow} visible={false}>
        <sphereGeometry args={[1, 12, 10]} />
        <meshBasicMaterial color="#ff9a4a" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <mesh position={geo.booster.position} quaternion={geo.booster.quaternion}>
        <ringGeometry args={[0.016, 0.024, 32]} />
        <meshBasicMaterial color="#ffb547" transparent opacity={0.9} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {geo.shipLands ? (
        <mesh position={geo.ship.position} quaternion={geo.ship.quaternion}>
          <ringGeometry args={[0.016, 0.024, 32]} />
          <meshBasicMaterial color={color} transparent opacity={0.9} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      ) : null}
      <mesh ref={padPulse} position={geo.pad.position} quaternion={geo.pad.quaternion} visible={false}>
        <ringGeometry args={[0.8, 1, 48]} />
        <meshBasicMaterial color="#ff5a4e" transparent opacity={0} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <mesh ref={shock} position={geo.pad.position} quaternion={geo.pad.quaternion} visible={false}>
        <ringGeometry args={[0.86, 1, 64]} />
        <meshBasicMaterial color="#ffe2b0" transparent opacity={0} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <mesh ref={flash} position={geo.pad.position} visible={false}>
        <sphereGeometry args={[1, 16, 12]} />
        <meshBasicMaterial color="#fff1c8" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      {[0, 1, 2].map((slot) => (
        <mesh key={slot} ref={(mesh) => { halos.current[slot] = mesh; }} visible={false}>
          <ringGeometry args={[0.9, 1, 64]} />
          <meshBasicMaterial color={slot === 0 ? "#ffd08a" : "#9ff3ff"} transparent opacity={0} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </mesh>
      ))}
      {vehicles ? (
        <group ref={towerRoot} position={geo.pad.position} quaternion={geo.pad.quaternion} visible={false}>
          <primitive object={vehicles.tower.group} position={[-0.2, 0, 0]} rotation={[Math.PI / 2, 0, 0]} />
        </group>
      ) : null}
      {vehicles ? <primitive object={vehicles.cloud} /> : null}
      <mesh ref={hotFlash} visible={false}>
        <sphereGeometry args={[1, 12, 10]} />
        <meshBasicMaterial color="#ffd2a0" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <group ref={ship}>
        {vehicles ? (
          <>
            <group ref={lower}>
              <primitive object={vehicles.stackBooster.group} />
              <group ref={lowerPlume} visible={false}>
                <mesh geometry={vehicles.plumeGeo} material={vehicles.plumeMats[0]} scale={[1, 0.42, 1]} />
              </group>
            </group>
            <primitive object={vehicles.stackShip.group} />
            <primitive object={vehicles.plasma} />
            <group ref={upperPlume} position={[0, STACK.shipBase, 0]} visible={false}>
              <mesh geometry={vehicles.plumeGeo} material={vehicles.plumeMats[1]} scale={[0.8, 0.3, 0.8]} />
            </group>
          </>
        ) : (
          <>
            <group ref={lower}>
              <mesh geometry={parts.body} material={parts.hull} position={[0, 0.31, 0]} scale={[1, 0.62, 1]} />
              <mesh geometry={parts.fin} material={parts.dark} position={[0, 0.07, 0]} />
              <mesh geometry={parts.fin} material={parts.dark} position={[0, 0.07, 0]} rotation={[0, Math.PI / 2, 0]} />
              <Plume parts={parts} plumeRef={lowerPlume} width={1} />
            </group>
            <mesh geometry={parts.body} material={parts.dark} position={[0, 0.655, 0]} scale={[1.03, 0.07, 1.03]} />
            <mesh geometry={parts.body} material={parts.hull} position={[0, 0.79, 0]} scale={[1, 0.2, 1]} />
            <mesh geometry={parts.nose} material={parts.hull} position={[0, 0.96, 0]} scale={[1, 0.14, 1]} />
            <Plume parts={parts} plumeRef={upperPlume} y={0.62} />
          </>
        )}
      </group>
      <group ref={booster} visible={false}>
        {vehicles ? (
          <>
            <primitive object={vehicles.returning.group} />
            <group ref={boosterPlume} visible={false}>
              <mesh geometry={vehicles.plumeGeo} material={vehicles.plumeMats[2]} scale={[0.8, 0.32, 0.8]} />
            </group>
          </>
        ) : (
          <>
            <mesh geometry={parts.body} material={parts.hull} position={[0, 0.31, 0]} scale={[1, 0.62, 1]} />
            <mesh geometry={parts.body} material={parts.dark} position={[0, 0.65, 0]} scale={[1.03, 0.06, 1.03]} />
            <mesh geometry={parts.fin} material={parts.dark} position={[0, 0.07, 0]} />
            <mesh geometry={parts.fin} material={parts.dark} position={[0, 0.07, 0]} rotation={[0, Math.PI / 2, 0]} />
            <Plume parts={parts} plumeRef={boosterPlume} width={0.9} />
          </>
        )}
      </group>
    </group>
  );
}

function corridorOf(points: TrackPoint[]) {
  const early = points.filter((point) => point.tSec <= 25 * 60);
  return early.length >= 6 ? early : points.slice(0, 48);
}

const smoothK = (a: number, b: number, x: number) => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const rigTmp = { dir: new THREE.Vector3(), target: new THREE.Vector3(), up: new THREE.Vector3() };

/** Earth-detail layers (pins, sites, labels, orbits, trails, pad models) hide once zoomed out toward the solar system. */
function EarthDetail({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const show = solarView.s < 0.12;
    if (g.visible !== show) g.visible = show;
  });
  return <group ref={ref}>{children}</group>;
}

function Rig({
  spin,
  focus,
  reduce,
  follow = false,
}: {
  spin: MutableRefObject<Spin>;
  focus: { lat: number; lon: number } | null;
  reduce: boolean;
  follow?: boolean;
}) {
  const { camera, size } = useThree();
  const focusKey = focus ? `${focus.lat.toFixed(3)},${focus.lon.toFixed(3)}` : "";
  const lastKey = useRef("");
  const sunStamp = useRef(0);
  const closeIn = useRef(false);
  const intro = useRef({ active: !introPlayed, t: 0, skip: false, yaw0: 0.4, startMs: 0 });
  /** Cinematic fly-to: rise, swing over and dive in (altitude eased in log space); any touch cancels it. */
  const fly = useRef<null | { t0: number; dur: number; yaw0: number; dyaw: number; pitch0: number; pitch1: number; h0: number; h1: number; bump: number }>(null);
  useFrame((_, delta) => {
    const state = spin.current;
    const cam = camera as THREE.PerspectiveCamera;
    // The fit uses the base FOV, so widening the lens in the horizon view never shifts the zoom limits.
    const tanV = Math.tan(THREE.MathUtils.degToRad(BASE_FOV / 2));
    const aspect = size.width / Math.max(1, size.height);
    // Fit the whole globe with ~9% margin on each side (portrait fits the width).
    // Landscape (e.g. iPad sideways) has less height, so leave more room for the top ticker and tab bar.
    const fill = aspect > 1 ? 0.7 : 0.82;
    const base = Math.sqrt(1 + 1 / Math.pow(fill * tanV * Math.min(1, aspect), 2));
    state.baseDist = base;
    // Solar-system range: past the globe view (d0) the zoom keeps going until the Sun and Neptune's orbit fit.
    const d0 = base * 1.12;
    const maxDist = Math.max(d0 * 8, (292 * 1.1) / (tanV * Math.min(1, aspect)));
    state.maxDist = maxDist;
    if (!state.ready) {
      state.dist = base;
      state.ready = true;
    }
    const now = Date.now();
    if (now - sunStamp.current > 2000) {
      sunStamp.current = now;
      updateSun(now);
      updateSolarFrame(now);
    }
    if (focus && focusKey !== lastKey.current) {
      lastKey.current = focusKey;
      state.holdUntil = now + 1800;
      state.hold = true;
      state.lastTouch = now;
      state.vYaw = 0;
      state.vPitch = 0;
      const target = viewAngles(focus.lat, focus.lon);
      if (reduce) {
        // Reduced motion: jump straight to the site, no swoop.
        state.yaw = target.yaw;
        state.pitch = target.pitch;
        fly.current = null;
      } else if (!(follow && replayClock.active)) {
        const sp0 = Math.sin(state.pitch);
        const sp1 = Math.sin(target.pitch);
        const dot = sp0 * sp1 * Math.cos(state.yaw - target.yaw) + Math.cos(state.pitch) * Math.cos(target.pitch);
        const ang = Math.acos(Math.max(-1, Math.min(1, dot)));
        const h0 = Math.max(MIN_DIST - 1, state.dist - 1);
        const h1 = Math.max(MIN_DIST - 1, Math.min(h0, base * 0.62 - 1));
        const peak = Math.min(base * 1.1 - 1, Math.max(h0, h1) * (1 + (2.4 * ang) / Math.PI) + (0.35 * ang) / Math.PI);
        const dyaw = ((((target.yaw - state.yaw + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
        const dur = (1.3 + (1.4 * ang) / Math.PI) * 1000;
        fly.current = { t0: now, dur, yaw0: state.yaw, dyaw, pitch0: state.pitch, pitch1: target.pitch, h0, h1, bump: Math.max(0, Math.log(Math.max(peak, 1e-6) / Math.max(h0, h1))) };
        state.holdUntil = now + dur + 2500;
      }
    }
    if (!focus) lastKey.current = "";
    const step = 1 - Math.pow(0.04, delta);
    // Flight-path preview: the camera flies to the pad, zooms in and then follows the rocket until the user drags.
    const chase = follow && replayClock.active && replayClock.has;
    if (!chase) closeIn.current = false;
    const it = intro.current;
    if (it.active && (reduce || focus || follow)) {
      it.active = false;
      introPlayed = true;
    }
    if (it.active) {
      if (it.startMs === 0) {
        it.startMs = now;
        it.yaw0 = state.yaw;
      }
      if (state.dragging || state.lastTouch > it.startMs) it.skip = true;
      it.t = Math.min(1, it.t + Math.min(delta, 0.05) / (it.skip ? 0.5 : 3.8));
      const k = Math.pow(1 - it.t, 3);
      state.dist = base * (1 + 0.95 * k);
      state.yaw = it.yaw0 + 1.5 * k;
      state.pitch = BASE_PITCH + 0.32 * k;
      if (it.t >= 1) {
        it.active = false;
        introPlayed = true;
        state.lastTouch = now - 2500;
      }
    } else if (state.dragging) {
      state.hold = false;
      state.lastTouch = now;
      fly.current = null;
    } else if (fly.current) {
      const f = fly.current;
      const k = Math.min(1, (now - f.t0) / f.dur);
      const s = k * k * k * (k * (k * 6 - 15) + 10);
      state.yaw = f.yaw0 + f.dyaw * s;
      state.pitch = f.pitch0 + (f.pitch1 - f.pitch0) * s;
      state.dist = 1 + Math.exp(Math.log(f.h0) + (Math.log(f.h1) - Math.log(f.h0)) * s + f.bump * Math.sin(Math.PI * k));
      state.lastTouch = now;
      if (k >= 1) fly.current = null;
    } else if (!reduce && !chase && Math.abs(state.vYaw) + Math.abs(state.vPitch) > 0.04 * Math.max(0.002, state.dist - 1)) {
      // Fling: after a swipe the globe keeps turning and eases to a stop.
      const dt = Math.min(delta, 0.05);
      state.yaw += state.vYaw * dt;
      state.pitch += state.vPitch * dt;
      const decay = Math.pow(0.025, dt);
      state.vYaw *= decay;
      state.vPitch *= decay;
      state.hold = false;
      state.lastTouch = now;
    } else if (focus && state.hold && now < state.holdUntil) {
      const target = viewAngles(focus.lat, focus.lon);
      state.yaw = lerpAngle(state.yaw, target.yaw, step);
      state.pitch += (target.pitch - state.pitch) * step;
      if (chase && !closeIn.current) state.dist += (base * 0.52 - state.dist) * step * 0.7;
    } else if (chase) {
      if (now - state.lastTouch > 2000) {
        const target = viewAngles(replayClock.lat, replayClock.lon);
        state.yaw = lerpAngle(state.yaw, target.yaw, step * 0.8);
        state.pitch += (target.pitch - state.pitch) * step * 0.8;
        if (!closeIn.current) {
          state.dist += (base * 0.52 - state.dist) * step * 0.7;
          if (Math.abs(state.dist - base * 0.52) < 0.2) closeIn.current = true;
        }
      }
    } else if (now - state.lastTouch > 2000) {
      // Idle: glide back to the base view and keep turning. The globe is geo-fixed and the sun is real, so
      // the camera orbits westward (yaw decreasing): continents travel left to right, as Earth turns eastward.
      state.hold = false;
      // Keep the user's zoom for 20 s after the last touch (60 s when zoomed in close), then ease back.
      if (now - state.lastTouch > (state.dist < 1.9 || state.dist > d0 * 1.05 ? 60000 : 20000)) {
        const back = 1 - Math.pow(0.18, delta);
        // From the solar-system view, glide home in log space so the return reads as one smooth zoom.
        if (state.dist > d0) state.dist = Math.exp(Math.log(state.dist) + (Math.log(base) - Math.log(state.dist)) * back * 0.6);
        else state.dist += (base - state.dist) * back;
        state.pitch += (BASE_PITCH - state.pitch) * back;
      }
      if (!reduce) state.yaw -= delta * 0.12 * nearScale(state.dist) * (1 - 0.75 * solarView.s);
    }
    state.dist = Math.max(MIN_DIST, Math.min(intro.current.active ? base * 2.1 : maxDist, state.dist));
    const dist = state.dist;
    const solarS = !intro.current.active && dist > d0 ? Math.min(1, Math.log(dist / d0) / Math.log(maxDist / d0)) : 0;
    solarView.s = solarS;
    setSolarFar(solarS > 0.08);
    const pitch = Math.max(0.34, Math.min(2.2, state.pitch));
    state.pitch = pitch;
    const sp = Math.sin(pitch);
    const cp = Math.cos(pitch);
    const sy = Math.sin(state.yaw);
    const cy = Math.cos(state.yaw);
    const h = dist - 1;
    viewCenter.set(sp * sy, cp, sp * cy);
    viewState.alt = h;
    // Horizon view: below ~250 km the camera pivots around the point under the view centre and tilts north toward
    // the horizon, so at the lowest zoom the horizon and the glowing limb sit in the top fifth of the screen.
    const w = Math.min(1, Math.max(0, (0.04 - h) / 0.036));
    const ease = w * w * (3 - 2 * w);
    // Widen the lens as the camera drops into the horizon view: more ground and sky in frame, stronger perspective.
    const fov = BASE_FOV + 14 * ease;
    camFov.value = fov;
    let tilt = 0;
    if (ease > 0) {
      const dip = Math.sqrt(2 * Math.max(1e-6, h * 0.3));
      tilt = ease * Math.max(0, THREE.MathUtils.degToRad(90 - 0.6 * (fov / 2)) - dip);
    }
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);
    // South tangent at the view centre (direction of increasing pitch); north = -south.
    const tx = cp * sy;
    const ty = -sp;
    const tz = cp * cy;
    camera.position.set(viewCenter.x * (1 + h * ct) + tx * h * st, viewCenter.y * (1 + h * ct) + ty * h * st, viewCenter.z * (1 + h * ct) + tz * h * st);
    if (tilt > 0) camera.up.set(-tx * ct + viewCenter.x * st, -ty * ct + viewCenter.y * st, -tz * ct + viewCenter.z * st);
    else camera.up.set(0, 1, 0);
    camera.lookAt(viewCenter.x, viewCenter.y, viewCenter.z);
    let far = 60;
    if (solarS > 0) {
      // Solar-system view: the orbit turns to the ecliptic frame (same yaw/pitch, so dragging still works) and the
      // look-at point slides from Earth to the Sun. At s = 0 this is exactly the globe camera.
      const wDir = smoothK(0, 0.35, solarS);
      const wT = smoothK(0.3, 0.85, solarS);
      const F = solarFrame;
      rigTmp.dir.set(0, 0, 0).addScaledVector(F.e1, sp * sy).addScaledVector(F.n, cp).addScaledVector(F.e2, sp * cy);
      rigTmp.dir.multiplyScalar(wDir).addScaledVector(viewCenter, 1 - wDir);
      if (rigTmp.dir.lengthSq() < 1e-6) rigTmp.dir.copy(viewCenter);
      rigTmp.dir.normalize();
      rigTmp.target.copy(F.sun).multiplyScalar(wT);
      camera.position.copy(rigTmp.target).addScaledVector(rigTmp.dir, dist);
      rigTmp.up.set(0, 1 - wDir, 0).addScaledVector(F.n, wDir).normalize();
      camera.up.copy(rigTmp.up);
      camera.lookAt(rigTmp.target);
      far = 3 * dist + 960;
    }
    // Near plane follows the real altitude so the surface never clips when zoomed down to the pads.
    const near = solarS > 0 ? Math.max(0.05, dist * 0.02) : Math.max(0.0002, Math.min(0.05, (camera.position.length() - 1) * 0.3));
    if (Math.abs(cam.near - near) > near * 0.05 || Math.abs(cam.fov - fov) > 0.02 || Math.abs(cam.far - far) > far * 0.02) {
      cam.near = near;
      cam.far = far;
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    const zoom = dist / base;
    lineUniform.value = Math.max(0, Math.min(1, (1 - zoom) / 0.6));
    // Auto camera: ease toward the shot chosen by the replay, unless the user took over.
    if (autoCamera.gestureSeq !== autoCamera.seenGesture) {
      autoCamera.userTookOver = true;
      autoCamera.seenGesture = autoCamera.gestureSeq;
    }
    const autoOn = autoCamera.active && autoCamera.enabled && !autoCamera.userTookOver && replayClock.active;
    if (autoOn) {
      const k = reduce ? 1 : 1 - Math.pow(0.02, Math.min(delta, 0.05));
      camera.position.lerp(rigTmp.dir.set(autoCamera.px, autoCamera.py, autoCamera.pz), k);
      if (camera.position.length() < MIN_DIST) camera.position.setLength(MIN_DIST);
      camera.up.set(0, 1, 0);
      camera.lookAt(autoCamera.tx, autoCamera.ty, autoCamera.tz);
      state.lastTouch = now;
      const autoNear = Math.max(0.00002, Math.min(0.05, (camera.position.length() - 1) * 0.3));
      if (Math.abs(cam.near - autoNear) > autoNear * 0.05) {
        cam.near = autoNear;
        cam.updateProjectionMatrix();
      }
    }
  });
  return null;
}


const ISS_INC = (51.6 * Math.PI) / 180;
const STARLINK_INC = (53 * Math.PI) / 180;
const EARTH_RATE = 7.2921159e-5;
/** Illustrative time warp so the orbits visibly move (real ISS lap = 92.7 min; here about 3 min). */
const WARP = 30;

function ringPositions(inc: number, radius: number, steps = 160) {
  const out = new Float32Array((steps + 1) * 3);
  for (let i = 0; i <= steps; i += 1) {
    const u = (i / steps) * Math.PI * 2;
    out[i * 3] = Math.cos(u) * radius;
    out[i * 3 + 1] = Math.sin(u) * Math.sin(inc) * radius;
    out[i * 3 + 2] = Math.sin(u) * Math.cos(inc) * radius;
  }
  return out;
}

function makeRing(inc: number, radius: number, color: string, opacity: number) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(ringPositions(inc, radius), 3));
  const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false }));
  line.frustumCulled = false;
  return line;
}

/** Thin animated ISS orbit with a moving dot (circular 51.6 deg, 92.7 min, 420 km) and a short Starlink train (53 deg, 550 km). Illustrative. */
function Orbits() {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const lastProject = useRef(0);
  const scratch = useMemo(() => ({ v: new THREE.Vector3(), w: new THREE.Vector3(), d: new THREE.Vector3() }), []);
  const issGroup = useRef<THREE.Group>(null);
  const trainGroup = useRef<THREE.Group>(null);
  const issDot = useRef<THREE.Mesh>(null);
  const issR = 1 + 420 / 6371;
  const trainR = 1 + 550 / 6371;
  const TRAIN = 14;
  const parts = useMemo(() => {
    const issLine = makeRing(ISS_INC, issR, "#9fe9ff", 0.34);
    const trainLine = makeRing(STARLINK_INC, trainR, "#cfe6ff", 0.12);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(TRAIN * 3), 3));
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({ color: "#eaf6ff", size: 2.4, sizeAttenuation: false, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }));
    points.frustumCulled = false;
    return { issLine, trainLine, points, geometry };
  }, [issR, trainR]);
  useEffect(
    () => () => {
      for (const object of [parts.issLine, parts.trainLine, parts.points]) {
        object.geometry.dispose();
        (object.material as THREE.Material).dispose();
      }
      orbitScreen.clear();
    },
    [parts],
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * WARP;
    if (issGroup.current) issGroup.current.rotation.y = 0.9 - EARTH_RATE * t;
    if (trainGroup.current) trainGroup.current.rotation.y = 2.3 - EARTH_RATE * t;
    const u = 1.1 + ((Math.PI * 2) / (92.68 * 60)) * t;
    if (issDot.current) issDot.current.position.set(Math.cos(u) * issR, Math.sin(u) * Math.sin(ISS_INC) * issR, Math.sin(u) * Math.cos(ISS_INC) * issR);
    const attribute = parts.geometry.getAttribute("position") as THREE.BufferAttribute;
    const u0 = 4.0 + ((Math.PI * 2) / (95.6 * 60)) * t;
    for (let k = 0; k < TRAIN; k += 1) {
      const a = u0 - k * 0.011;
      attribute.setXYZ(k, Math.cos(a) * trainR, Math.sin(a) * Math.sin(STARLINK_INC) * trainR, Math.sin(a) * Math.cos(STARLINK_INC) * trainR);
    }
    attribute.needsUpdate = true;
    // Highlight the tapped object and keep screen positions fresh for tap hit-testing.
    const pick = getOrbitPick();
    const glow = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 4);
    const pointMaterial = parts.points.material as THREE.PointsMaterial;
    pointMaterial.size = pick === "starlink" ? 3.6 + glow * 1.4 : 2.4;
    pointMaterial.color.set(pick === "starlink" ? "#ffffff" : "#eaf6ff");
    if (issDot.current) issDot.current.scale.setScalar(pick === "iss" ? 1.5 + glow * 0.5 : 1);
    const now = Date.now();
    if (now - lastProject.current < 80 || !issGroup.current || !trainGroup.current || !issDot.current) return;
    lastProject.current = now;
    camera.updateMatrixWorld();
    const cam = camera.position;
    const camC = cam.lengthSq() - 1;
    const visible = (p: THREE.Vector3) => {
      // Hidden if the segment camera -> point enters the unit Earth sphere first.
      scratch.d.copy(p).sub(cam);
      const a = scratch.d.lengthSq();
      const b = 2 * cam.dot(scratch.d);
      const disc = b * b - 4 * a * camC;
      if (disc <= 0) return true;
      const t1 = (-b - Math.sqrt(disc)) / (2 * a);
      return !(t1 > 0 && t1 < 1);
    };
    const toScreen = (p: THREE.Vector3) => {
      scratch.w.copy(p).project(camera);
      return { x: (scratch.w.x * 0.5 + 0.5) * size.width, y: (-scratch.w.y * 0.5 + 0.5) * size.height };
    };
    const iss: { x: number; y: number }[] = [];
    issDot.current.getWorldPosition(scratch.v);
    if (visible(scratch.v)) iss.push(toScreen(scratch.v));
    trainGroup.current.updateMatrixWorld();
    const train: { x: number; y: number }[] = [];
    for (let k = 0; k < TRAIN; k += 1) {
      scratch.v.fromBufferAttribute(attribute, k).applyMatrix4(trainGroup.current.matrixWorld);
      if (visible(scratch.v)) train.push(toScreen(scratch.v));
    }
    orbitScreen.set("iss", iss);
    orbitScreen.set("starlink", train);
  });
  return (
    <group>
      <group ref={issGroup}>
        <primitive object={parts.issLine} />
        <mesh ref={issDot}>
          <sphereGeometry args={[0.011, 10, 10]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
      </group>
      <group ref={trainGroup}>
        <primitive object={parts.trainLine} />
        <primitive object={parts.points} />
      </group>
    </group>
  );
}

/** Pulsing markers on every pad with an upcoming launch, colour-coded by how soon (gold <24 h, ice <7 d, steel later). One instanced draw each. */
function LiveSites({ sites, spin }: { sites: LaunchSummary[]; spin: MutableRefObject<Spin> }) {
  const data = useMemo(() => {
    const now = Date.now();
    const best = new Map<number, { launch: LaunchSummary; net: number }>();
    for (const launch of sites) {
      const net = Date.parse(launch.net);
      if (!Number.isFinite(net) || net < now - 20 * 60 * 1000 || !Number.isFinite(launch.pad.latitude) || !Number.isFinite(launch.pad.longitude)) continue;
      const current = best.get(launch.pad.id);
      if (!current || net < current.net) best.set(launch.pad.id, { launch, net });
    }
    const list = [...best.values()].slice(0, 60).map(({ launch, net }, index) => {
      const hours = (net - now) / 3600000;
      const color = new THREE.Color(hours <= 24 ? "#ffd08a" : hours <= 168 ? "#8fe3ff" : "#6f9fc2");
      const p = latLonToVec(launch.pad.latitude, launch.pad.longitude, 1.006);
      const position = new THREE.Vector3(p.x, p.y, p.z);
      const unit = position.clone().normalize();
      const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), unit);
      return { position, unit, quaternion, color, speed: hours <= 24 ? 1.5 : hours <= 168 ? 0.95 : 0.55, offset: (index * 0.37) % 1 };
    });
    return list;
  }, [sites]);
  const meshes = useMemo(() => {
    const material = (opacity: number) => new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.009, 0.0125, 28), material(0.9), Math.max(1, data.length));
    const cores = new THREE.InstancedMesh(new THREE.CircleGeometry(0.0065, 14), material(1), Math.max(1, data.length));
    const m = new THREE.Matrix4();
    const unit = new THREE.Vector3(1, 1, 1);
    data.forEach((item, index) => {
      m.compose(item.position, item.quaternion, unit);
      cores.setMatrixAt(index, m);
      cores.setColorAt(index, item.color);
    });
    rings.count = data.length;
    cores.count = data.length;
    rings.frustumCulled = false;
    cores.frustumCulled = false;
    return { rings, cores };
  }, [data]);
  useEffect(
    () => () => {
      for (const mesh of [meshes.rings, meshes.cores]) {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
        mesh.dispose();
      }
    },
    [meshes],
  );
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), s: new THREE.Vector3(), c: new THREE.Color() }), []);
  useFrame(({ clock, camera }) => {
    if (!data.length) return;
    const state = spin.current;
    const zoom = Math.max(0.55, Math.min(1.9, state.dist / Math.max(1, state.baseDist || 3.5))) * nearScale(state.dist);
    const t = clock.elapsedTime;
    const lift = markerRadius(0.006, state.dist);
    data.forEach((item, index) => {
      const phase = (t * item.speed * 0.5 + item.offset) % 1;
      // Ground-hugging up close and hidden once behind the horizon.
      const fade = horizonFade(item.unit, camera.position);
      item.position.copy(item.unit).multiplyScalar(lift);
      tmp.s.setScalar(Math.max(1e-4, fade));
      tmp.m.compose(item.position, item.quaternion, tmp.s);
      meshes.cores.setMatrixAt(index, tmp.m);
      tmp.s.setScalar(Math.max(1e-4, (0.7 + phase * 2.6) * zoom * fade));
      tmp.m.compose(item.position, item.quaternion, tmp.s);
      meshes.rings.setMatrixAt(index, tmp.m);
      tmp.c.copy(item.color).multiplyScalar(Math.pow(1 - phase, 1.4) * 1.1);
      meshes.rings.setColorAt(index, tmp.c);
    });
    meshes.rings.instanceMatrix.needsUpdate = true;
    if (meshes.rings.instanceColor) meshes.rings.instanceColor.needsUpdate = true;
    if (meshes.cores.instanceMatrix) meshes.cores.instanceMatrix.needsUpdate = true;
    if (meshes.cores.instanceColor) meshes.cores.instanceColor.needsUpdate = true;
  });
  return (
    <group>
      <primitive object={meshes.rings} />
      <primitive object={meshes.cores} />
    </group>
  );
}

/** Launch Bases mode: vivid pinging beacons for every known orbital launch base (red major hubs, emerald active/emerging bases). */
const TIER_STYLE = {
  major: { color: "#ff2d46", size: 1.55, ping: 1.25 },
  medium: { color: "#22e58b", size: 1.2, ping: 1.1 },
  small: { color: "#10d876", size: 0.95, ping: 0.9 },
} as const;

function BaseMarkers({ spin }: { spin: MutableRefObject<Spin> }) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const data = useMemo(
    () =>
      LAUNCH_BASES.map((base, index) => {
        const p = latLonToVec(base.lat, base.lon, 1.004);
        const position = new THREE.Vector3(p.x, p.y, p.z);
        const style = TIER_STYLE[base.cadenceTier];
        return {
          id: base.id,
          position,
          unit: position.clone().normalize(),
          quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), position.clone().normalize()),
          color: new THREE.Color(style.color),
          size: style.size,
          ping: style.ping,
          offset: (index * 0.61803) % 1,
          speed: base.cadenceTier === "major" ? 0.75 : 0.6,
        };
      }),
    [],
  );
  const meshes = useMemo(() => {
    const material = () => new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const halos = new THREE.InstancedMesh(new THREE.CircleGeometry(0.0125, 24), material(), data.length);
    const cores = new THREE.InstancedMesh(new THREE.CircleGeometry(0.0062, 20), material(), data.length);
    const hearts = new THREE.InstancedMesh(new THREE.CircleGeometry(0.0026, 12), material(), data.length);
    const rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.0098, 0.0122, 36), material(), data.length);
    const pingA = new THREE.InstancedMesh(new THREE.RingGeometry(0.0085, 0.0104, 40), material(), data.length);
    const pingB = new THREE.InstancedMesh(new THREE.RingGeometry(0.0085, 0.0104, 40), material(), data.length);
    const pick = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 48), material());
    const white = new THREE.Color("#ffffff");
    const soft = new THREE.Color();
    data.forEach((item, index) => {
      halos.setColorAt(index, soft.copy(item.color).multiplyScalar(0.32));
      cores.setColorAt(index, item.color);
      hearts.setColorAt(index, soft.copy(item.color).lerp(white, 0.7));
      rings.setColorAt(index, item.color);
      pingA.setColorAt(index, item.color);
      pingB.setColorAt(index, item.color);
    });
    for (const mesh of [halos, cores, hearts, rings, pingA, pingB, pick]) mesh.frustumCulled = false;
    pick.visible = false;
    return { halos, cores, hearts, rings, pingA, pingB, pick };
  }, [data]);
  useEffect(
    () => () => {
      for (const mesh of [meshes.halos, meshes.cores, meshes.hearts, meshes.rings, meshes.pingA, meshes.pingB, meshes.pick]) {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
      for (const mesh of [meshes.halos, meshes.cores, meshes.hearts, meshes.rings, meshes.pingA, meshes.pingB]) mesh.dispose();
      baseScreen.clear();
    },
    [meshes],
  );
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), s: new THREE.Vector3(), v: new THREE.Vector3(), cam: new THREE.Vector3(), c: new THREE.Color() }), []);
  const lastProject = useRef(0);
  useFrame(({ clock }) => {
    const w = modeUniform.value.z;
    const on = w > 0.02;
    for (const mesh of [meshes.halos, meshes.cores, meshes.hearts, meshes.rings, meshes.pingA, meshes.pingB]) mesh.visible = on;
    if (!on) {
      meshes.pick.visible = false;
      if (baseScreen.size) baseScreen.clear();
      return;
    }
    (meshes.halos.material as THREE.MeshBasicMaterial).opacity = w;
    (meshes.cores.material as THREE.MeshBasicMaterial).opacity = w;
    (meshes.hearts.material as THREE.MeshBasicMaterial).opacity = w;
    (meshes.rings.material as THREE.MeshBasicMaterial).opacity = w * 0.95;
    (meshes.pingA.material as THREE.MeshBasicMaterial).opacity = w;
    (meshes.pingB.material as THREE.MeshBasicMaterial).opacity = w;
    const state = spin.current;
    const zoomAll = Math.max(0.7, Math.min(1.9, state.dist / Math.max(1, state.baseDist || 3.5))) * nearScale(state.dist);
    const t = clock.elapsedTime;
    const selected = getGlobePrefs().base;
    const lift = markerRadius(0.004, state.dist);
    data.forEach((item, index) => {
      // Ground-hugging up close; shrinks away once behind the horizon (tilted close-up view).
      const fade = horizonFade(item.unit, camera.position);
      item.position.copy(item.unit).multiplyScalar(lift);
      const zoom = zoomAll * Math.max(1e-4, fade);
      const pulse = 1 + 0.12 * Math.sin(t * 3 + index * 1.3);
      tmp.s.setScalar(item.size * zoom);
      tmp.m.compose(item.position, item.quaternion, tmp.s);
      meshes.cores.setMatrixAt(index, tmp.m);
      meshes.hearts.setMatrixAt(index, tmp.m);
      tmp.s.setScalar(item.size * zoom * pulse);
      tmp.m.compose(item.position, item.quaternion, tmp.s);
      meshes.halos.setMatrixAt(index, tmp.m);
      meshes.rings.setMatrixAt(index, tmp.m);
      // Two concentric sonar pings expanding outward and fading, half a cycle apart.
      for (const [mesh, shift] of [[meshes.pingA, 0], [meshes.pingB, 0.5]] as const) {
        const phase = (t * item.speed + item.offset + shift) % 1;
        tmp.s.setScalar(item.size * zoom * item.ping * (1 + phase * 2.6));
        tmp.m.compose(item.position, item.quaternion, tmp.s);
        mesh.setMatrixAt(index, tmp.m);
        mesh.setColorAt(index, tmp.c.copy(item.color).multiplyScalar(Math.pow(1 - phase, 1.5) * 1.25));
      }
      if (item.id === selected) {
        const phase = (t * 0.9) % 1;
        meshes.pick.visible = true;
        meshes.pick.position.copy(item.position);
        meshes.pick.quaternion.copy(item.quaternion);
        meshes.pick.scale.setScalar((0.016 + phase * 0.03) * zoom * item.size);
        (meshes.pick.material as THREE.MeshBasicMaterial).color.copy(item.color);
        (meshes.pick.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * w;
      }
    });
    if (!selected || !data.some((item) => item.id === selected)) meshes.pick.visible = false;
    for (const mesh of [meshes.halos, meshes.cores, meshes.hearts, meshes.rings, meshes.pingA, meshes.pingB]) mesh.instanceMatrix.needsUpdate = true;
    for (const mesh of [meshes.pingA, meshes.pingB]) if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    // Screen positions for tap hit-testing (a few times a second is plenty).
    const now = Date.now();
    if (now - lastProject.current > 80 && getGlobePrefs().mode === "bases") {
      lastProject.current = now;
      camera.updateMatrixWorld();
      const dist = camera.position.length();
      tmp.cam.copy(camera.position).divideScalar(Math.max(1e-6, dist));
      for (const item of data) {
        const front = horizonFade(item.unit, camera.position) > 0.3;
        tmp.v.copy(item.position).project(camera);
        baseScreen.set(item.id, { x: (tmp.v.x * 0.5 + 0.5) * size.width, y: (-tmp.v.y * 0.5 + 0.5) * size.height, on: front });
      }
    }
  });
  return (
    <group>
      <primitive object={meshes.halos} />
      <primitive object={meshes.pingA} />
      <primitive object={meshes.pingB} />
      <primitive object={meshes.rings} />
      <primitive object={meshes.cores} />
      <primitive object={meshes.hearts} />
      <primitive object={meshes.pick} />
    </group>
  );
}

/** "Can I see it?" spot: a green dot with a slow pulsing ring, sized like the other markers. */
function ObserverMarker({ spin }: { spin: MutableRefObject<Spin> }) {
  const group = useRef<THREE.Group>(null);
  const camera = useThree((state) => state.camera);
  const ring = useRef<THREE.Mesh>(null);
  const [dot, halo] = useMemo(
    () => [
      new THREE.MeshBasicMaterial({ color: "#9dffb8", transparent: true, depthWrite: false, toneMapped: false }),
      new THREE.MeshBasicMaterial({ color: "#9dffb8", transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
    ],
    [],
  );
  useFrame(({ clock }) => {
    const g = group.current;
    if (!g) return;
    g.visible = observerPoint.on;
    if (!observerPoint.on) return;
    const state = spin.current;
    const v = latLonToVec(observerPoint.lat, observerPoint.lon, markerRadius(0.002, state.dist));
    g.position.set(v.x, v.y, v.z);
    g.lookAt(v.x * 2, v.y * 2, v.z * 2);
    const fade = horizonFade(g.position.clone().normalize(), camera.position);
    const scale = Math.max(0.55, Math.min(1.9, state.dist / Math.max(1, state.baseDist || 3.5))) * nearScale(state.dist);
    g.scale.setScalar(Math.max(1e-6, scale * 0.012 * fade));
    const phase = (clock.elapsedTime * 0.6) % 1;
    if (ring.current) ring.current.scale.setScalar(1 + phase * 2.2);
    halo.opacity = 0.6 * (1 - phase);
  });
  return (
    <group ref={group} renderOrder={6}>
      <mesh material={dot}>
        <circleGeometry args={[0.8, 20]} />
      </mesh>
      <mesh ref={ring} material={halo}>
        <ringGeometry args={[1, 1.25, 32]} />
      </mesh>
    </group>
  );
}

/**
 * Starbase pads in 3D below ~40 km: simplified tower (146 m, chopsticks), launch mount and, per the readiness data,
 * the booster and ship on the mount. Positions are Launch Library 2's Orbital Launch Mount A/B; shapes are stylised
 * and enlarged so they read from 16 km up. Skipped on low-memory devices.
 */
const STARBASE_PADS = [
  { id: "pad1", lat: 25.9961646, lon: -97.1544529 },
  { id: "pad2", lat: 25.996603, lon: -97.158251 },
] as const;
const PAD_EXAGGERATION = 6;
const PAD_SHOW_ALT = 40 / 6371;

function padVehicles() {
  const plan = currentReadiness;
  if (!/starbase/i.test(plan.site)) return { pad: null as string | null, booster: false, ship: false };
  const text = plan.note + " " + plan.milestones.map((item) => item.label + " " + item.detail).join(" ");
  const pad = /Pad 2/.test(text) ? "pad2" : /Pad 1/.test(text) ? "pad1" : null;
  const done = plan.milestones.filter((item) => item.status === "done").map((item) => item.label);
  return {
    pad,
    booster: done.some((label) => /booster/i.test(label) && /(rollout|pad|mount)/i.test(label)),
    ship: done.some((label) => /stack/i.test(label)),
  };
}

function PadModels() {
  const camera = useThree((state) => state.camera);
  const group = useRef<THREE.Group>(null);
  const light = useRef<THREE.DirectionalLight>(null);
  const enabled = useMemo(() => !isLite(), []);
  const models = useMemo(() => {
    if (!enabled) return null;
    const steel = new THREE.MeshLambertMaterial({ color: "#c9d0d8", emissive: "#0b0f14" });
    const tower = new THREE.MeshLambertMaterial({ color: "#5d656f", emissive: "#07090c" });
    const dark = new THREE.MeshLambertMaterial({ color: "#2a3038", emissive: "#050608" });
    const geo = {
      tower: new THREE.BoxGeometry(10, 146, 10),
      arm: new THREE.BoxGeometry(32, 3, 2.4),
      leg: new THREE.BoxGeometry(2, 14, 2),
      table: new THREE.CylinderGeometry(11, 11, 6, 20),
      booster: new THREE.CylinderGeometry(4.5, 4.5, 72, 20),
      ship: new THREE.CylinderGeometry(4.5, 4.5, 40, 20),
      nose: new THREE.ConeGeometry(4.5, 12, 20),
    };
    const vehicles = padVehicles();
    const pads = STARBASE_PADS.map((pad) => {
      const p = latLonToVec(pad.lat, pad.lon, 1.000042);
      const up = new THREE.Vector3(p.x, p.y, p.z).normalize();
      const east = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), up).normalize();
      const third = new THREE.Vector3().crossVectors(east, up).normalize();
      const root = new THREE.Group();
      root.position.set(p.x, p.y, p.z);
      root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(east, up, third));
      root.scale.setScalar(PAD_EXAGGERATION / 6371000);
      const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
        const mesh = new THREE.Mesh(g, m);
        mesh.position.set(x, y, z);
        root.add(mesh);
      };
      add(geo.tower, tower, -24, 73, 0);
      add(geo.arm, dark, -8, 108, 4.5);
      add(geo.arm, dark, -8, 108, -4.5);
      for (let k = 0; k < 6; k += 1) add(geo.leg, dark, Math.cos((k / 6) * Math.PI * 2) * 9, 7, Math.sin((k / 6) * Math.PI * 2) * 9);
      add(geo.table, dark, 0, 17, 0);
      const here = vehicles.pad === pad.id;
      if (here && vehicles.booster) add(geo.booster, steel, 0, 56, 0);
      if (here && vehicles.booster && vehicles.ship) {
        add(geo.ship, steel, 0, 112, 0);
        add(geo.nose, steel, 0, 138, 0);
      }
      return { root, up };
    });
    return { pads, materials: [steel, tower, dark], geometries: Object.values(geo) };
  }, [enabled]);
  useEffect(
    () => () => {
      models?.materials.forEach((m) => m.dispose());
      models?.geometries.forEach((g) => g.dispose());
    },
    [models],
  );
  useFrame(() => {
    const g = group.current;
    if (!g || !models) return;
    const alt = camera.position.length() - 1;
    const mode = modeUniform.value;
    let any = false;
    if (alt < PAD_SHOW_ALT && mode.x + mode.z > 0.5) {
      for (const pad of models.pads) {
        pad.root.visible = horizonFade(pad.up, camera.position) > 0.01;
        any = any || pad.root.visible;
      }
    }
    g.visible = any;
    if (light.current) light.current.position.copy(sunDir);
    setCreditPart("pads", any ? "3D pads: simplified, enlarged ×" + PAD_EXAGGERATION + " (positions: Launch Library 2)" : "");
  });
  if (!models) return null;
  return (
    <group ref={group} visible={false}>
      <ambientLight intensity={0.35} />
      <directionalLight ref={light} intensity={2.2} />
      {models.pads.map((pad, index) => (
        <primitive key={index} object={pad.root} />
      ))}
    </group>
  );
}

export function GlobeScene({
  launches,
  selectedId,
  focusId,
  spin,
  reduce,
  replayLaunch = null,
  sites = [],
  baseId = null,
}: {
  launches: LaunchSummary[];
  selectedId: string | null;
  focusId: string | null;
  spin: MutableRefObject<Spin>;
  reduce: boolean;
  replayLaunch?: LaunchSummary | null;
  /** Launches whose pads get pulsing live markers. */
  sites?: LaunchSummary[];
  /** Selected launch base (Launch Bases mode): the camera flies to it. */
  baseId?: string | null;
}) {
  const tracks = useMemo(() => {
    const upcoming = launches
      .filter((launch) => Number.isFinite(Date.parse(launch.net)))
      .slice()
      .sort((a, b) => Date.parse(a.net) - Date.parse(b.net));
    const picked: LaunchSummary[] = [];
    const push = (launch: LaunchSummary | undefined) => {
      if (!launch || picked.some((item) => item.id === launch.id) || picked.length >= 5) return;
      picked.push(launch);
    };
    push(launches.find((launch) => launch.id === selectedId) ?? upcoming[0]);
    return picked.map((launch) => ({
      id: launch.id,
      color: vehicleHue(launch.vehicle.family) === "red" ? "#ffb35c" : "#7ef0ff",
      points: decimateTrack(corridorOf(approximateTrajectory(launch).points)),
    }));
  }, [launches, selectedId]);
  const focus = useMemo(() => {
    const base = baseId ? LAUNCH_BASES.find((item) => item.id === baseId) : null;
    if (base) return { lat: base.lat, lon: base.lon };
    const launch = focusId ? launches.find((item) => item.id === focusId) ?? (replayLaunch?.id === focusId ? replayLaunch : null) : null;
    if (!launch) return null;
    return { lat: launch.pad.latitude, lon: launch.pad.longitude };
  }, [launches, focusId, replayLaunch, baseId]);
  return (
    <>
      <Sky spin={spin} />
      <Earth />
      <Atmosphere />
      <EarthDetail>
        <Markers launches={launches} spin={spin} />
        <LiveSites sites={sites} spin={spin} />
        <BaseMarkers spin={spin} />
        <ObserverMarker spin={spin} />
        <Orbits />
        {tracks.map((track) => (
          <Trail key={track.id} points={track.points} color={track.color} animate={!reduce && track.id === (selectedId ?? tracks[0]?.id)} />
        ))}
      </EarthDetail>
      <Rig spin={spin} focus={focus} reduce={reduce} follow={Boolean(replayLaunch) && !reduce} />
      <SunBodies spin={spin} />
      <SolarSystem spin={spin} />
      <EarthDetail>
        <PadModels />
        <GeoLabels spin={spin} launches={launches} />
        {replayLaunch && !reduce ? <MobileReplay launch={replayLaunch} /> : null}
      </EarthDetail>
    </>
  );
}
