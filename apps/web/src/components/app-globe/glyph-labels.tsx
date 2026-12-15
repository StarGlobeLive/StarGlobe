// Shared with apps/mobile/src/globe (copied from the app, commit 363d455); keep both in sync.
import { LAUNCH_BASES, clusterSites, shortSiteName, vehicleHue, type LaunchSummary } from "@starglobe/data";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { COUNTRY_LABELS, RIVER_LABELS, SEA_LABELS } from "./geo-labels";
import { GLYPHS, GLYPH_BASE_Y, GLYPH_CH, GLYPH_COLS, GLYPH_CW, GLYPH_EM, GLYPH_H, GLYPH_PAD_X, GLYPH_W } from "./glyph-table";
import { getGlobePrefs } from "./globe-prefs";
import { latLonToVec } from "./math";
import { labelFragment, labelVertex } from "./shaders";
import { sunDir } from "./sun";
import type { Spin } from "./scene";

const glyphAsset = "/textures/glyphs.png";

/** Loads the shared glyph atlas (also used by the solar-system labels); returns a cancel function. */
export function loadGlyphAtlas(onLoad: (texture: THREE.Texture) => void): () => void {
  let alive = true;
  new THREE.TextureLoader().load(
    glyphAsset as unknown as string,
    (texture) => {
      if (!alive) {
        texture.dispose();
        return;
      }
      texture.colorSpace = THREE.NoColorSpace;
      texture.wrapS = THREE.ClampToEdgeWrapping;
      texture.wrapT = THREE.ClampToEdgeWrapping;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.generateMipmaps = true;
      texture.needsUpdate = true;
      onLoad(texture);
    },
    undefined,
    () => undefined,
  );
  return () => {
    alive = false;
  };
}

// kind ids match the label fragment shader: 0 country, 1 sea, 2 river, 3 site, 4 hot site, 5 sun, 6 degree
export type Item = {
  id: string;
  text: string;
  kind: number;
  font: 0 | 1;
  size: number;
  track: number;
  left: boolean;
  px: [number, number];
  u: THREE.Vector3;
  lift: number;
  priority: number;
  gate: (zoom: number) => boolean;
  sun?: boolean;
};

type Entry = {
  item: Item;
  start: number; // first vertex
  verts: number;
  widthEm: number;
  alpha: number;
  on: boolean;
};

function stripAccents(ch: string) {
  try {
    return ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  } catch {
    return ch;
  }
}

function glyphOf(font: 0 | 1, ch: string): [number, number] | null {
  const table = GLYPHS[font]!;
  return table[ch] ?? table[stripAccents(ch)] ?? GLYPHS[0]![ch] ?? null;
}

