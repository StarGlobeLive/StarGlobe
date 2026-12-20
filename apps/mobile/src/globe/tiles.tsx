import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { LAUNCH_BASES } from "@starglobe/data";
import { latLonToVec } from "./math";
import { tileFragment, tileVertex } from "./shaders";

// Shared by apps/mobile/src/globe and apps/web/src/components/app-globe; keep both copies identical.

/**
 * Deep-zoom satellite imagery: EOxCloudless (Sentinel-2, ~10 m) Web Mercator tiles streamed only when the camera
 * is close, draped as a small curved patch over the globe around the view centre. Free for non-commercial use
 * under CC BY-NC-SA 4.0 with the attribution below shown in the map UI.
 */
export const TILE_CREDIT = "EOxCloudless 2024 by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2024)";
const tileUrl = (z: number, x: number, y: number) => "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/" + z + "/" + y + "/" + x + ".jpg";
const MAX_Z = 15;
const MAX_CACHE = 72;
/** A tile request that has not answered after this long is dropped and retried later (keeps the queue moving). */
const LOAD_TIMEOUT = 15000;
const MAX_LOADS = 6;
/** Camera altitude (Earth radii) where imagery starts to fade in (~700 km) and is fully opaque (~320 km). */
const ALT_ON = 0.11;
const ALT_FULL = 0.05;
const RADIUS = 1.00003;
const DEG = 180 / Math.PI;

/** Point on the surface under the view centre and the camera's distance to it (written by the camera rig each frame). */
export const viewCenter = new THREE.Vector3(0, 0, 1);
export const viewState = { alt: 10 };

/**
 * Hand-curated close-ups: USDA NAIP aerial imagery (~0.6 m) exported from the USGS National Map, public domain.
 * Bounds are EPSG:4326 (the export is a plain lat/lon grid). Files live on the website so the app can fetch them.
 */
export const CLOSEUP_CREDIT = "Close-up: USDA NAIP aerial imagery via USGS The National Map (public domain)";
const CLOSEUPS = [
  { id: "starbase", west: -97.16799, south: 25.98602, east: -97.14401, north: 26.00758 },
  { id: "lc39a", west: -80.61536, south: 28.59842, east: -80.59284, north: 28.61818 },
  { id: "slc40", west: -80.58743, south: 28.55302, east: -80.56697, north: 28.57098 },
];
/** Same-origin on the website; absolute for the app. */
const SITE = typeof window !== "undefined" && typeof window.location?.origin === "string" && window.location.origin.startsWith("http") ? "" : "https://star-globe.vercel.app";
const closeupUrl = (id: string) => {
  const mem = (globalThis as { __starglobeMemGB?: number }).__starglobeMemGB;
  return SITE + "/closeups/" + id + (mem !== undefined && mem < 3.2 ? "-2k" : "") + ".jpg";
};
/** Close-ups appear below ~60 km and are fully shown below ~30 km. */
const CLOSE_ON = 0.0095;
const CLOSE_FULL = 0.0047;

/**
 * Elevation near launch sites: Mapzen Terrain Tiles (Terrarium PNG) on the AWS Open Data registry. Only fetched for
 * deep-zoom tiles within ~200 km of a known launch base; heights are exaggerated for visibility.
 */
export const TERRAIN_EXAGGERATION = 2.5;
export const TERRAIN_CREDIT = "Terrain: Mapzen Terrain Tiles (AWS Open Data; SRTM, USGS 3DEP, GMTED2010, ETOPO1 and others), heights ×" + TERRAIN_EXAGGERATION;
const terrainUrl = (z: number, x: number, y: number) => "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/" + z + "/" + x + "/" + y + ".png";
const TERRAIN_MIN_Z = 9;

let creditText = "";
let tileCreditNow = "";
const creditParts = new Map<string, string>();
const creditListeners = new Set<() => void>();
function publishCredit() {
  const next = [tileCreditNow, ...creditParts.values()].filter(Boolean).join(" · ");
  if (next === creditText) return;
  creditText = next;
  creditListeners.forEach((listener) => listener());
}
function setCredit(on: boolean, closeup = false, terrain = false) {
  tileCreditNow = on ? [TILE_CREDIT, closeup ? CLOSEUP_CREDIT : "", terrain ? TERRAIN_CREDIT : ""].filter(Boolean).join(" · ") : "";
  publishCredit();
}
/** Extra attribution lines (live clouds, pad models, ...) shown with the imagery credit; "" removes one. */
export function setCreditPart(key: string, text: string) {
  if ((creditParts.get(key) ?? "") === text) return;
  if (text) creditParts.set(key, text);
  else creditParts.delete(key);
  publishCredit();
}
export function subscribeTileCredit(listener: () => void) {
  creditListeners.add(listener);
  return () => {
    creditListeners.delete(listener);
  };
}
/** Attribution text for the imagery on screen ("" when none). */
export function getTileCredit() {
  return creditText;
}

