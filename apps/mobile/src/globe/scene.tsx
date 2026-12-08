import {
  approximateTrajectory,
  boosterProgress,
  clusterSites,
  replayProfileFor,
  sampleReplay,
  shortSiteName,
  trackPointAt,
  vehicleHue,
  type LaunchSummary,
  type TrackPoint,
} from "@starglobe/data";
import { publishReplay, replayClock } from "./replay-clock";
import { COUNTRY_LABELS, RIVER_LABELS, SEA_LABELS } from "./geo-labels";
import { publishMobileLabels, type MobileLabel } from "./labels";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { decimateTrack, latLonToVec, lerpAngle, viewAngles } from "./math";
import { atmosFragment, atmosVertex, earthFragment, earthVertex, skyFragment, skyVertex, trailFragment, trailVertex } from "./shaders";

const ALT = 4.6;
const earthAsset = require("../../assets/textures/earth.jpg") as number;
const topoAsset = require("../../assets/textures/topology.png") as number;
const geoAsset = require("../../assets/textures/geo.png") as number;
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
};

export const BASE_PITCH = 1.15;
const lineUniform = { value: 0 };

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

function loadTexture(source: number, color: boolean) {
  const loader = new THREE.TextureLoader();
  return new Promise<THREE.Texture>((resolve, reject) => {
    loader.load(
      source as unknown as string,
      (texture) => {
        texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.anisotropy = 4;
        texture.needsUpdate = true;
        resolve(texture);
      },
      undefined,
      () => reject(new Error("texture")),
    );
  });
}

function Earth() {
  const material = useMemo(() => {
    const blank = blankTexture();
    return new THREE.ShaderMaterial({
      uniforms: {
        uEarth: { value: blank },
        uTopo: { value: blank },
        uGeo: { value: blank },
        uHasMap: { value: 0 },
        uTime: { value: 0 },
        uLine: lineUniform,
      },
      vertexShader: earthVertex,
      fragmentShader: earthFragment,
      toneMapped: false,
    });
  }, []);

  useEffect(() => {
    let alive = true;
    Promise.all([loadTexture(earthAsset, true), loadTexture(topoAsset, false), loadTexture(geoAsset, false)])
      .then(([earth, topo, geo]) => {
        if (!alive) return;
        material.uniforms.uEarth!.value = earth;
        material.uniforms.uTopo!.value = topo;
        material.uniforms.uGeo!.value = geo;
        material.uniforms.uHasMap!.value = 1;
      })
      .catch(() => {
        material.uniforms.uHasMap!.value = 0;
      });
    return () => {
      alive = false;
    };
  }, [material]);

  useFrame(({ clock }) => {
    material.uniforms.uTime!.value = clock.elapsedTime;
  });

  return (
    <mesh material={material}>
      <sphereGeometry args={[1, 72, 48]} />
    </mesh>
  );
}

function Sky() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uMilky: { value: blankTexture() }, uHasSky: { value: 0 } },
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
        })
        .catch(() => undefined);
    }, 350);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [material]);
  const [dim, bright] = useMemo(() => {
    const make = (count: number) => {
      const positions = new Float32Array(count * 3);
      for (let index = 0; index < count; index += 1) {
        const radius = 12 + Math.random() * 6;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        positions[index * 3] = radius * Math.sin(phi) * Math.cos(theta);
        positions[index * 3 + 1] = radius * Math.cos(phi);
        positions[index * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
      }
      return positions;
    };
    return [make(1100), make(130)];
  }, []);
  return (
    <group>
      <mesh material={material}>
        <sphereGeometry args={[22, 32, 24]} />
      </mesh>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[dim, 3]} />
        </bufferGeometry>
        <pointsMaterial color="#b9d8ee" size={1.5} sizeAttenuation={false} transparent opacity={0.7} depthWrite={false} />
      </points>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[bright, 3]} />
        </bufferGeometry>
        <pointsMaterial color="#eaf8ff" size={2.6} sizeAttenuation={false} transparent opacity={0.95} depthWrite={false} />
      </points>
    </group>
  );
}