function geoItems(): Item[] {
  const out: Item[] = [];
  const unit = (lat: number, lon: number) => {
    const v = latLonToVec(lat, lon, 1);
    return new THREE.Vector3(v.x, v.y, v.z);
  };
  for (const [text, lat, lon, kind, rank] of SEA_LABELS) {
    const r = kind === 0 ? 0 : Math.max(1, rank);
    out.push({
      id: `s:${text}`,
      text,
      kind: 1,
      font: 1,
      size: 9.5,
      track: 0.04,
      left: false,
      px: [0, 0],
      u: unit(lat, lon),
      lift: 1.004,
      priority: kind === 0 ? 1 : 3 + rank,
      gate: (z) => {
        if (r === 0) return z > 0.3;
        const max = z > 0.85 ? 0 : z > 0.6 ? 1 : z > 0.4 ? 2 : 3;
        return r <= max;
      },
    });
  }
  for (const [text, lat, lon, rank] of COUNTRY_LABELS) {
    out.push({
      id: `c:${text}`,
      text: text.toUpperCase(),
      kind: 0,
      font: 0,
      size: 8.5,
      track: 0.14,
      left: false,
      px: [0, 0],
      u: unit(lat, lon),
      lift: 1.004,
      priority: 1.5 + rank,
      gate: (z) => rank <= (z > 0.8 ? 1 : z > 0.6 ? 2 : z > 0.45 ? 3 : z > 0.33 ? 4 : 5),
    });
  }
  for (const [text, lat, lon, rank] of RIVER_LABELS) {
    out.push({
      id: `r:${text}`,
      text,
      kind: 2,
      font: 1,
      size: 8,
      track: 0.03,
      left: false,
      px: [0, 0],
      u: unit(lat, lon),
      lift: 1.004,
      priority: 6 + rank,
      gate: (z) => rank <= (z > 0.8 ? 0 : z > 0.62 ? 1 : z > 0.48 ? 2 : z > 0.36 ? 3 : 5),
    });
  }
  // Degree labels for the 10-degree grid (kind 6): latitudes at 0/30/60/90 along meridians 0, 90E, 180, 90W,
  // longitudes every 30 degrees just below the Equator. Lowest priority, so map names and launch sites win.
  const DEG = "\u00b0";
  const degree = (id: string, text: string, lat: number, lon: number, px: [number, number], priority: number) =>
    out.push({ id, text, kind: 6, font: 0, size: 7, track: 0.02, left: false, px, u: unit(lat, lon), lift: 1.004, priority, gate: (z) => z < 1.2 });
  for (const lon of [0, 90, 180, -90]) {
    for (const lat of [0, 30, 60, -30, -60]) {
      if (lat === 0 && lon === 0) continue; // the single "0°" at the crossing belongs to the Equator/Prime Meridian
      const text = lat === 0 ? `0${DEG}` : `${Math.abs(lat)}${DEG}${lat > 0 ? "N" : "S"}`;
      degree(`dlat:${lat}:${lon}`, text, lat, lon, [11, lat === 0 ? 7 : 0], 8);
    }
  }
  degree("dlat:90", `90${DEG}N`, 90, 0, [0, 0], 8);
  degree("dlat:-90", `90${DEG}S`, -90, 0, [0, 0], 8);
  for (let lon = -180; lon < 180; lon += 30) {
    const text = lon === 0 || Math.abs(lon) === 180 ? `${Math.abs(lon)}${DEG}` : `${Math.abs(lon)}${DEG}${lon > 0 ? "E" : "W"}`;
    degree(`dlon:${lon}`, text, 0, lon, [0, -8], 8.2);
  }
  // Launch bases (shown in Launch Bases mode only): big hubs always, smaller sites as you zoom in.
  for (const base of LAUNCH_BASES) {
    const tier = base.cadenceTier;
    out.push({
      id: `b:${base.id}`,
      text: base.short,
      kind: tier === "major" ? 7 : 8,
      font: 0,
      size: tier === "major" ? 9 : 8,
      track: 0.08,
      left: true,
      px: [12, 0],
      u: unit(base.lat, base.lon),
      lift: 1.006,
      priority: tier === "major" ? 0.6 : tier === "medium" ? 2.2 : 3.6,
      gate: (z) => (tier === "major" ? true : tier === "medium" ? z < 0.85 : z < 0.6),
    });
  }
  out.push({
    id: "sun",
    text: "\u2600 SUBSOLAR",
    kind: 5,
    font: 0,
    size: 8,
    track: 0.12,
    left: false,
    px: [0, -17],
    u: sunDir.clone(),
    lift: 1.012,
    priority: 0.5,
    gate: () => true,
    sun: true,
  });
  return out;
}

