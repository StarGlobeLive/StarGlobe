// Shared with apps/web/src/components/app-globe (same file); keep both in sync.
import {
  PLANETS,
  SATURN_POLE,
  compressVec,
  displayRadius,
  eclipticToEquatorial,
  equatorialToLatLon,
  getUiLang,
  orbitPath,
  solarSnapshot,
  subscribeUiLang,
  t,
  type PlanetId,
  type Vec3,
} from "@starglobe/data";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useSyncExternalStore, type MutableRefObject } from "react";
import * as THREE from "three";
import { buildGeometry, loadGlyphAtlas, type Item } from "./glyph-labels";
import { latLonToVec } from "./math";
import { billVertex, labelFragment, labelVertex, planetFragment, planetVertex, solarDotFragment, solarDotVertex, sunGlowFragment } from "./shaders";
import { moonDir } from "./sun";
import { getSolarPick, isLite, setSolarPick, solarScreen, type Spin } from "./globe-prefs";

/*
 * Solar-system zoom-out. Past the normal globe view the camera keeps rising (Earth stays at the origin, radius 1)
 * and gradually re-aims at the Sun, until the Sun and all eight planets are in frame. Distances use a log scale
 * (packages/data solar-system.ts) and planets are enlarged (square-root of their true size): NOT to scale.
 * Nothing here is built until the first zoom past the globe view, and the group is hidden whenever s = 0.
 */

/** Shared zoom state: s = 0 at the normal globe view, 1 at the full solar-system view. */
export const solarView = { s: 0, far: false };
const solarListeners = new Set<() => void>();
export function subscribeSolar(fn: () => void): () => void {
  solarListeners.add(fn);
  return () => {
    solarListeners.delete(fn);
  };
}
export function getSolarFar(): boolean {
  return solarView.far;
}
export function setSolarFar(far: boolean) {
  if (far === solarView.far) return;
  solarView.far = far;
  for (const fn of solarListeners) fn();
}

/** Display distance of the Moon from Earth in Earth radii (true: ~60); matches the Moon billboard of the globe view. */
export const MOON_DIST = 13;
const SUN_SIZE = 6;

/** J2000 ecliptic (x, y, z) to the geo-fixed scene frame (rotates with GMST like the sun direction). */
function eclToScene(v: Vec3, ms: number, out: THREE.Vector3) {
  const q = equatorialToLatLon(eclipticToEquatorial(v), ms);
  const p = latLonToVec(q.lat, q.lon, q.r);
  return out.set(p.x, p.y, p.z);
}

/** Ecliptic frame and the compressed Sun position in the scene frame; refreshed by the camera rig every 2 s. */
export const solarFrame = {
  ms: 0,
  n: new THREE.Vector3(0, 1, 0),
  e1: new THREE.Vector3(1, 0, 0),
  e2: new THREE.Vector3(0, 0, 1),
  ex: new THREE.Vector3(1, 0, 0),
  ey: new THREE.Vector3(0, 0, -1),
  sun: new THREE.Vector3(0, 0, 96),
  sunEcl: { x: 0, y: 0, z: 0 } as Vec3,
  scene: null as null | Record<PlanetId, Vec3>,
};

export function updateSolarFrame(ms: number) {
  const snap = solarSnapshot(ms);
  solarFrame.ms = ms;
  eclToScene({ x: 1, y: 0, z: 0 }, ms, solarFrame.ex);
  eclToScene({ x: 0, y: 1, z: 0 }, ms, solarFrame.ey);
  eclToScene({ x: 0, y: 0, z: 1 }, ms, solarFrame.n);
  solarFrame.e1.copy(solarFrame.ex);
  solarFrame.e2.crossVectors(solarFrame.e1, solarFrame.n).normalize();
  solarFrame.sunEcl = snap.sun;
  eclToScene(snap.sun, ms, solarFrame.sun);
  solarFrame.scene = snap.scene;
}
updateSolarFrame(Date.now());

const smooth = (a: number, b: number, x: number) => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

type Built = {
  root: THREE.Group;
  ecl: THREE.Group;
  orbits: THREE.Group;
  sun: THREE.Mesh;
  sunMat: THREE.MeshBasicMaterial;
  glow: THREE.Mesh;
  glowMat: THREE.ShaderMaterial;
  planets: { id: PlanetId; mesh: THREE.Mesh; mat: THREE.ShaderMaterial }[];
  moon: THREE.Mesh;
  moonMat: THREE.ShaderMaterial;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  lineMats: THREE.LineBasicMaterial[];
  moonLineMat: THREE.LineBasicMaterial;
  dots: THREE.Points;
  dotMat: THREE.ShaderMaterial;
  transferArc: THREE.Line;
  transferMat: THREE.LineBasicMaterial;
  disposables: { dispose: () => void }[];
};