function Atmosphere() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: atmosVertex,
        fragmentShader: atmosFragment,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
        toneMapped: false,
      }),
    [],
  );
  return (
    <mesh material={material} scale={1.05}>
      <sphereGeometry args={[1, 56, 40]} />
    </mesh>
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
  const position = latLonToVec(launch.pad.latitude, launch.pad.longitude, 1.012);
  const quaternion = useMemo(
    () => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(position.x, position.y, position.z).normalize()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [launch.pad.latitude, launch.pad.longitude],
  );
  const color = vehicleHue(launch.vehicle.family) === "red" ? "#ff3355" : "#7ef0ff";
  useFrame(() => {
    const state = spin.current;
    const scale = Math.max(0.55, Math.min(1.9, state.dist / Math.max(1, state.baseDist || 3.5)));
    inner.current?.scale.setScalar(scale * 0.9);
  });
  return (
    <group position={[position.x, position.y, position.z]} quaternion={quaternion}>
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

function MobileReplay({ launch }: { launch: LaunchSummary }) {
  const profile = useMemo(() => replayProfileFor(launch), [launch]);
  const points = useMemo(() => approximateTrajectory(launch).points, [launch]);
  const ship = useRef<THREE.Group>(null);
  const booster = useRef<THREE.Group>(null);
  const color = profile.accent === "red" ? "#ff3348" : "#7ef0ff";
  useFrame((_, delta) => {
    if (!replayClock.active) return;
    if (replayClock.playing) {
      replayClock.tSec = Math.min(profile.durationSec, replayClock.tSec + delta * replayClock.speed);
      if (replayClock.tSec >= profile.durationSec) replayClock.playing = false;
    }
    const sample = sampleReplay(profile, replayClock.tSec);
    publishReplay(sample);
    const shipPoint = trackPointAt(points, sample.tSec);
    if (ship.current) {
      const pos = liftVec(shipPoint.lat, shipPoint.lon, sample.altKm);
      ship.current.position.copy(pos);
      ship.current.rotation.z = sample.flip ? Math.PI : 0;
    }
    if (booster.current) {
      const show = sample.separated && replayClock.tSec <= profile.boosterEndSec + 8;
      booster.current.visible = show;
      const sep = trackPointAt(points, profile.separationSec);
      const progress = boosterProgress(profile, sample.tSec);
      const back = profile.boosterReturn === "pad" || profile.boosterReturn === "catch" ? 1 : 0.4;
      const lat = sep.lat + (launch.pad.latitude - sep.lat) * back * progress;
      const lon = sep.lon + (launch.pad.longitude - sep.lon) * back * progress;
      booster.current.position.copy(liftVec(lat, lon, Math.max(0, sep.altKm * (1 - progress))));
    }
  });
  return (
    <group>
      <group ref={ship}>
        <mesh>
          <sphereGeometry args={[0.014, 8, 8]} />
          <meshBasicMaterial color={color} />
        </mesh>
        <mesh position={[0, -0.02, 0]}>
          <coneGeometry args={[0.008, 0.035, 6]} />
          <meshBasicMaterial color={color} transparent opacity={0.7} />
        </mesh>
      </group>
      <group ref={booster} visible={false}>
        <mesh>
          <sphereGeometry args={[0.011, 8, 8]} />
          <meshBasicMaterial color={color} />
        </mesh>
      </group>
    </group>
  );
}

function corridorOf(points: TrackPoint[]) {
  const early = points.filter((point) => point.tSec <= 25 * 60);
  return early.length >= 6 ? early : points.slice(0, 48);
}

type LabelSeed = { id: string; text: string; kind: MobileLabel["kind"]; rank: number; priority: number; u: THREE.Vector3 };

function seedLabels(): LabelSeed[] {
  const seeds: LabelSeed[] = [];
  const unit = (lat: number, lon: number) => {
    const v = latLonToVec(lat, lon, 1);
    return new THREE.Vector3(v.x, v.y, v.z);
  };
  for (const [text, lat, lon, kind, rank] of SEA_LABELS) {
    seeds.push({ id: `s:${text}`, text, kind: "sea", rank: kind === 0 ? 0 : Math.max(1, rank), priority: kind === 0 ? 1 : 3 + rank, u: unit(lat, lon) });
  }
  for (const [text, lat, lon, rank] of COUNTRY_LABELS) {
    seeds.push({ id: `c:${text}`, text, kind: "country", rank, priority: 1.5 + rank, u: unit(lat, lon) });
  }
  for (const [text, lat, lon, rank] of RIVER_LABELS) {
    seeds.push({ id: `r:${text}`, text, kind: "river", rank, priority: 6 + rank, u: unit(lat, lon) });
  }
  return seeds;
}

function allowed(seed: LabelSeed, z: number) {
  if (seed.kind === "country") {
    const max = z > 0.8 ? 1 : z > 0.6 ? 2 : z > 0.45 ? 3 : z > 0.33 ? 4 : 5;
    return seed.rank <= max;
  }
  if (seed.kind === "sea") {
    if (seed.rank === 0) return z > 0.3;
    const max = z > 0.85 ? 0 : z > 0.6 ? 1 : z > 0.4 ? 2 : 3;
    return seed.rank <= max;
  }
  const max = z > 0.8 ? 0 : z > 0.62 ? 1 : z > 0.48 ? 2 : z > 0.36 ? 3 : 5;
  return seed.rank <= max;
}

function Rig({
  spin,
  focus,
  reduce,
  launches,
}: {
  spin: MutableRefObject<Spin>;
  focus: { lat: number; lon: number } | null;
  reduce: boolean;
  launches: LaunchSummary[];
}) {
  const { camera, size } = useThree();
  const seeds = useMemo(seedLabels, []);
  const pads = useMemo(() => {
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
    return clusterSites([...unique.values()]);
  }, [launches]);
  const focusKey = focus ? `${focus.lat.toFixed(3)},${focus.lon.toFixed(3)}` : "";
  const lastKey = useRef("");
  const stamp = useRef(0);
  useFrame((_, delta) => {
    const state = spin.current;
    const cam = camera as THREE.PerspectiveCamera;
    const tanV = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const aspect = size.width / Math.max(1, size.height);
    // Fit the whole globe with ~9% margin on each side (portrait fits the width).
    const base = Math.sqrt(1 + 1 / Math.pow(0.82 * tanV * Math.min(1, aspect), 2));
    state.baseDist = base;
    if (!state.ready) {
      state.dist = base;
      state.ready = true;
    }
    const now = Date.now();
    if (focus && focusKey !== lastKey.current) {
      lastKey.current = focusKey;
      state.holdUntil = now + 1800;
      state.hold = true;
      state.lastTouch = now;
    }
    if (!focus) lastKey.current = "";
    const step = 1 - Math.pow(0.04, delta);
    if (state.dragging) {
      state.hold = false;
      state.lastTouch = now;
    } else if (focus && state.hold && now < state.holdUntil) {
      const target = viewAngles(focus.lat, focus.lon);
      state.yaw = lerpAngle(state.yaw, target.yaw, step);
      state.pitch += (target.pitch - state.pitch) * step;
    } else if (now - state.lastTouch > 2000) {
      // Idle: glide back to the base view and keep turning.
      state.hold = false;
      const back = 1 - Math.pow(0.18, delta);
      state.dist += (base - state.dist) * back;
      state.pitch += (BASE_PITCH - state.pitch) * back;
      if (!reduce) state.yaw -= delta * 0.12;
    }
    state.dist = Math.max(1.9, Math.min(base * 1.12, state.dist));
    const dist = state.dist;
    const pitch = Math.max(0.34, Math.min(2.2, state.pitch));
    state.pitch = pitch;
    camera.position.set(dist * Math.sin(pitch) * Math.sin(state.yaw), dist * Math.cos(pitch), dist * Math.sin(pitch) * Math.cos(state.yaw));
    camera.lookAt(0, 0, 0);
    const zoom = dist / base;
    lineUniform.value = Math.max(0, Math.min(1, (1 - zoom) / 0.6));
    stamp.current += delta;
    if (stamp.current < 0.1) return;
    stamp.current = 0;

    const cx = camera.position.x / dist;
    const cy = camera.position.y / dist;
    const cz = camera.position.z / dist;
    const horizon = 1 / dist;
    const fontScale = 1 + Math.max(0, 1 - zoom) * 0.45;
    const candidates: { label: MobileLabel; priority: number; w: number; h: number }[] = [];
    const project = (u: THREE.Vector3, lift: number) => {
      const facing = u.x * cx + u.y * cy + u.z * cz;
      const margin = facing - horizon - 0.1;
      if (margin <= 0) return null;
      const point = new THREE.Vector3(u.x * lift, u.y * lift, u.z * lift).project(camera);
      return { x: (point.x * 0.5 + 0.5) * size.width, y: (-point.y * 0.5 + 0.5) * size.height, opacity: Math.min(1, margin / 0.22) };
    };
    const close = zoom < 0.4;
    for (const cluster of pads) {
      const rows = close && cluster.members.length > 1 ? cluster.members : [{ id: cluster.id, name: cluster.label, latitude: cluster.latitude, longitude: cluster.longitude, hot: cluster.members.some((member) => member.hot) }];
      rows.forEach((member, index) => {
        const world = latLonToVec(member.latitude, member.longitude, 1);
        const hit = project(new THREE.Vector3(world.x, world.y, world.z), 1.012);
        if (!hit) return;
        const raw = rows.length > 1 ? shortSiteName(member.name) : cluster.label;
        const text = (raw.split(",")[0] ?? raw).trim();
        const fontSize = 9 * fontScale;
        candidates.push({
          label: { id: `p:${member.id}`, text, kind: "site", x: hit.x + 8, y: hit.y + (index - (rows.length - 1) / 2) * 12, opacity: hit.opacity, size: fontSize, hot: member.hot },
          priority: 0,
          w: text.length * fontSize * 0.62 + 12,
          h: fontSize * 1.5,
        });
      });
    }
    for (const seed of seeds) {
      if (!allowed(seed, zoom)) continue;
      const hit = project(seed.u, 1.004);
      if (!hit) continue;
      const fontSize = (seed.kind === "country" ? 8.5 : seed.kind === "river" ? 8 : 9.5) * fontScale;
      const width = seed.text.length * fontSize * (seed.kind === "country" ? 0.78 : 0.56);
      candidates.push({
        label: { id: seed.id, text: seed.text, kind: seed.kind, x: hit.x, y: hit.y, opacity: hit.opacity, size: fontSize, hot: false },
        priority: seed.priority,
        w: width,
        h: fontSize * 1.6,
      });
    }
    candidates.sort((a, b) => a.priority - b.priority);
    const placed: { x0: number; x1: number; y0: number; y1: number }[] = [];
    const out: MobileLabel[] = [];
    for (const item of candidates) {
      const centered = item.label.kind !== "site";
      const x0 = centered ? item.label.x - item.w / 2 : item.label.x - 8;
      const x1 = x0 + item.w;
      const y0 = item.label.y - item.h / 2;
      const y1 = y0 + item.h;
      if (x1 < 0 || x0 > size.width || y1 < 0 || y0 > size.height) continue;
      if (placed.some((box) => x0 < box.x1 + 3 && x1 > box.x0 - 3 && y0 < box.y1 + 2 && y1 > box.y0 - 2)) continue;
      placed.push({ x0, x1, y0, y1 });
      out.push(item.label);
      if (out.length >= 48) break;
    }
    publishMobileLabels(out);
  });
  return null;
}

export function GlobeScene({
  launches,
  selectedId,
  focusId,
  spin,
  reduce,
  replayLaunch = null,
}: {
  launches: LaunchSummary[];
  selectedId: string | null;
  focusId: string | null;
  spin: MutableRefObject<Spin>;
  reduce: boolean;
  replayLaunch?: LaunchSummary | null;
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
      color: vehicleHue(launch.vehicle.family) === "red" ? "#ff3348" : "#7ef0ff",
      points: decimateTrack(corridorOf(approximateTrajectory(launch).points)),
    }));
  }, [launches, selectedId]);
  const focus = useMemo(() => {
    const launch = focusId ? launches.find((item) => item.id === focusId) : null;
    if (!launch) return null;
    return { lat: launch.pad.latitude, lon: launch.pad.longitude };
  }, [launches, focusId]);
  const last = useRef<{ x: number; y: number } | null>(null);
  const { camera: dragCamera, size: dragSize } = useThree();
  return (
    <>
      <Sky />
      <Earth />
      <Atmosphere />
      <Markers launches={launches} spin={spin} />
      {tracks.map((track) => (
        <Trail key={track.id} points={track.points} color={track.color} animate={!reduce && track.id === (selectedId ?? tracks[0]?.id)} />
      ))}
      <Rig spin={spin} focus={focus} reduce={reduce} launches={launches} />
      {replayLaunch && !reduce ? <MobileReplay launch={replayLaunch} /> : null}
      <mesh
        onPointerDown={(event) => {
          event.stopPropagation();
          spin.current.dragging = true;
          spin.current.lastTouch = Date.now();
          last.current = pointer(event);
        }}
        onPointerMove={(event) => {
          if (!spin.current.dragging || !last.current) return;
          const next = pointer(event);
          // Radians of globe rotation per screen pixel at the front surface; the globe follows the finger.
          const fov = (dragCamera as THREE.PerspectiveCamera).fov;
          const perPx = (2 * Math.max(0.2, spin.current.dist - 1) * Math.tan(THREE.MathUtils.degToRad(fov / 2))) / Math.max(1, dragSize.height);
          spin.current.yaw -= (next.x - last.current.x) * perPx;
          spin.current.pitch -= (next.y - last.current.y) * perPx;
          spin.current.lastTouch = Date.now();
          last.current = next;
        }}
        onPointerUp={() => {
          spin.current.dragging = false;
          spin.current.lastTouch = Date.now();
          last.current = null;
        }}
        onPointerLeave={() => {
          spin.current.dragging = false;
          spin.current.lastTouch = Date.now();
          last.current = null;
        }}
      >
        <sphereGeometry args={[10, 12, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} side={THREE.BackSide} />
      </mesh>
    </>
  );
}