function siteItems(launches: LaunchSummary[]): Item[] {
  const sites = launches
    .filter((launch) => Number.isFinite(launch.pad.latitude) && Number.isFinite(launch.pad.longitude))
    .map((launch) => ({
      id: String(launch.pad.id),
      name: launch.pad.locationName || launch.pad.name,
      latitude: launch.pad.latitude,
      longitude: launch.pad.longitude,
      hot: vehicleHue(launch.vehicle.family) === "red",
    }));
  const unique = new Map<string, (typeof sites)[number]>();
  for (const site of sites) {
    const current = unique.get(site.id);
    if (!current || site.hot) unique.set(site.id, site);
  }
  const out: Item[] = [];
  const make = (id: string, name: string, lat: number, lon: number, hot: boolean, dy: number, gate: (z: number) => boolean) => {
    const v = latLonToVec(lat, lon, 1);
    const text = ((name.split(",")[0] ?? name).trim() || name).toUpperCase();
    out.push({
      id,
      text: `\u2022 ${text}`,
      kind: hot ? 4 : 3,
      font: 0,
      size: 9,
      track: 0.06,
      left: true,
      px: [-3.5, dy],
      u: new THREE.Vector3(v.x, v.y, v.z),
      lift: 1.012,
      priority: 0,
      gate,
    });
  };
  for (const cluster of clusterSites([...unique.values()])) {
    const hot = cluster.members.some((member) => member.hot);
    if (cluster.members.length > 1) {
      make(`p:${cluster.id}`, cluster.label, cluster.latitude, cluster.longitude, hot, 0, (z) => z >= 0.4);
      cluster.members.forEach((member, index) => {
        make(`p:${member.id}`, shortSiteName(member.name), member.latitude, member.longitude, member.hot, -(index - (cluster.members.length - 1) / 2) * 12, (z) => z < 0.4);
      });
    } else {
      make(`p:${cluster.id}`, cluster.label, cluster.latitude, cluster.longitude, hot, 0, () => true);
    }
  }
  return out;
}

