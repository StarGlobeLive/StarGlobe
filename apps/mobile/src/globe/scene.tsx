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
import { publishMobileLabels } from "./labels";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { decimateTrack, latLonToVec, lerpAngle, viewAngles } from "./math";
import { atmosFragment, atmosVertex, earthFragment, earthVertex, skyFragment, skyVertex, trailFragment, trailVertex } from "./shaders";

const ALT = 4.6;
const earthAsset = require("../../assets/textures/earth.jpg") as number;
const topoAsset = require("../../assets/textures/topology.png") as number;
const borderAsset = require("../../assets/textures/borders.png") as number;
const milkyAsset = require("../../assets/textures/milkyway.jpg") as number;

export type Spin = {
  yaw: number;
  pitch: number;
  dist: number;
  dragging: boolean;
  hold: boolean;
  holdUntil: number;
  resumeAt: number;
};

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
        uBorders: { value: blank },
        uHasMap: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: earthVertex,
      fragmentShader: earthFragment,
      toneMapped: false,
    });
  }, []);

  useEffect(() => {
    let alive = true;
    Promise.all([loadTexture(earthAsset, true), loadTexture(topoAsset, false), loadTexture(borderAsset, false)])
      .then(([earth, topo, borders]) => {
        if (!alive) return;
        material.uniforms.uEarth!.value = earth;
        material.uniforms.uTopo!.value = topo;
        material.uniforms.uBorders!.value = borders;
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
      <sphereGeometry args={[1, 48, 32]} />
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
  const stars = useMemo(() => {
    const count = 480;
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
  }, []);
  return (
    <group>
      <mesh material={material}>
        <sphereGeometry args={[22, 32, 24]} />
      </mesh>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[stars, 3]} />
        </bufferGeometry>
        <pointsMaterial color="#d7f6ff" size={0.045} sizeAttenuation transparent opacity={0.85} depthWrite={false} />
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
    <mesh material={material} scale={1.035}>
      <sphereGeometry args={[1, 40, 28]} />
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

function Markers({ launches }: { launches: LaunchSummary[] }) {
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
      {pads.map((launch) => {
        const position = latLonToVec(launch.pad.latitude, launch.pad.longitude, 1.012);
        const quaternion = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(position.x, position.y, position.z).normalize(),
        );
        const color = vehicleHue(launch.vehicle.family) === "red" ? "#ff3355" : "#7ef0ff";
        return (
          <group key={launch.pad.id} position={[position.x, position.y, position.z]} quaternion={quaternion}>
            <mesh>
              <sphereGeometry args={[0.014, 12, 12]} />
              <meshBasicMaterial color={color} toneMapped={false} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.03, 0.0016, 6, 28]} />
              <meshBasicMaterial color={color} transparent opacity={0.9} toneMapped={false} />
            </mesh>
          </group>
        );
      })}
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
    if (!focus) lastKey.current = "";
    const step = 1 - Math.pow(0.04, delta);
    const now = Date.now();
    if (focus && focusKey !== lastKey.current) {
      lastKey.current = focusKey;
      state.holdUntil = now + 2200;
      state.hold = true;
    }
    if (state.dragging) {
      state.hold = false;
    } else if (focus && state.hold && now < state.holdUntil) {
      const target = viewAngles(focus.lat, focus.lon);
      state.yaw = lerpAngle(state.yaw, target.yaw, step);
      state.pitch += (target.pitch - state.pitch) * step;
    } else if (now >= state.resumeAt && !reduce) {
      state.hold = false;
      state.yaw += delta * 0.1;
    }
    const dist = state.dist;
    const pitch = Math.max(0.34, Math.min(2.2, state.pitch));
    state.pitch = pitch;
    camera.position.set(dist * Math.sin(pitch) * Math.sin(state.yaw), dist * Math.cos(pitch), dist * Math.sin(pitch) * Math.cos(state.yaw));
    camera.lookAt(0, 0, 0);
    stamp.current += delta;
    if (stamp.current < 0.14) return;
    stamp.current = 0;
    const close = dist < 2.05;
    const labels = pads.flatMap((cluster) => {
      const rows = close && cluster.members.length > 1 ? cluster.members : [{ id: cluster.id, name: cluster.label, latitude: cluster.latitude, longitude: cluster.longitude, hot: cluster.members.some((member) => member.hot) }];
      return rows.map((member, index) => {
        const world = latLonToVec(member.latitude, member.longitude, 1.02);
        const length = Math.hypot(world.x, world.y, world.z) || 1;
        const vx = camera.position.x - world.x;
        const vy = camera.position.y - world.y;
        const vz = camera.position.z - world.z;
        const vlen = Math.hypot(vx, vy, vz) || 1;
        const facing = (world.x / length) * (vx / vlen) + (world.y / length) * (vy / vlen) + (world.z / length) * (vz / vlen);
        const projected = new THREE.Vector3(world.x, world.y, world.z).project(camera);
        const opacity = facing > 0.12 ? Math.min(1, (facing - 0.12) / 0.28) : 0;
        return {
          id: member.id,
          name: rows.length > 1 ? shortSiteName(member.name) : cluster.label,
          x: (projected.x * 0.5 + 0.5) * size.width,
          y: (-projected.y * 0.5 + 0.5) * size.height + (index - (rows.length - 1) / 2) * 22,
          opacity,
          hot: member.hot,
        };
      });
    });
    publishMobileLabels(labels);
  });
  return null;
}

export function GlobeScene({
  launches,
  selectedId,
  spin,
  reduce,
  replayLaunch = null,
}: {
  launches: LaunchSummary[];
  selectedId: string | null;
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
    const launch = launches.find((item) => item.id === selectedId) ?? launches[0];
    if (!launch) return null;
    return { lat: launch.pad.latitude, lon: launch.pad.longitude };
  }, [launches, selectedId]);
  const last = useRef<{ x: number; y: number } | null>(null);
  return (
    <>
      <Sky />
      <Earth />
      <Atmosphere />
      <Markers launches={launches} />
      {tracks.map((track) => (
        <Trail key={track.id} points={track.points} color={track.color} animate={!reduce && track.id === (selectedId ?? tracks[0]?.id)} />
      ))}
      <Rig spin={spin} focus={focus} reduce={reduce} launches={launches} />
      {replayLaunch && !reduce ? <MobileReplay launch={replayLaunch} /> : null}
      <mesh
        onPointerDown={(event) => {
          event.stopPropagation();
          spin.current.dragging = true;
          last.current = pointer(event);
        }}
        onPointerMove={(event) => {
          if (!spin.current.dragging || !last.current) return;
          const next = pointer(event);
          spin.current.yaw -= (next.x - last.current.x) * 0.008;
          spin.current.pitch += (next.y - last.current.y) * 0.006;
          last.current = next;
        }}
        onPointerUp={() => {
          spin.current.dragging = false;
          spin.current.resumeAt = Date.now() + 3500;
          last.current = null;
        }}
        onPointerLeave={() => {
          spin.current.dragging = false;
          spin.current.resumeAt = Date.now() + 3500;
          last.current = null;
        }}
      >
        <sphereGeometry args={[1.2, 16, 12]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </>
  );
}
