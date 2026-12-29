import * as THREE from "three";

/**
 * Procedural Starship + Super Heavy from Three.js primitives.
 * Local units: full stack is 1.0 tall, base at y = 0, +Y up. Radius 0.0366 (9 m of ~123 m).
 * Ship: top ~0.41 (nose, 2 forward + 2 aft flaps, tiled side, catch pins, 3 sea-level + 3 vacuum Raptors).
 * Booster: bottom ~0.58 (4 grid fins, vented hot-stage ring, chines, catch pins, 33 Raptors in one InstancedMesh).
 * The heat-shield side faces local -Z.
 */

export const STACK = { radius: 0.0366, boosterTop: 0.565, shipBase: 0.585, shipTop: 1.0, noseBase: 0.845 };

export interface VehicleModel {
  group: THREE.Group;
  flaps: THREE.Object3D[];
  gridFins: THREE.Object3D[];
  dispose: () => void;
}

interface Kit {
  lite: boolean;
  steel: THREE.MeshPhongMaterial;
  steelDark: THREE.MeshPhongMaterial;
  tiles: THREE.MeshPhongMaterial;
  ring: THREE.MeshPhongMaterial;
  bell: THREE.MeshPhongMaterial;
  geos: THREE.BufferGeometry[];
  mats: THREE.Material[];
  seg: number;
}

function tileMaterial() {
  const mat = new THREE.MeshPhongMaterial({ color: "#cdd5dc", specular: "#ffffff", shininess: 80 });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSgLocal;\nvarying vec3 vSgNrm;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSgLocal = position;\nvSgNrm = normal;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSgLocal;\nvarying vec3 vSgNrm;")
      .replace(
        "#include <color_fragment>",
        [
          "#include <color_fragment>",
          "float sgSide = smoothstep(0.05, -0.08, vSgNrm.z);",
          "float sgGrid = step(0.93, fract(vSgLocal.y * 150.0)) + step(0.93, fract(atan(vSgNrm.x, -vSgNrm.z) * 8.0));",
          "vec3 sgTile = mix(vec3(0.04, 0.04, 0.045), vec3(0.1, 0.1, 0.105), clamp(sgGrid, 0.0, 1.0));",
          "diffuseColor.rgb = mix(diffuseColor.rgb, sgTile, sgSide);",
        ].join("\n"),
      );
  };
  mat.customProgramCacheKey = () => "starglobe-tiles";
  return mat;
}

function kit(lite: boolean): Kit {
  const steel = new THREE.MeshPhongMaterial({ color: "#cdd5dc", specular: "#ffffff", shininess: 90 });
  const steelDark = new THREE.MeshPhongMaterial({ color: "#7d8791", specular: "#c0c8d0", shininess: 40 });
  const tiles = tileMaterial();
  const ring = new THREE.MeshPhongMaterial({ color: "#3a414a", specular: "#808890", shininess: 30 });
  const bell = new THREE.MeshPhongMaterial({ color: "#4a4038", specular: "#d8c8b0", shininess: 60, side: THREE.DoubleSide });
  return { lite, steel, steelDark, tiles, ring, bell, geos: [], mats: [steel, steelDark, tiles, ring, bell], seg: lite ? 14 : 28 };
}

function geo<T extends THREE.BufferGeometry>(k: Kit, g: T): T {
  k.geos.push(g);
  return g;
}

function mesh(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) {
  const item = new THREE.Mesh(g, m);
  item.position.set(x, y, z);
  parent.add(item);
  return item;
}

function bellGeometry(k: Kit, radius: number, length: number) {
  const g = new THREE.CylinderGeometry(radius * 0.45, radius, length, k.lite ? 7 : 12, 1, true);
  g.translate(0, -length / 2, 0);
  return geo(k, g);
}

function engines(k: Kit, parent: THREE.Object3D, spots: [number, number, number][], radius: number, length: number) {
  const inst = new THREE.InstancedMesh(bellGeometry(k, radius, length), k.bell, spots.length);
  const m = new THREE.Matrix4();
  spots.forEach((p, i) => {
    m.makeTranslation(p[0], p[1], p[2]);
    inst.setMatrixAt(i, m);
  });
  inst.instanceMatrix.needsUpdate = true;
  inst.frustumCulled = false;
  parent.add(inst);
}

function ring(count: number, radius: number, phase = 0): [number, number][] {
  return Array.from({ length: count }, (_, i) => {
    const a = phase + (i / count) * Math.PI * 2;
    return [Math.cos(a) * radius, Math.sin(a) * radius] as [number, number];
  });
}

