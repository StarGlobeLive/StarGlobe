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
import { GeoLabels } from "./glyph-labels";
import { moonDir, sunDir, updateSun } from "./sun";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { decimateTrack, latLonToVec, lerpAngle, viewAngles } from "./math";
import { atmosFragment, atmosVertex, billVertex, earthFragment, earthVertex, moonFragment, skyFragment, skyVertex, sunGlowFragment, trailFragment, trailVertex } from "./shaders";

const ALT = 4.6;
const earthAsset = require("../../assets/textures/earth.jpg") as number;
const topoAsset = require("../../assets/textures/topology.png") as number;
const geoAsset = require("../../assets/textures/geo.png") as number;
const lightsAsset = require("../../assets/textures/lights.png") as number;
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
};

export const BASE_PITCH = 1.15;
const lineUniform = { value: 0 };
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
        uLights: { value: blank },
        uClouds: { value: blank },
        uSun: sunUniform,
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
    Promise.all([loadTexture(earthAsset, true), loadTexture(topoAsset, false), loadTexture(geoAsset, false), loadTexture(lightsAsset, false), loadTexture(cloudsAsset, false)])
      .then(([earth, topo, geo, lights, clouds]) => {
        if (!alive) return;
        material.uniforms.uEarth!.value = earth;
        material.uniforms.uTopo!.value = topo;
        material.uniforms.uGeo!.value = geo;
        material.uniforms.uLights!.value = lights;
        clouds.wrapS = THREE.RepeatWrapping;
        clouds.needsUpdate = true;
        material.uniforms.uClouds!.value = clouds;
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
        uniforms: { uSun: sunUniform },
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
  useFrame(() => {
    const state = spin.current;
    if (!state.ready) return;
    const cam = camera as THREE.PerspectiveCamera;
    const dist = Math.max(1.2, state.dist);
    const cx = cam.position.x / dist;
    const cy = cam.position.y / dist;
    const cz = cam.position.z / dist;
    const horizon = 1 / dist;
    const zoom = dist / Math.max(1, state.baseDist);
    const view = far.material.uniforms.uView!.value as THREE.Vector2;
    view.set(size.width, size.height);
    (mark.material.uniforms.uView!.value as THREE.Vector2).copy(view);
    (moon.material.uniforms.uView!.value as THREE.Vector2).copy(view);
    (far.material.uniforms.uCenter!.value as THREE.Vector3).copy(sunDir).multiplyScalar(16);
    far.material.uniforms.uSize!.value = 420;
    far.material.uniforms.uIntensity!.value = 0.95;
    (mark.material.uniforms.uCenter!.value as THREE.Vector3).copy(sunDir).multiplyScalar(1.012);
    mark.material.uniforms.uSize!.value = 54 / Math.max(0.7, Math.min(1.3, zoom));
    const facing = sunDir.x * cx + sunDir.y * cy + sunDir.z * cz;
    mark.material.uniforms.uIntensity!.value = Math.max(0, Math.min(1, (facing - horizon - 0.04) / 0.16)) * 0.95;
    (moon.material.uniforms.uCenter!.value as THREE.Vector3).copy(moonDir).multiplyScalar(13);
    moon.material.uniforms.uSize!.value = 34;
    cam.updateMatrixWorld();
    tmp.copy(sunDir).transformDirection(cam.matrixWorldInverse);
    (moon.material.uniforms.uSunView!.value as THREE.Vector3).copy(tmp);
    moon.material.uniforms.uIntensity!.value = 0.92;
  });
  return (
    <group>
      <mesh geometry={far.geometry} material={far.material} frustumCulled={false} renderOrder={4} />
      <mesh geometry={moon.geometry} material={moon.material} frustumCulled={false} renderOrder={3} />
      <mesh geometry={mark.geometry} material={mark.material} frustumCulled={false} renderOrder={6} />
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
  // Flight path drawn progressively behind the ship (same altitude model as the marker).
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
    return new THREE.Line(geometry, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false }));
  }, [points, profile, color]);
  useEffect(() => () => {
    path.geometry.dispose();
    (path.material as THREE.Material).dispose();
  }, [path]);
  // Planned landing zones: booster (pad/tower or offshore) and the ship's end of track.
  const zones = useMemo(() => {
    const sep = trackPointAt(points, profile.separationSec);
    const back = profile.boosterReturn === "pad" || profile.boosterReturn === "catch" ? 1 : 0.4;
    const boosterAt = { lat: sep.lat + (launch.pad.latitude - sep.lat) * back, lon: sep.lon + (launch.pad.longitude - sep.lon) * back };
    const end = trackPointAt(points, profile.durationSec);
    const place = (lat: number, lon: number) => {
      const position = liftVec(lat, lon, 1.5);
      const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), position.clone().normalize());
      return { position, quaternion };
    };
    return { booster: place(boosterAt.lat, boosterAt.lon), ship: place(end.lat, end.lon), shipLands: end.altKm < 5 };
  }, [points, profile, launch.pad.latitude, launch.pad.longitude]);
  const drawn = useRef(-1);
  useFrame((_, delta) => {
    if (!replayClock.active) return;
    if (replayClock.playing) {
      replayClock.tSec = Math.min(profile.durationSec, replayClock.tSec + delta * replayClock.speed);
      if (replayClock.tSec >= profile.durationSec) replayClock.playing = false;
    }
    const sample = sampleReplay(profile, replayClock.tSec);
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
    }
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
      <primitive object={path} />
      <mesh position={zones.booster.position} quaternion={zones.booster.quaternion}>
        <ringGeometry args={[0.016, 0.024, 32]} />
        <meshBasicMaterial color="#ffb547" transparent opacity={0.9} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {zones.shipLands ? (
        <mesh position={zones.ship.position} quaternion={zones.ship.quaternion}>
          <ringGeometry args={[0.016, 0.024, 32]} />
          <meshBasicMaterial color={color} transparent opacity={0.9} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      ) : null}
      <group ref={ship}>
        <mesh>
          <sphereGeometry args={[0.02, 12, 12]} />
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
    if (now - sunStamp.current > 2000) {
      sunStamp.current = now;
      updateSun(now);
    }
    if (focus && focusKey !== lastKey.current) {
      lastKey.current = focusKey;
      state.holdUntil = now + 1800;
      state.hold = true;
      state.lastTouch = now;
    }
    if (!focus) lastKey.current = "";
    const step = 1 - Math.pow(0.04, delta);
    // Flight-path preview: the camera flies to the pad, zooms in and then follows the rocket until the user drags.
    const chase = follow && replayClock.active && replayClock.has;
    if (!chase) closeIn.current = false;
    if (state.dragging) {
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
    const launch = focusId ? launches.find((item) => item.id === focusId) ?? (replayLaunch?.id === focusId ? replayLaunch : null) : null;
    if (!launch) return null;
    return { lat: launch.pad.latitude, lon: launch.pad.longitude };
  }, [launches, focusId, replayLaunch]);
  return (
    <>
      <Sky />
      <Earth />
      <Atmosphere />
      <Markers launches={launches} spin={spin} />
      {tracks.map((track) => (
        <Trail key={track.id} points={track.points} color={track.color} animate={!reduce && track.id === (selectedId ?? tracks[0]?.id)} />
      ))}
      <Rig spin={spin} focus={focus} reduce={reduce} follow={Boolean(replayLaunch) && !reduce} />
      <SunBodies spin={spin} />
      <GeoLabels spin={spin} launches={launches} />
      {replayLaunch && !reduce ? <MobileReplay launch={replayLaunch} /> : null}
    </>
  );
}
