import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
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

let creditOn = false;
const creditListeners = new Set<() => void>();
function setCredit(on: boolean) {
  if (on === creditOn) return;
  creditOn = on;
  creditListeners.forEach((listener) => listener());
}
export function subscribeTileCredit(listener: () => void) {
  creditListeners.add(listener);
  return () => {
    creditListeners.delete(listener);
  };
}
export function getTileCredit() {
  return creditOn;
}

type Entry = { key: string; z: number; mesh: THREE.Mesh; texture: THREE.Texture | null; state: "idle" | "loading" | "ready" | "failed"; used: number; retryAt: number; token: number; started: number };

function mercLat(yy: number, n: number) {
  return Math.atan(Math.sinh(Math.PI * (1 - (2 * yy) / n))) * DEG;
}

function tileGeometry(z: number, x: number, y: number) {
  const n = 2 ** z;
  const seg = z < 7 ? 16 : 8;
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
export function SatelliteTiles({ uniforms }: { uniforms: Record<string, THREE.IUniform> }) {
  const { camera, size } = useThree();
  const group = useMemo(() => new THREE.Group(), []);
  const cache = useRef(new Map<string, Entry>());
  const loads = useRef(0);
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
      });
      map.clear();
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
    for (const want of wanted) keep.add(want.key);
    map.forEach((entry) => {
      if (!keep.has(entry.key)) entry.mesh.visible = false;
    });
    const queue: typeof wanted = [];
    for (const want of wanted) {
      let entry = map.get(want.key);
      if (!entry) {
        const material = new THREE.ShaderMaterial({
          uniforms: { uMap: { value: blank }, uLights: uniforms.uLights!, uSun: uniforms.uSun!, uMode: uniforms.uMode!, ...shared },
          vertexShader: tileVertex,
          fragmentShader: tileFragment,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
        });
        const mesh = new THREE.Mesh(tileGeometry(want.z, want.x, want.y), material);
        mesh.visible = false;
        group.add(mesh);
        entry = { key: want.key, z: want.z, mesh, texture: null, state: "idle", used: now, retryAt: 0, token: 0, started: 0 };
        map.set(want.key, entry);
      }
      entry.used = now;
      // Coarse tiles first, then fine ones on top (transparent objects follow renderOrder).
      entry.mesh.renderOrder = want.fine ? -3 : -4;
      entry.mesh.visible = entry.state === "ready";
      if (entry.state === "ready") shown += 1;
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
        map.delete(entry.key);
      }
    }
    setCredit(shown > 0 && fade > 0.05);
  });

  return <primitive object={group} />;
}