function buildBooster(k: Kit, parent: THREE.Group, gridFins: THREE.Object3D[]) {
  const R = STACK.radius;
  const top = STACK.boosterTop;
  const body = geo(k, new THREE.CylinderGeometry(R, R, top - 0.012, k.seg, 1));
  mesh(parent, body, k.steel, 0, 0.012 + (top - 0.012) / 2, 0);
  if (!k.lite) {
    const band = geo(k, new THREE.CylinderGeometry(R * 1.006, R * 1.006, 0.0022, k.seg, 1, true));
    for (const y of [0.12, 0.24, 0.36, 0.47]) mesh(parent, band, k.steelDark, 0, y, 0);
  }
  const chine = geo(k, new THREE.BoxGeometry(0.012, 0.2, 0.02));
  mesh(parent, chine, k.steelDark, R + 0.005, 0.15, 0);
  mesh(parent, chine, k.steelDark, -R - 0.005, 0.15, 0);
  const ringGeo = geo(k, new THREE.CylinderGeometry(R * 1.02, R * 1.02, STACK.shipBase - top, k.seg, 1, true));
  mesh(parent, ringGeo, k.ring, 0, (top + STACK.shipBase) / 2, 0);
  const vents = k.lite ? 6 : 12;
  const vent = geo(k, new THREE.BoxGeometry(0.009, 0.011, 0.004));
  for (const [x, z] of ring(vents, R * 1.03)) {
    const v = mesh(parent, vent, k.steelDark, x, (top + STACK.shipBase) / 2, z);
    v.lookAt(0, v.position.y, 0);
  }
  const finPlate = geo(k, new THREE.BoxGeometry(0.03, 0.034, 0.004));
  const slat = geo(k, new THREE.BoxGeometry(0.03, 0.002, 0.006));
  for (let i = 0; i < 4; i += 1) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const hinge = new THREE.Group();
    hinge.position.set(Math.cos(a) * (R + 0.002), top - 0.035, Math.sin(a) * (R + 0.002));
    hinge.rotation.y = -a;
    const plate = new THREE.Mesh(finPlate, k.steelDark);
    plate.position.x = 0.016;
    hinge.add(plate);
    if (!k.lite) {
      for (const dy of [-0.01, 0, 0.01]) {
        const s = new THREE.Mesh(slat, k.ring);
        s.position.set(0.016, dy, 0);
        hinge.add(s);
      }
    }
    parent.add(hinge);
    gridFins.push(hinge);
  }
  const pin = geo(k, new THREE.CylinderGeometry(0.003, 0.003, 0.014, 8));
  pin.rotateZ(Math.PI / 2);
  mesh(parent, pin, k.steelDark, R + 0.006, top - 0.07, 0);
  mesh(parent, pin, k.steelDark, -R - 0.006, top - 0.07, 0);
  const spots: [number, number, number][] = [];
  for (const [x, z] of ring(3, R * 0.2)) spots.push([x, 0.012, z]);
  for (const [x, z] of ring(10, R * 0.52, 0.3)) spots.push([x, 0.012, z]);
  for (const [x, z] of ring(20, R * 0.84)) spots.push([x, 0.012, z]);
  engines(k, parent, spots, 0.0052, 0.012);
  const skirt = geo(k, new THREE.CylinderGeometry(R, R * 0.96, 0.012, k.seg, 1, true));
  mesh(parent, skirt, k.ring, 0, 0.006, 0);
}

function buildShip(k: Kit, parent: THREE.Group, flaps: THREE.Object3D[], y0: number) {
  const R = STACK.radius;
  const base = y0;
  const noseBase = y0 + (STACK.noseBase - STACK.shipBase);
  const top = y0 + (STACK.shipTop - STACK.shipBase);
  const body = geo(k, new THREE.CylinderGeometry(R, R, noseBase - base, k.seg, 1));
  mesh(parent, body, k.tiles, 0, (base + noseBase) / 2, 0);
  const pts: THREE.Vector2[] = [];
  const noseLen = top - noseBase;
  const steps = k.lite ? 6 : 12;
  for (let i = 0; i <= steps; i += 1) {
    const u = i / steps;
    pts.push(new THREE.Vector2(Math.max(0.0008, R * Math.pow(Math.cos((u * Math.PI) / 2), 0.8)), noseLen * u));
  }
  const nose = geo(k, new THREE.LatheGeometry(pts, k.seg));
  mesh(parent, nose, k.tiles, 0, noseBase, 0);
  const fwd = geo(k, new THREE.BoxGeometry(0.022, 0.07, 0.004));
  const aft = geo(k, new THREE.BoxGeometry(0.03, 0.1, 0.005));
  const flap = (g: THREE.BufferGeometry, side: number, y: number, reach: number) => {
    const hinge = new THREE.Group();
    hinge.position.set(side * R * 0.92, y, -R * 0.25);
    const plate = new THREE.Mesh(g, k.tiles);
    plate.position.x = side * reach;
    hinge.add(plate);
    parent.add(hinge);
    flaps.push(hinge);
  };
  flap(fwd, 1, noseBase + noseLen * 0.25, 0.011);
  flap(fwd, -1, noseBase + noseLen * 0.25, 0.011);
  flap(aft, 1, base + 0.06, 0.015);
  flap(aft, -1, base + 0.06, 0.015);
  const pin = geo(k, new THREE.CylinderGeometry(0.0026, 0.0026, 0.012, 8));
  pin.rotateX(Math.PI / 2);
  mesh(parent, pin, k.steelDark, R * 0.55, noseBase - 0.03, -R - 0.004);
  mesh(parent, pin, k.steelDark, -R * 0.55, noseBase - 0.03, -R - 0.004);
  const sl: [number, number, number][] = ring(3, R * 0.28).map(([x, z]) => [x, base, z]);
  const vac: [number, number, number][] = ring(3, R * 0.68, Math.PI / 3).map(([x, z]) => [x, base, z]);
  engines(k, parent, sl, 0.006, 0.014);
  engines(k, parent, vac, 0.0105, 0.024);
}