type Entry = {
  key: string;
  z: number;
  mesh: THREE.Mesh;
  texture: THREE.Texture | null;
  state: "idle" | "loading" | "ready" | "failed";
  used: number;
  retryAt: number;
  token: number;
  started: number;
  /** Terrain: only for tiles near a launch base ("off" elsewhere). */
  terrain: "off" | "idle" | "loading" | "ready" | "failed";
  height: THREE.Texture | null;
};

/** Is a Web Mercator tile within ~2 degrees of a known launch base? */
function nearLaunchBase(z: number, x: number, y: number) {
  const n = 2 ** z;
  const lat = mercLat(y + 0.5, n);
  const lon = ((x + 0.5) / n) * 360 - 180;
  return LAUNCH_BASES.some((base) => Math.abs(base.lat - lat) < 2 && Math.abs((((base.lon - lon + 540) % 360) - 180) * Math.cos((lat * Math.PI) / 180)) < 2);
}

function mercLat(yy: number, n: number) {
  return Math.atan(Math.sinh(Math.PI * (1 - (2 * yy) / n))) * DEG;
}

function closeupGeometry(c: (typeof CLOSEUPS)[number]) {
  const seg = 12;
  const positions = new Float32Array((seg + 1) * (seg + 1) * 3);
  const uvs = new Float32Array((seg + 1) * (seg + 1) * 2);
  let p = 0;
  let q = 0;
  for (let j = 0; j <= seg; j += 1) {
    const lat = c.north + ((c.south - c.north) * j) / seg;
    for (let i = 0; i <= seg; i += 1) {
      const v = latLonToVec(lat, c.west + ((c.east - c.west) * i) / seg, RADIUS + 0.00001);
      positions[p++] = v.x;
      positions[p++] = v.y;
      positions[p++] = v.z;
      uvs[q++] = i / seg;
      uvs[q++] = 1 - j / seg;
    }
  }
  const index: number[] = [];
  for (let j = 0; j < seg; j += 1) {
    for (let i = 0; i < seg; i += 1) {
      const a = j * (seg + 1) + i;
      const b = a + seg + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  return geometry;
}

type Closeup = { mesh: THREE.Mesh; fade: { value: number }; texture: THREE.Texture | null; state: "idle" | "loading" | "ready" | "failed"; retryAt: number };

function tileGeometry(z: number, x: number, y: number, dense = false) {
  const n = 2 ** z;
  const seg = dense ? 32 : z < 7 ? 16 : 8;
  const positions = new Float32Array((seg + 1) * (seg + 1) * 3);
  const uvs = new Float32Array((seg + 1) * (seg + 1) * 2);
  let p = 0;
  let q = 0;
  for (let j = 0; j <= seg; j += 1) {
    const lat = mercLat(y + j / seg, n);
    for (let i = 0; i <= seg; i += 1) {
      const lon = ((x + i / seg) / n) * 360 - 180;
      const v = latLonToVec(lat, lon, RADIUS);
      positions[p++] = v.x;
      positions[p++] = v.y;
      positions[p++] = v.z;
      uvs[q++] = i / seg;
      uvs[q++] = 1 - j / seg;
    }
  }
  const index: number[] = [];
  for (let j = 0; j < seg; j += 1) {
    for (let i = 0; i < seg; i += 1) {
      const a = j * (seg + 1) + i;
      const b = a + seg + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  return geometry;
}

/** Streams imagery tiles around the view centre; uniforms (sun, mode, city lights) are shared with the Earth material. */
export function SatelliteTiles({ uniforms, terrain = false }: { uniforms: Record<string, THREE.IUniform>; terrain?: boolean }) {
  const { camera, size } = useThree();
  const group = useMemo(() => new THREE.Group(), []);
  const cache = useRef(new Map<string, Entry>());
  const loads = useRef(0);
  const closeups = useRef(new Map<string, Closeup>());
  const timer = useRef(1);
  const shared = useMemo(
    () => ({ uFade: { value: 0 }, uCenter: { value: new THREE.Vector3(0, 0, 1) }, uRadius: { value: 0.05 } }),
    [],
  );
  const blank = useMemo(() => {
    const texture = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    texture.needsUpdate = true;
    return texture;
  }, []);

  useEffect(() => {
    const map = cache.current;
    return () => {
      map.forEach((entry) => {
        entry.mesh.geometry.dispose();
        (entry.mesh.material as THREE.Material).dispose();
        entry.texture?.dispose();
        entry.height?.dispose();
      });
      map.clear();
      closeups.current.forEach((item) => {
        item.mesh.geometry.dispose();
        (item.mesh.material as THREE.Material).dispose();
        item.texture?.dispose();
      });
      closeups.current.clear();
      setCredit(false);
    };
  }, []);

  const load = (entry: Entry, z: number, x: number, y: number) => {
    entry.state = "loading";
    entry.started = Date.now();
    const token = (entry.token += 1);
    loads.current += 1;
    new THREE.TextureLoader().load(
      tileUrl(z, x, y),
      (texture) => {
        // A timed-out or evicted request already gave its slot back.
        if (token !== entry.token || entry.state !== "loading") {
          texture.dispose();
          return;
        }
        loads.current -= 1;
        if (!cache.current.has(entry.key)) {
          texture.dispose();
          return;
        }
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.anisotropy = 4;
        texture.needsUpdate = true;
        entry.texture = texture;
        (entry.mesh.material as THREE.ShaderMaterial).uniforms.uMap!.value = texture;
        entry.state = "ready";
      },
      undefined,
      () => {
        if (token !== entry.token || entry.state !== "loading") return;
        loads.current -= 1;
        entry.state = "failed";
        entry.retryAt = Date.now() + 30000;
      },
    );
  };

  const loadHeight = (entry: Entry, z: number, x: number, y: number) => {
    entry.terrain = "loading";
    const token = entry.token;
    new THREE.TextureLoader().load(
      terrainUrl(z, x, y),
      (texture) => {
        if (!cache.current.has(entry.key) || token !== entry.token) {
          texture.dispose();
          return;
        }
        // Encoded heights must not be filtered or mipmapped (that would blend the byte channels).
        texture.colorSpace = THREE.NoColorSpace;
        texture.magFilter = THREE.NearestFilter;
        texture.minFilter = THREE.NearestFilter;
        texture.generateMipmaps = false;
        texture.needsUpdate = true;
        entry.height = texture;
        const u = (entry.mesh.material as THREE.ShaderMaterial).uniforms;
        u.uHeight!.value = texture;
        u.uHeightAmt!.value = TERRAIN_EXAGGERATION;
        // Fine tiles with relief write depth so nearer hills hide what lies behind them.
        (entry.mesh.material as THREE.ShaderMaterial).depthWrite = true;
        entry.terrain = "ready";
      },
      undefined,
      () => {
        entry.terrain = "failed";
      },
    );
  };

  useFrame((_, delta) => {
    const cam = camera as THREE.PerspectiveCamera;
    const alt = viewState.alt;
    const t = Math.min(1, Math.max(0, (ALT_ON - alt) / (ALT_ON - ALT_FULL)));
    // Imagery belongs to the realistic and launch-sites looks; holographic mode never streams tiles.
    const mode = uniforms.uMode!.value as THREE.Vector3;
    const fade = t * t * (3 - 2 * t) * Math.min(1, Math.max(0, mode.x + mode.z));
    shared.uFade.value = fade;
    group.visible = fade > 0.002;
    timer.current += delta;
    if (timer.current < 0.2) return;
    timer.current = 0;
    const map = cache.current;
    if (!group.visible) {
      map.forEach((entry) => (entry.mesh.visible = false));
      if (alt > ALT_ON * 2 && map.size > 0) {
        map.forEach((entry) => {
          if (entry.state === "loading") return;
          group.remove(entry.mesh);
          entry.mesh.geometry.dispose();
          (entry.mesh.material as THREE.Material).dispose();
          entry.texture?.dispose();
          entry.height?.dispose();
          map.delete(entry.key);
        });
      }
      setCredit(false);
      return;
    }
    const now = Date.now();
    map.forEach((entry) => {
      if (entry.state === "loading" && now - entry.started > LOAD_TIMEOUT) {
        entry.token += 1;
        entry.state = "failed";
        entry.retryAt = now + 10000;
        loads.current = Math.max(0, loads.current - 1);
      }
    });
    const dir = viewCenter;
    shared.uCenter.value.copy(dir);
    const lat = Math.asin(Math.max(-1, Math.min(1, dir.y))) * DEG;
    const lon = ((((Math.atan2(dir.z, -dir.x) * DEG - 180) % 360) + 540) % 360) - 180;
    if (Math.abs(lat) > 84) return;
    // Ground half-width in radians of arc, then the zoom level that puts ~3-5 tiles across the view.
    const tanV = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const aspect = size.width / Math.max(1, size.height);
    const half = Math.max(1e-5, alt * tanV * Math.max(1, aspect));
    const across = Math.max(4, Math.min(6, size.width / 220));
    const coslat = Math.cos(lat / DEG);
    const z = Math.max(3, Math.min(MAX_Z, Math.round(Math.log2((across * 2 * Math.PI * coslat) / (2 * half)))));
    const wanted: { key: string; z: number; x: number; y: number; fine: boolean; d: number }[] = [];
    const addLevel = (lz: number, k: number, fine: boolean) => {
      const n = 2 ** lz;
      const fx = ((lon + 180) / 360) * n;
      const fy = ((1 - Math.asinh(Math.tan(lat / DEG)) / Math.PI) / 2) * n;
      for (let y = Math.floor(fy - k); y <= Math.floor(fy + k); y += 1) {
        if (y < 0 || y >= n) continue;
        for (let xi = Math.floor(fx - k); xi <= Math.floor(fx + k); xi += 1) {
          const x = ((xi % n) + n) % n;
          wanted.push({ key: lz + "/" + x + "/" + y, z: lz, x, y, fine, d: Math.hypot(xi + 0.5 - fx, y + 0.5 - fy) });
        }
      }
    };
    const k = Math.min(2.4, (half * 2 ** z) / (2 * Math.PI * coslat) + 0.6);
    const zc = Math.max(2, z - 3);
    addLevel(zc, 1, false);
    addLevel(z, k, true);
    // Feather the patch edge inside the coarse level's guaranteed coverage (one coarse tile from the centre).
    shared.uRadius.value = ((2 * Math.PI * coslat) / 2 ** zc) * 1.0;
    const keep = new Set<string>();
    let shown = 0;
    let reliefShown = false;
    let heightLoads = 0;
    for (const want of wanted) keep.add(want.key);
    map.forEach((entry) => {
      if (!keep.has(entry.key)) entry.mesh.visible = false;
    });
    const queue: typeof wanted = [];
    for (const want of wanted) {
      let entry = map.get(want.key);
      if (!entry) {
        const relief = terrain && want.fine && want.z >= TERRAIN_MIN_Z && nearLaunchBase(want.z, want.x, want.y);
        const n = 2 ** want.z;
        const texelM = ((2 * Math.PI * 6371000 * Math.cos((mercLat(want.y + 0.5, n) * Math.PI) / 180)) / n) / 256;
        const material = new THREE.ShaderMaterial({
          uniforms: {
            uMap: { value: blank },
            uLights: uniforms.uLights!,
            uSun: uniforms.uSun!,
            uMode: uniforms.uMode!,
            uHeight: { value: blank },
            uHeightAmt: { value: 0 },
            uTexelM: { value: texelM },
            ...shared,
          },
          vertexShader: tileVertex,
          fragmentShader: tileFragment,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
        });
        const mesh = new THREE.Mesh(tileGeometry(want.z, want.x, want.y, relief), material);
        mesh.visible = false;
        group.add(mesh);
        entry = { key: want.key, z: want.z, mesh, texture: null, state: "idle", used: now, retryAt: 0, token: 0, started: 0, terrain: relief ? "idle" : "off", height: null };
        map.set(want.key, entry);
      }
      entry.used = now;
      // Coarse tiles first, then fine ones on top (transparent objects follow renderOrder).
      entry.mesh.renderOrder = want.fine ? -3 : -4;
      entry.mesh.visible = entry.state === "ready";
      if (entry.state === "ready") shown += 1;
      if (entry.state === "ready" && entry.terrain === "ready") reliefShown = true;
      if (entry.state === "ready" && entry.terrain === "idle" && heightLoads < 2) {
        heightLoads += 1;
        loadHeight(entry, want.z, want.x, want.y);
      }
      if (entry.state === "idle" || (entry.state === "failed" && now > entry.retryAt)) queue.push(want);
    }
    queue.sort((a, b) => Number(a.fine) - Number(b.fine) || a.d - b.d);
    for (const want of queue) {
      if (loads.current >= MAX_LOADS) break;
      load(map.get(want.key)!, want.z, want.x, want.y);
    }
    if (map.size > MAX_CACHE) {
      const old = [...map.values()].filter((entry) => !keep.has(entry.key) && entry.state !== "loading").sort((a, b) => a.used - b.used);
      for (const entry of old.slice(0, map.size - MAX_CACHE)) {
        group.remove(entry.mesh);
        entry.mesh.geometry.dispose();
        (entry.mesh.material as THREE.Material).dispose();
        entry.texture?.dispose();
        entry.height?.dispose();
        map.delete(entry.key);
      }
    }
    // Close-up patches near the view centre: load when low and near, free the texture again when far away.
    let closeShown = false;
    const ct = Math.min(1, Math.max(0, (CLOSE_ON - alt) / (CLOSE_ON - CLOSE_FULL)));
    for (const c of CLOSEUPS) {
      const centre = latLonToVec((c.north + c.south) / 2, (c.east + c.west) / 2, 1);
      const away = Math.hypot(centre.x - dir.x, centre.y - dir.y, centre.z - dir.z);
      let item = closeups.current.get(c.id);
      const near = alt < CLOSE_ON * 1.6 && away < 0.012;
      if (!item && near) {
        const fadeU = { value: 0 };
        const half = (((c.north - c.south) / 2) * Math.PI) / 180;
        const material = new THREE.ShaderMaterial({
          uniforms: {
            uMap: { value: blank },
            uLights: uniforms.uLights!,
            uSun: uniforms.uSun!,
            uMode: uniforms.uMode!,
            uFade: fadeU,
            uCenter: { value: new THREE.Vector3(centre.x, centre.y, centre.z) },
            uRadius: { value: half * 1.05 },
            uHeight: { value: blank },
            uHeightAmt: { value: 0 },
            uTexelM: { value: 1 },
          },
          vertexShader: tileVertex,
          fragmentShader: tileFragment,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
        });
        const mesh = new THREE.Mesh(closeupGeometry(c), material);
        mesh.renderOrder = -2;
        mesh.visible = false;
        group.add(mesh);
        item = { mesh, fade: fadeU, texture: null, state: "idle", retryAt: 0 };
        closeups.current.set(c.id, item);
      }
      if (!item) continue;
      if (near && (item.state === "idle" || (item.state === "failed" && now > item.retryAt))) {
        const target = item;
        target.state = "loading";
        new THREE.TextureLoader().load(
          closeupUrl(c.id),
          (texture) => {
            if (!closeups.current.has(c.id)) {
              texture.dispose();
              return;
            }
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.anisotropy = 8;
            texture.needsUpdate = true;
            target.texture = texture;
            (target.mesh.material as THREE.ShaderMaterial).uniforms.uMap!.value = texture;
            target.state = "ready";
          },
          undefined,
          () => {
            target.state = "failed";
            target.retryAt = Date.now() + 60000;
          },
        );
      }
      {
        item.fade.value = item.state === "ready" ? fade * ct * ct * (3 - 2 * ct) : 0;
        item.mesh.visible = item.fade.value > 0.002;
        if (item.mesh.visible) closeShown = true;
      }
      // Far away (or high up): drop the big texture so only the patch nearest the view stays in GPU memory.
      if (!near && (alt > CLOSE_ON * 3 || away > 0.05) && item.state !== "loading") {
        group.remove(item.mesh);
        item.mesh.geometry.dispose();
        (item.mesh.material as THREE.Material).dispose();
        item.texture?.dispose();
        closeups.current.delete(c.id);
      }
    }
    setCredit(shown > 0 && fade > 0.05, closeShown, reliefShown);
  });

  return <primitive object={group} />;
}