const DOT_IDS: ("sun" | PlanetId)[] = ["sun", ...PLANETS.map((p) => p.id)];

function planetMaterial(color: string, color2: string, bands: number, seed: number) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uColor2: { value: new THREE.Color(color2) },
      uSunPos: { value: new THREE.Vector3() },
      uBands: { value: bands },
      uAlpha: { value: 1 },
      uSeed: { value: seed },
    },
    vertexShader: planetVertex,
    fragmentShader: planetFragment,
    transparent: true,
    toneMapped: false,
  });
}

function build(lite: boolean): Built {
  const disposables: { dispose: () => void }[] = [];
  const root = new THREE.Group();
  const ecl = new THREE.Group();
  ecl.matrixAutoUpdate = false;
  root.add(ecl);
  const orbits = new THREE.Group();
  ecl.add(orbits);
  const sphere = new THREE.SphereGeometry(1, lite ? 16 : 28, lite ? 10 : 18);
  disposables.push(sphere);

  const sunMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.86, 0.52), transparent: true, toneMapped: false });
  const sun = new THREE.Mesh(sphere, sunMat);
  sun.scale.setScalar(SUN_SIZE);
  ecl.add(sun);
  const glowMat = new THREE.ShaderMaterial({
    uniforms: { uCenter: { value: new THREE.Vector3() }, uView: { value: new THREE.Vector2(390, 844) }, uSize: { value: 80 }, uColor: { value: new THREE.Color(1, 0.84, 0.5) }, uIntensity: { value: 1 } },
    vertexShader: billVertex,
    fragmentShader: sunGlowFragment,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const quad = new THREE.PlaneGeometry(2, 2);
  disposables.push(quad, sunMat, glowMat);
  const glow = new THREE.Mesh(quad, glowMat);
  glow.frustumCulled = false;
  glow.renderOrder = 4;
  root.add(glow);

  const planets: Built["planets"] = [];
  const lineMats: THREE.LineBasicMaterial[] = [];
  const now = Date.now();
  PLANETS.forEach((info, index) => {
    // Orbit: drawn around the Sun (the orbits group sits at the Sun's offset from Earth).
    const path = orbitPath(info.id, now, lite ? 72 : 128).map(compressVec);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(path.flatMap((p) => [p.x, p.y, p.z])), 3));
    const lineMat = new THREE.LineBasicMaterial({ color: new THREE.Color(info.color).lerp(new THREE.Color("#9fd8ff"), 0.5), transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false });
    const line = new THREE.Line(geometry, lineMat);
    line.frustumCulled = false;
    orbits.add(line);
    lineMats.push(lineMat);
    disposables.push(geometry, lineMat);
    if (info.id === "earth") return; // Earth is the real globe at the origin.
    const mat = planetMaterial(info.color, info.color2, info.bands, index * 1.7);
    disposables.push(mat);
    const mesh = new THREE.Mesh(sphere, mat);
    mesh.scale.setScalar(displayRadius(info.radiusKm));
    if (info.id === "saturn") mesh.scale.z *= 0.9; // slight oblateness (local z = ecliptic north)
    ecl.add(mesh);
    planets.push({ id: info.id, mesh, mat });
  });

  // Saturn's rings (scene frame, oriented to its true pole).
  const ringGeo = new THREE.RingGeometry(1.24, 2.27, lite ? 40 : 72);
  const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#d9c596"), transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  disposables.push(ringGeo, ringMat);
  const ring = new THREE.Mesh(ringGeo, ringMat);
  root.add(ring);

  // Moon (scene frame, true direction, compressed distance) and its orbit circle (ecliptic plane, approximate).
  const moonMat = planetMaterial("#c9c6c0", "#8d8a86", 0, 3.3);
  disposables.push(moonMat);
  const moon = new THREE.Mesh(sphere, moonMat);
  moon.scale.setScalar(0.27 * 1.4);
  root.add(moon);
  const ringPts: number[] = [];
  for (let k = 0; k <= 96; k += 1) {
    const a = (k / 96) * Math.PI * 2;
    ringPts.push(Math.cos(a) * MOON_DIST, Math.sin(a) * MOON_DIST, 0);
  }
  const moonLineGeo = new THREE.BufferGeometry();
  moonLineGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(ringPts), 3));
  const moonLineMat = new THREE.LineBasicMaterial({ color: new THREE.Color("#c8d6e0"), transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false });
  disposables.push(moonLineGeo, moonLineMat);
  const moonLine = new THREE.Line(moonLineGeo, moonLineMat);
  moonLine.frustumCulled = false;
  ecl.add(moonLine);

  // Constant-size dots so each body stays findable at the widest zoom.
  const dotGeo = new THREE.BufferGeometry();
  const colors: number[] = [];
  const sizes: number[] = [];
  for (const id of DOT_IDS) {
    const info = PLANETS.find((p) => p.id === id);
    const c = new THREE.Color(info ? info.color : "#ffd27a");
    colors.push(c.r, c.g, c.b);
    sizes.push(id === "sun" ? 0 : id === "jupiter" || id === "saturn" ? 7 : 5.5);
  }
  dotGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(DOT_IDS.length * 3), 3));
  dotGeo.setAttribute("aColor", new THREE.BufferAttribute(new Float32Array(colors), 3));
  dotGeo.setAttribute("aSize", new THREE.BufferAttribute(new Float32Array(sizes), 1));
  const dotMat = new THREE.ShaderMaterial({
    uniforms: { uPixel: { value: 1 }, uAlpha: { value: 1 } },
    vertexShader: solarDotVertex,
    fragmentShader: solarDotFragment,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  disposables.push(dotGeo, dotMat);
  const dots = new THREE.Points(dotGeo, dotMat);
  dots.frustumCulled = false;
  dots.renderOrder = 5;
  ecl.add(dots);
  const arcGeo = new THREE.BufferGeometry();
  arcGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(49 * 3), 3));
  const transferMat = new THREE.LineBasicMaterial({ color: "#ff7d5c", transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false });
  const transferArc = new THREE.Line(arcGeo, transferMat);
  transferArc.visible = false;
  transferArc.renderOrder = 15;
  root.add(transferArc);
  disposables.push(arcGeo, transferMat);
  return { root, ecl, orbits, sun, sunMat, glow, glowMat, planets, moon, moonMat, ring, ringMat, lineMats, moonLineMat, dots, dotMat, transferArc, transferMat, disposables };
}