function finish(k: Kit, group: THREE.Group, flaps: THREE.Object3D[], gridFins: THREE.Object3D[]): VehicleModel {
  return {
    group,
    flaps,
    gridFins,
    dispose: () => {
      group.traverse((obj) => {
        if ((obj as THREE.InstancedMesh).isInstancedMesh) (obj as THREE.InstancedMesh).dispose();
      });
      k.geos.forEach((g) => g.dispose());
      k.mats.forEach((m) => m.dispose());
    },
  };
}

/** Full stack: booster plus ship, base at y = 0. */
export function buildStarshipStack(lite: boolean): VehicleModel {
  const k = kit(lite);
  const group = new THREE.Group();
  const flaps: THREE.Object3D[] = [];
  const gridFins: THREE.Object3D[] = [];
  buildBooster(k, group, gridFins);
  buildShip(k, group, flaps, STACK.shipBase);
  return finish(k, group, flaps, gridFins);
}

/** Ship alone, engine plane at y = 0. */
export function buildShipOnly(lite: boolean): VehicleModel {
  const k = kit(lite);
  const group = new THREE.Group();
  const flaps: THREE.Object3D[] = [];
  buildShip(k, group, flaps, 0);
  return finish(k, group, flaps, []);
}

/** Booster alone, base at y = 0. */
export function buildBoosterOnly(lite: boolean): VehicleModel {
  const k = kit(lite);
  const group = new THREE.Group();
  const gridFins: THREE.Object3D[] = [];
  buildBooster(k, group, gridFins);
  return finish(k, group, [], gridFins);
}

/**
 * Launch tower with chopsticks, same local units as the stack (tower ~146 m = 1.19).
 * Origin at the ground under the tower; the launch mount sits at local +X (0.2).
 */
export function buildTower(lite: boolean): VehicleModel {
  const k = kit(lite);
  const group = new THREE.Group();
  const steel = new THREE.MeshPhongMaterial({ color: "#6b737d", specular: "#9aa3ad", shininess: 20 });
  const dark = new THREE.MeshPhongMaterial({ color: "#2c323a", specular: "#555e68", shininess: 20 });
  k.mats.push(steel, dark);
  mesh(group, geo(k, new THREE.BoxGeometry(0.08, 1.19, 0.08)), steel, 0, 1.19 / 2, 0);
  if (!lite) {
    const brace = geo(k, new THREE.BoxGeometry(0.084, 0.006, 0.084));
    for (let y = 0.1; y < 1.16; y += 0.09) mesh(group, brace, dark, 0, y, 0);
  }
  const arm = geo(k, new THREE.BoxGeometry(0.27, 0.022, 0.016));
  const arms = new THREE.Group();
  arms.position.set(0.04, 0.86, 0);
  mesh(arms, arm, dark, 0.135, 0, 0.034);
  mesh(arms, arm, dark, 0.135, 0, -0.034);
  group.add(arms);
  group.userData.arms = arms;
  mesh(group, geo(k, new THREE.CylinderGeometry(0.085, 0.085, 0.03, k.seg)), dark, 0.2, 0.12, 0);
  const leg = geo(k, new THREE.BoxGeometry(0.014, 0.105, 0.014));
  for (const [x, z] of ring(6, 0.07)) mesh(group, leg, dark, 0.2 + x, 0.052, z);
  return finish(k, group, [], []);
}

const NL = "\n";