export function buildGeometry(items: Item[], previous: Map<string, number>) {
  let glyphCount = 0;
  const layouts = items.map((item) => {
    const glyphs: { ch: [number, number]; pen: number }[] = [];
    let pen = 0;
    for (const char of Array.from(item.text)) {
      const g = glyphOf(item.font, char);
      if (g) glyphs.push({ ch: g, pen });
      pen += (g ? g[1] : 0.4) + item.track;
    }
    const width = Math.max(0, pen - item.track);
    glyphCount += glyphs.length;
    return { glyphs, width };
  });
  const verts = glyphCount * 4;
  const position = new Float32Array(verts * 3);
  const offPx = new Float32Array(verts * 4);
  const uv = new Float32Array(verts * 2);
  const info = new Float32Array(verts * 2);
  const alpha = new Float32Array(verts);
  const index = new Uint16Array(glyphCount * 6);
  const entries: Entry[] = [];
  const em = GLYPH_EM;
  const x0 = -GLYPH_PAD_X / em;
  const xw = GLYPH_CW / em;
  const yTop = GLYPH_BASE_Y / em - 0.36;
  const yBot = yTop - GLYPH_CH / em;
  const hx = 0.5 / GLYPH_W;
  const hy = 0.5 / GLYPH_H;
  let v = 0;
  items.forEach((item, itemIndex) => {
    const layout = layouts[itemIndex]!;
    const start = v;
    const origin = item.left ? 0 : -layout.width / 2;
    const a0 = previous.get(item.id) ?? 0;
    for (const glyph of layout.glyphs) {
      const cell = glyph.ch[0];
      const col = cell % GLYPH_COLS;
      const row = Math.floor(cell / GLYPH_COLS);
      const u0 = (col * GLYPH_CW) / GLYPH_W + hx;
      const u1 = ((col + 1) * GLYPH_CW) / GLYPH_W - hx;
      const vTop = 1 - (row * GLYPH_CH) / GLYPH_H - hy;
      const vBot = 1 - ((row + 1) * GLYPH_CH) / GLYPH_H + hy;
      const left = origin + glyph.pen + x0;
      const corners = [
        [left, yBot, u0, vBot],
        [left + xw, yBot, u1, vBot],
        [left + xw, yTop, u1, vTop],
        [left, yTop, u0, vTop],
      ] as const;
      for (let k = 0; k < 4; k += 1) {
        const c = corners[k]!;
        const o = v + k;
        position[o * 3] = item.u.x * item.lift;
        position[o * 3 + 1] = item.u.y * item.lift;
        position[o * 3 + 2] = item.u.z * item.lift;
        offPx[o * 4] = c[0];
        offPx[o * 4 + 1] = c[1];
        offPx[o * 4 + 2] = item.px[0];
        offPx[o * 4 + 3] = item.px[1];
        uv[o * 2] = c[2];
        uv[o * 2 + 1] = c[3];
        info[o * 2] = item.size;
        info[o * 2 + 1] = item.kind;
        alpha[o] = a0;
      }
      const q = (v / 4) * 6;
      index.set([v, v + 1, v + 2, v, v + 2, v + 3], q);
      v += 4;
    }
    entries.push({ item, start, verts: v - start, widthEm: layout.width, alpha: a0, on: a0 > 0.02 });
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("aOffPx", new THREE.BufferAttribute(offPx, 4));
  geometry.setAttribute("aUv", new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute("aInfo", new THREE.BufferAttribute(info, 2));
  geometry.setAttribute("aAlpha", new THREE.BufferAttribute(alpha, 1));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  return { geometry, entries };
}

/**
 * Country, sea, river and launch-site labels drawn in the GL scene from a glyph atlas: they ride the same
 * projection as the globe every frame (no React updates), so there is no jitter. Declutter runs ~8x/s with
 * hysteresis and each label fades in and out.
 */
export function GeoLabels({ spin, launches }: { spin: MutableRefObject<Spin>; launches: LaunchSummary[] }) {
  const { camera, size } = useThree();
  const geo = useMemo(geoItems, []);
  // Rebuild only when the set of launch sites really changes, not on every new launches array.
  const siteKey = launches.map((launch) => `${launch.pad.id}:${launch.pad.latitude}:${launch.pad.longitude}:${launch.pad.locationName || launch.pad.name}:${vehicleHue(launch.vehicle.family)}`).join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sites = useMemo(() => siteItems(launches), [siteKey]);
  const alphaById = useRef(new Map<string, number>());
  const built = useMemo(() => {
    const all = [...sites, ...geo];
    return buildGeometry(all, alphaById.current);
  }, [geo, sites]);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uAtlas: { value: new THREE.Texture() },
          uView: { value: new THREE.Vector2(390, 844) },
          uScale: { value: 1 },
          uCamDir: { value: new THREE.Vector3(0, 0, 1) },
          uHorizon: { value: 0.13 },
        },
        vertexShader: labelVertex,
        fragmentShader: labelFragment,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  useEffect(() => {
    let alive = true;
    const loader = new THREE.TextureLoader();
    loader.load(
      glyphAsset,
      (texture) => {
        if (!alive) return;
        texture.colorSpace = THREE.NoColorSpace;
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.generateMipmaps = true;
        texture.needsUpdate = true;
        material.uniforms.uAtlas!.value = texture;
      },
      undefined,
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [material]);
  useEffect(() => {
    return () => built.geometry.dispose();
  }, [built]);

  const clock = useRef(0);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const lastSun = useRef(0);
  useFrame((_, delta) => {
    const state = spin.current;
    if (!state.ready) return;
    const cam = camera as THREE.PerspectiveCamera;
    // True distance: below ~700 km every label drops behind the horizon test, so the close-up view stays clean.
    const dist = Math.max(1.0005, state.dist);
    const zoom = dist / Math.max(1, state.baseDist);
    const u = material.uniforms;
    u.uView!.value.set(size.width, size.height);
    u.uScale!.value = 1 + Math.max(0, 1 - zoom) * 0.45;
    (u.uCamDir!.value as THREE.Vector3).set(cam.position.x / dist, cam.position.y / dist, cam.position.z / dist);
    u.uHorizon!.value = 1 / dist;
    const { entries, geometry } = built;
    const posAttr = geometry.getAttribute("position") as THREE.BufferAttribute;
    const alphaAttr = geometry.getAttribute("aAlpha") as THREE.BufferAttribute;

    // Move the subsolar label with the sun (a few times a minute is plenty).
    const nowMs = Date.now();
    if (nowMs - lastSun.current > 4000) {
      lastSun.current = nowMs;
      for (const entry of entries) {
        if (!entry.item.sun) continue;
        entry.item.u.copy(sunDir);
        const lift = entry.item.lift;
        for (let k = 0; k < entry.verts; k += 1) posAttr.setXYZ(entry.start + k, sunDir.x * lift, sunDir.y * lift, sunDir.z * lift);
        posAttr.needsUpdate = true;
      }
    }

    clock.current += delta;
    if (clock.current >= 0.12) {
      clock.current = 0;
      cam.updateMatrixWorld();
      const cx = cam.position.x / dist;
      const cy = cam.position.y / dist;
      const cz = cam.position.z / dist;
      const horizon = 1 / dist;
      const scale = u.uScale!.value as number;
      const prefs = getGlobePrefs();
      type Cand = { entry: Entry; rank: number; x0: number; x1: number; y0: number; y1: number };
      const cands: Cand[] = [];
      for (const entry of entries) {
        const item = entry.item;
        entry.on = false;
        const was = entry.alpha > 0.05;
        // Globe mode / grid filters: degree labels follow the grid switch; base labels only in Launch Bases
        // mode, where seas, rivers and launch-pad labels give way to borders, countries and bases.
        if (item.kind === 6 && !prefs.grid) continue;
        const isBase = item.id.startsWith("b:");
        if (isBase && prefs.mode !== "bases") continue;
        if (prefs.mode === "bases" && !isBase && (item.kind === 1 || item.kind === 2 || item.kind === 3 || item.kind === 4)) continue;
        const forced = isBase && item.id === `b:${prefs.base}`;
        if (!forced && !item.gate(was ? zoom * 0.96 : zoom)) continue;
        const margin = item.u.x * cx + item.u.y * cy + item.u.z * cz - horizon - 0.1;
        if (margin <= (was ? 0 : 0.04)) continue;
        tmp.copy(item.u).multiplyScalar(item.lift).project(cam);
        const sx = (tmp.x * 0.5 + 0.5) * size.width + item.px[0];
        const sy = (-tmp.y * 0.5 + 0.5) * size.height - item.px[1];
        const fs = item.size * scale;
        const w = entry.widthEm * fs;
        const h = fs * 1.25;
        const xa = item.left ? sx : sx - w / 2;
        const ya = sy - h / 2;
        if (xa + w < 0 || xa > size.width || ya + h < 0 || ya > size.height) continue;
        cands.push({ entry, rank: item.priority - (was ? 2.5 : 0) - (item.id === `b:${prefs.base}` ? 10 : 0), x0: xa, x1: xa + w, y0: ya, y1: ya + h });
      }
      cands.sort((a, b) => a.rank - b.rank);
      const placed: Cand[] = [];
      for (const c of cands) {
        const was = c.entry.alpha > 0.05;
        const mx = was ? 1 : 6;
        const my = was ? 0.5 : 3;
        let hit = false;
        for (const p of placed) {
          if (c.x0 < p.x1 + mx && c.x1 > p.x0 - mx && c.y0 < p.y1 + my && c.y1 > p.y0 - my) {
            hit = true;
            break;
          }
        }
        if (hit) continue;
        placed.push(c);
        c.entry.on = true;
        if (placed.length >= 64) break;
      }
    }

    // Per-frame fades.
    const rate = Math.min(1, delta * 7);
    let dirty = false;
    for (const entry of entries) {
      const target = entry.on ? 1 : 0;
      if (entry.alpha === target) continue;
      let next = entry.alpha + (target - entry.alpha) * rate;
      if (Math.abs(target - next) < 0.01) next = target;
      entry.alpha = next;
      alphaById.current.set(entry.item.id, next);
      for (let k = 0; k < entry.verts; k += 1) alphaAttr.setX(entry.start + k, next);
      dirty = true;
    }
    if (dirty) alphaAttr.needsUpdate = true;
  });

  return <mesh geometry={built.geometry} material={material} frustumCulled={false} renderOrder={20} />;
}