const LABEL_IDS = ["sun", "moon", ...PLANETS.map((p) => p.id)] as const;
const LABEL_NAME: Record<string, string> = { sun: "Sun", moon: "Moon" };
for (const p of PLANETS) LABEL_NAME[p.id] = p.name;

function labelItems(): Item[] {
  return LABEL_IDS.map((id, index) => ({
    id: "solar:" + id,
    text: t(LABEL_NAME[id]!),
    kind: id === "sun" ? 5 : 0,
    font: 0,
    size: id === "sun" ? 12 : 10.5,
    track: 0.04,
    left: false,
    px: [0, id === "sun" ? 16 : 11],
    u: new THREE.Vector3(0, 1, 0),
    lift: 1,
    priority: index,
    gate: () => true,
  }));
}

/** Sun, Moon, planets, orbits and labels for the zoomed-out view. Cheap when hidden (built lazily, then invisible). */
export function SolarSystem({ spin }: { spin: MutableRefObject<Spin> }) {
  const { camera, size, gl } = useThree();
  const group = useRef<THREE.Group>(null);
  const built = useRef<Built | null>(null);
  const lite = useMemo(() => isLite(), []);
  const lang = useSyncExternalStore(subscribeUiLang, getUiLang, getUiLang);
  const labelMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uAtlas: { value: new THREE.Texture() },
          uView: { value: new THREE.Vector2(390, 844) },
          uScale: { value: 1 },
          uCamDir: { value: new THREE.Vector3(0, 0, 0) },
          uHorizon: { value: -1 },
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
  const atlasWanted = useRef(false);
  const atlasCancel = useRef<null | (() => void)>(null);
  const labels = useMemo(() => buildGeometry(labelItems(), new Map()), [lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const labelMesh = useMemo(() => {
    const mesh = new THREE.Mesh(labels.geometry, labelMat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 21;
    return mesh;
  }, [labels, labelMat]);
  useEffect(() => () => labels.geometry.dispose(), [labels]);
  useEffect(
    () => () => {
      atlasCancel.current?.();
      labelMat.dispose();
      const b = built.current;
      if (b) for (const item of b.disposables) item.dispose();
      built.current = null;
    },
    [labelMat],
  );
  const tmp = useMemo(() => ({ v: new THREE.Vector3(), w: new THREE.Vector3(), z: new THREE.Vector3(0, 0, 1), m: new THREE.Matrix4(), lastMs: -1, lastLabels: null as unknown, alpha: -1 }), []);

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const s = solarView.s;
    const fade = smooth(0, 0.07, s);
    if (fade <= 0.002 || !spin.current.ready) {
      if (g.visible) g.visible = false;
      return;
    }
    if (!built.current) {
      built.current = build(lite);
      g.add(built.current.root);
    }
    if (!atlasWanted.current) {
      atlasWanted.current = true;
      atlasCancel.current = loadGlyphAtlas((texture) => {
        labelMat.uniforms.uAtlas!.value = texture;
      });
    }
    if (labelMesh.parent !== g) {
      for (const child of [...g.children]) if (child !== built.current.root) g.remove(child);
      g.add(labelMesh);
      tmp.lastMs = -1;
    }
    g.visible = true;
    const b = built.current;
    const scene = solarFrame.scene;
    const geometryChanged = tmp.lastLabels !== labels;
    if (scene && (tmp.lastMs !== solarFrame.ms || geometryChanged)) {
      tmp.lastMs = solarFrame.ms;
      tmp.lastLabels = labels;
      // Ecliptic group: basis columns are the ecliptic axes in the scene frame.
      b.ecl.matrix.makeBasis(solarFrame.ex, solarFrame.ey, solarFrame.n);
      b.ecl.matrixWorldNeedsUpdate = true;
      const sunE = solarFrame.sunEcl;
      b.orbits.position.set(sunE.x, sunE.y, sunE.z);
      b.sun.position.set(sunE.x, sunE.y, sunE.z);
      const dotPos = b.dots.geometry.getAttribute("position") as THREE.BufferAttribute;
      dotPos.setXYZ(0, sunE.x, sunE.y, sunE.z);
      for (const p of b.planets) {
        const v = scene[p.id];
        p.mesh.position.set(v.x, v.y, v.z);
      }
      PLANETS.forEach((info, index) => {
        const v = scene[info.id];
        dotPos.setXYZ(index + 1, v.x, v.y, v.z);
      });
      dotPos.needsUpdate = true;
      b.root.updateMatrixWorld(true);
      const sunW = solarFrame.sun;
      (b.glowMat.uniforms.uCenter!.value as THREE.Vector3).copy(sunW);
      for (const p of b.planets) (p.mat.uniforms.uSunPos!.value as THREE.Vector3).copy(sunW);
      (b.moonMat.uniforms.uSunPos!.value as THREE.Vector3).copy(sunW);
      // Saturn's ring: true pole, at Saturn's scene position.
      const saturn = b.planets.find((p) => p.id === "saturn");
      if (saturn) {
        saturn.mesh.getWorldPosition(b.ring.position);
        const ra = (SATURN_POLE.ra * Math.PI) / 180;
        const dec = (SATURN_POLE.dec * Math.PI) / 180;
        const q = equatorialToLatLon({ x: Math.cos(dec) * Math.cos(ra), y: Math.cos(dec) * Math.sin(ra), z: Math.sin(dec) }, solarFrame.ms);
        const pole = latLonToVec(q.lat, q.lon, 1);
        tmp.v.set(pole.x, pole.y, pole.z);
        b.ring.quaternion.setFromUnitVectors(tmp.z, tmp.v);
        b.ring.scale.setScalar(saturn.mesh.scale.x);
      }
      // Labels: world positions of each body.
      const posAttr = labels.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (const entry of labels.entries) {
        const id = entry.item.id.slice(6);
        if (id === "sun") tmp.w.copy(sunW);
        else if (id === "moon") tmp.w.copy(moonDir).multiplyScalar(MOON_DIST);
        else if (id === "earth") tmp.w.set(0, 0, 0);
        else {
          const v = scene[id as PlanetId];
          tmp.w.set(v.x, v.y, v.z).applyMatrix4(b.ecl.matrix);
        }
        for (let k = 0; k < entry.verts; k += 1) posAttr.setXYZ(entry.start + k, tmp.w.x, tmp.w.y, tmp.w.z);
      }
      posAttr.needsUpdate = true;
      tmp.alpha = -1;
    }
    b.moon.position.copy(moonDir).multiplyScalar(MOON_DIST);
    // Fades: bodies and orbits come in first; the dots and outer labels once the view is wide.
    const wide = smooth(0.25, 0.55, s);
    const near = 1 - smooth(0.3, 0.5, s);
    for (const p of b.planets) p.mat.uniforms.uAlpha!.value = fade;
    b.moonMat.uniforms.uAlpha!.value = fade;
    b.sunMat.opacity = fade;
    b.ringMat.opacity = 0.55 * fade;
    for (const m of b.lineMats) m.opacity = 0.3 * fade;
    b.moonLineMat.opacity = 0.22 * fade * near;
    b.dotMat.uniforms.uAlpha!.value = wide;
    b.dotMat.uniforms.uPixel!.value = gl.getPixelRatio();
    // Sun glow: a few times the Sun's on-screen size, at least a soft 70 px bloom.
    const cam = camera as THREE.PerspectiveCamera;
    const d = Math.max(1, cam.position.distanceTo(solarFrame.sun));
    const px = (SUN_SIZE / (d * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)))) * (size.height / 2);
    (b.glowMat.uniforms.uView!.value as THREE.Vector2).set(size.width, size.height);
    b.glowMat.uniforms.uSize!.value = Math.min(900, Math.max(70, px * 5));
    b.glowMat.uniforms.uIntensity!.value = 0.95 * fade;
    // Labels.
    (labelMat.uniforms.uView!.value as THREE.Vector2).set(size.width, size.height);
    const key = Math.round(fade * 50) * 10000 + Math.round(wide * 50) * 100 + Math.round(near * 50);
    if (key !== tmp.alpha) {
      tmp.alpha = key;
      const alphaAttr = labels.geometry.getAttribute("aAlpha") as THREE.BufferAttribute;
      for (const entry of labels.entries) {
        const id = entry.item.id.slice(6);
        let a = fade;
        if (id === "moon") a = fade * near;
        else if (id === "earth") a = wide;
        else if (id !== "sun") a = fade * smooth(0.12, 0.3, s);
        for (let k = 0; k < entry.verts; k += 1) alphaAttr.setX(entry.start + k, a);
      }
      alphaAttr.needsUpdate = true;
    }
    // Project Mars & Moon screen coords for tap hit-testing + draw active transfer arc.
    if (s >= 0.08) {
      const projectBody = (id: "mars" | "moon", worldPos: THREE.Vector3) => {
        tmp.v.copy(worldPos).project(cam);
        if (tmp.v.z >= -1 && tmp.v.z <= 1) {
          solarScreen.set(id, { x: ((tmp.v.x + 1) * 0.5) * size.width, y: ((1 - tmp.v.y) * 0.5) * size.height });
        } else {
          solarScreen.delete(id);
        }
      };
      const marsObj = b.planets.find((p) => p.id === "mars");
      const marsWorld = new THREE.Vector3();
      if (marsObj) {
        marsObj.mesh.getWorldPosition(marsWorld);
        projectBody("mars", marsWorld);
      }
      const moonWorld = new THREE.Vector3().copy(moonDir).multiplyScalar(MOON_DIST);
      projectBody("moon", moonWorld);

      const activePick = getSolarPick();
      if (activePick === "mars" || activePick === "moon") {
        const target = activePick === "mars" ? marsWorld : moonWorld;
        const arcPos = b.transferArc.geometry.getAttribute("position") as THREE.BufferAttribute;
        const mid = new THREE.Vector3().copy(target).multiplyScalar(0.5);
        // Curve outward perpendicular to target in the ecliptic plane for a clear transfer arc
        const perp = new THREE.Vector3(-target.z, target.y * 0.15, target.x).normalize();
        const lift = target.length() * (activePick === "mars" ? 0.34 : 0.25);
        mid.addScaledVector(perp, lift);
        for (let k = 0; k <= 48; k += 1) {
          const u = k / 48;
          const omt = 1 - u;
          const x = 2 * omt * u * mid.x + u * u * target.x;
          const y = 2 * omt * u * mid.y + u * u * target.y;
          const z = 2 * omt * u * mid.z + u * u * target.z;
          arcPos.setXYZ(k, x, y, z);
        }
        arcPos.needsUpdate = true;
        b.transferMat.color.set(activePick === "mars" ? "#ff7d5c" : "#7ef0ff");
        b.transferMat.opacity = 0.92 * fade;
        b.transferArc.visible = true;
      } else {
        b.transferArc.visible = false;
      }
    } else {
      if (solarScreen.size) solarScreen.clear();
      if (getSolarPick()) setSolarPick(null);
      b.transferArc.visible = false;
    }
  });
  return <group ref={group} visible={false} />;
}