/** Shock-diamond plume: additive cone, banded along its length, widening and dimming with altitude. */
export const plumeVertex = [
  "varying vec2 vUvP;",
  "varying vec3 vNP;",
  "varying vec3 vVP;",
  "void main() {",
  "  vUvP = uv;",
  "  vec4 mv = modelViewMatrix * vec4(position, 1.0);",
  "  vNP = normalize(normalMatrix * normal);",
  "  vVP = normalize(-mv.xyz);",
  "  gl_Position = projectionMatrix * mv;",
  "}",
].join(NL);

export const plumeFragment = [
  "uniform float uTime;",
  "uniform float uThrottle;",
  "uniform float uAlt;",
  "uniform float uVac;",
  "uniform vec3 uHot;",
  "varying vec2 vUvP;",
  "varying vec3 vNP;",
  "varying vec3 vVP;",
  "void main() {",
  "  float along = 1.0 - vUvP.y;",
  "  float rim = pow(abs(dot(normalize(vNP), normalize(vVP))), 0.7);",
  "  float cells = 5.0 - 2.0 * uAlt;",
  "  float d = pow(0.5 + 0.5 * cos(along * cells * 6.2831 - uTime * 9.0), 6.0) * (1.0 - along) * (1.0 - 0.7 * uAlt);",
  "  float body = pow(1.0 - along, 1.3 + 0.8 * uAlt);",
  "  float flick = 0.92 + 0.08 * sin(uTime * 47.0 + along * 20.0);",
  "  vec3 col = mix(vec3(1.0, 0.96, 0.85), uHot, smoothstep(0.0, 0.45, along));",
  "  col = mix(col, vec3(0.55, 0.7, 1.0), d * 0.35);",
  "  float a = (body * 0.75 + d * 0.9) * rim * flick * uThrottle * (1.0 - 0.55 * uAlt) * (1.0 - 0.25 * uVac);",
  "  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));",
  "}",
].join(NL);

/** Re-entry plasma sheath: glow on the windward (-Z, tiled) side, brighter at flap edges, flickering. */
export const plasmaVertex = [
  "varying vec3 vSgP;",
  "varying vec3 vSgN;",
  "varying vec3 vSgV;",
  "void main() {",
  "  vSgP = position;",
  "  vSgN = normalize(normalMatrix * normal);",
  "  vec4 mv = modelViewMatrix * vec4(position, 1.0);",
  "  vSgV = normalize(-mv.xyz);",
  "  gl_Position = projectionMatrix * mv;",
  "}",
].join(NL);

export const plasmaFragment = [
  "uniform float uTime;",
  "uniform float uIntensity;",
  "uniform float uLite;",
  "varying vec3 vSgP;",
  "varying vec3 vSgN;",
  "varying vec3 vSgV;",
  "void main() {",
  "  vec3 n = normalize(vSgP);",
  "  float belly = smoothstep(-0.15, 0.85, -n.z);",
  "  float edge = pow(1.0 - abs(dot(normalize(vSgN), normalize(vSgV))), 1.6);",
  "  float flaps = smoothstep(0.55, 1.0, abs(n.x)) * belly;",
  "  float flick = uLite > 0.5 ? 1.0 : 0.86 + 0.14 * sin(uTime * 31.0 + vSgP.y * 40.0) * sin(uTime * 17.0 + vSgP.x * 25.0);",
  "  float heat = belly * (0.55 + 0.45 * edge) + flaps * 0.5;",
  "  vec3 hot = mix(vec3(1.0, 0.42, 0.18), vec3(1.0, 0.55, 0.72), smoothstep(0.2, 0.8, heat));",
  "  vec3 col = mix(hot, vec3(0.62, 0.38, 1.0), edge * 0.65);",
  "  float a = clamp(heat * flick * uIntensity, 0.0, 1.0);",
  "  gl_FragColor = vec4(col, a);",
  "}",
].join(NL);

/** Trailing plasma wake behind the ship. */
export const wakeFragment = [
  "uniform float uTime;",
  "uniform float uIntensity;",
  "varying vec2 vUvP;",
  "varying vec3 vNP;",
  "varying vec3 vVP;",
  "void main() {",
  "  float along = vUvP.y;",
  "  float rim = pow(abs(dot(normalize(vNP), normalize(vVP))), 0.8);",
  "  float flick = 0.85 + 0.15 * sin(uTime * 23.0 + along * 18.0);",
  "  vec3 col = mix(vec3(1.0, 0.5, 0.35), vec3(0.7, 0.4, 1.0), along);",
  "  float a = pow(along, 1.4) * rim * flick * uIntensity * 0.7;",
  "  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));",
  "}",
].join(NL);
