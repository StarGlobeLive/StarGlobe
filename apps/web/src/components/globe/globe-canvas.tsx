"use client";

import { approximateTrajectory, clusterSites, destinationPoint, replayProfileFor, shortSiteName, vehicleHue, type LaunchSummary, type TrackPoint } from "@starglobe/data";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { publishLabels, type ScreenLabel } from "./label-bus";
import { atmosFragment, atmosVertex, earthFragment, earthVertex, ribbonFragment, ribbonVertex, skyFragment, skyVertex, trailFragment, trailVertex } from "./shaders";
import { ReplayVisual } from "./replay-visual";
import type { SiteModel } from "./types";

const ALT_EXAG = 5.4;

export function latLonToVec3(lat: number, lon: number, radius: number) {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lon + 180) * Math.PI) / 180;
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  );
}

function makeTexture(url: string, color: boolean) {
  const loader = new THREE.TextureLoader();
  return new Promise<THREE.Texture>((resolve, reject) => {
    loader.load(
      url,
      (texture) => {
        texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        texture.anisotropy = 8;
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.needsUpdate = true;
        resolve(texture);
      },
      undefined,
      () => reject(new Error(url)),
    );
  });
}

function blankTexture() {
  const texture = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  texture.needsUpdate = true;
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
}

function Earth({
  stateMix,
  onMiss,
}: {
  stateMix: MutableRefObject<number>;
  onMiss: () => void;
}) {
  const material = useMemo(() => {
    const blank = blankTexture();
    return new THREE.ShaderMaterial({
      uniforms: {
        uEarth: { value: blank },
        uTopo: { value: blank },
        uBorders: { value: blank },
        uHasMap: { value: 0 },
        uState: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: earthVertex,
      fragmentShader: earthFragment,
      toneMapped: false,
    });
  }, []);

  useEffect(() => {
    let alive = true;
    Promise.all([
      makeTexture("/textures/earth.jpg", true),
      makeTexture("/textures/topology.png", false),
      makeTexture("/textures/borders.png", false),
    ])
      .then(([earth, topo, borders]) => {
        if (!alive) return;
        material.uniforms.uEarth.value = earth;
        material.uniforms.uTopo.value = topo;
        material.uniforms.uBorders.value = borders;
        material.uniforms.uHasMap.value = 1;
      })
      .catch(() => {
        material.uniforms.uHasMap.value = 0;
      });
    return () => {
      alive = false;
    };
  }, [material]);

  useFrame(({ clock }) => {
    material.uniforms.uTime.value = clock.elapsedTime;
    material.uniforms.uState.value = stateMix.current;
  });

  return (
    <mesh
      material={material}
      onClick={(event) => {
        event.stopPropagation();
        onMiss();
      }}
    >
      <sphereGeometry args={[1, 96, 64]} />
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
    const idle = window.requestIdleCallback?.bind(window);
    const load = () => {
      makeTexture("/textures/milkyway.jpg", true)
        .then((texture) => {
          if (!alive) return;
          material.uniforms.uMilky.value = texture;
          material.uniforms.uHasSky.value = 1;
        })
        .catch(() => undefined);
    };
    if (idle) {
      const id = idle(load);
      return () => {
        alive = false;
        window.cancelIdleCallback?.(id);
      };
    }
    const timer = window.setTimeout(load, 400);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [material]);
  const stars = useMemo(() => {
    const count = 1600;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const radius = 16 + Math.random() * 8;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.cos(phi);
      positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    return positions;
  }, []);
  return (
    <group>
      <mesh material={material}>
        <sphereGeometry args={[28, 48, 32]} />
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
      <sphereGeometry args={[1, 64, 48]} />
    </mesh>
  );
}

function Trail({ points, color, cruise = true }: { points: TrackPoint[]; color: string; cruise?: boolean }) {
  const geometry = useMemo(() => {
    const positions = new Float32Array(points.length * 3);
    const fades = new Float32Array(points.length);
    points.forEach((point, index) => {
      const radius = 1 + (point.altKm / 6371) * ALT_EXAG;
      const vec = latLonToVec3(point.lat, point.lon, radius);
      positions[index * 3] = vec.x;
      positions[index * 3 + 1] = vec.y;
      positions[index * 3 + 2] = vec.z;
      fades[index] = index / Math.max(1, points.length - 1);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("aFade", new THREE.BufferAttribute(fades, 1));
    return geo;
  }, [points]);
  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uHead: { value: 0 },
        uSettle: { value: 0 },
      },
      vertexShader: trailVertex,
      fragmentShader: trailFragment,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
  }, [color]);
  const line = useMemo(() => new THREE.Line(geometry, material), [geometry, material]);
  const head = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cycle = cruise && !reduce ? (clock.elapsedTime % 9) / 9 : 1;
    material.uniforms.uHead.value = cycle;
    material.uniforms.uSettle.value = !cruise || reduce || cycle > 0.92 ? 1 : 0;
    const fade = cycle;
    const count = geometry.getAttribute("position").count;
    const index = Math.min(count - 1, Math.floor(fade * (count - 1)));
    const position = geometry.getAttribute("position") as THREE.BufferAttribute;
    if (head.current) {
      head.current.visible = cruise && !reduce;
      head.current.position.set(position.getX(index), position.getY(index), position.getZ(index));
    }
  });
  return (
    <group>
      <primitive object={line} />
      <mesh ref={head}>
        <sphereGeometry args={[0.018, 10, 10]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
    </group>
  );
}

const CORRIDOR_SEC = 25 * 60;

function corridorPoints(points: TrackPoint[]) {
  const early = points.filter((point) => point.tSec <= CORRIDOR_SEC);
  return early.length >= 6 ? early : points.slice(0, Math.max(6, Math.floor(points.length * 0.28)));
}

function LaunchTrail({ launch }: { launch: LaunchSummary }) {
  const points = useMemo(() => corridorPoints(approximateTrajectory(launch).points), [launch]);
  const color = vehicleHue(launch.vehicle.family) === "red" ? "#ff3348" : "#7ef0ff";
  return <Trail points={points} color={color} />;
}

function PulseRing({ color }: { color: string }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const scale = 1 + Math.sin(clock.elapsedTime * 2.2) * 0.16;
    ref.current?.scale.setScalar(scale);
  });
  return (
    <mesh ref={ref} rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[0.04, 0.0022, 8, 48]} />
      <meshBasicMaterial color={color} transparent opacity={0.95} toneMapped={false} />
    </mesh>
  );
}

function Markers({
  sites,
  tones,
  selected,
  pulseId,
  onSelect,
}: {
  sites: SiteModel[];
  tones: Record<string, "red" | "cyan">;
  selected: string | null;
  pulseId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <group>
      {sites.map((site) => {
        const position = latLonToVec3(site.latitude, site.longitude, 1.012);
        const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), position.clone().normalize());
        const hot = tones[site.id] === "red";
        const color = hot ? "#ff3348" : "#7ef0ff";
        const active = selected === site.id;
        return (
          <group key={site.id} position={position} quaternion={quaternion}>
            <mesh
              onClick={(event) => {
                event.stopPropagation();
                onSelect(site.id);
              }}
            >
              <sphereGeometry args={[active ? 0.018 : 0.011, 16, 16]} />
              <meshBasicMaterial color={color} toneMapped={false} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[active ? 0.04 : 0.026, 0.0015, 8, 40]} />
              <meshBasicMaterial color={color} transparent opacity={0.9} toneMapped={false} />
            </mesh>
            {pulseId === site.id ? <PulseRing color={color} /> : null}
          </group>
        );
      })}
    </group>
  );
}

function projectSite(lat: number, lon: number, camera: THREE.Camera, width: number, height: number) {
  const world = latLonToVec3(lat, lon, 1.02);
  const normal = world.clone().normalize();
  const facing = normal.dot(camera.position.clone().sub(world).normalize());
  const opacity = THREE.MathUtils.smoothstep(facing, 0.24, 0.55);
  const ndc = world.clone().project(camera);
  return {
    x: (ndc.x * 0.5 + 0.5) * width,
    y: (-ndc.y * 0.5 + 0.5) * height,
    opacity: facing > 0.24 ? opacity : 0,
  };
}

function Rig({
  focus,
  sites,
  tones,
  selected,
  expanded,
  reduce,
  stateMix,
}: {
  focus: [number, number, number] | null;
  sites: SiteModel[];
  tones: Record<string, "red" | "cyan">;
  selected: string | null;
  expanded: string | null;
  reduce: boolean;
  stateMix: MutableRefObject<number>;
}) {
  const { camera, gl, size } = useThree();
  const controls = useMemo(() => {
    const next = new OrbitControls(camera, gl.domElement);
    next.enablePan = false;
    next.enableDamping = true;
    next.dampingFactor = 0.08;
    next.rotateSpeed = 0.55;
    next.zoomSpeed = 0.65;
    next.minDistance = 1.22;
    next.maxDistance = 5.6;
    next.autoRotate = !reduce;
    next.autoRotateSpeed = 0.16;
    return next;
  }, [camera, gl, reduce]);
  const clusters = useMemo(() => clusterSites(sites), [sites]);
  const flying = useRef(0);
  const idle = useRef(0);
  const dragging = useRef(false);
  const spinTarget = useRef(reduce ? 0 : 0.16);
  const spin = useRef(reduce ? 0 : 0.16);
  const focusKey = focus ? focus.join(",") : "";
  useEffect(() => {
    flying.current = focus ? 2.4 : 0;
    if (focus) spinTarget.current = 0;
  }, [focusKey, focus]);
  useEffect(() => {
    const start = () => {
      dragging.current = true;
      spinTarget.current = 0;
      flying.current = 0;
      idle.current = 0;
    };
    const end = () => {
      dragging.current = false;
      idle.current = 0;
    };
    controls.addEventListener("start", start);
    controls.addEventListener("end", end);
    return () => {
      controls.removeEventListener("start", start);
      controls.removeEventListener("end", end);
      controls.dispose();
    };
  }, [controls]);
  const stamp = useRef(0);
  useFrame((_, delta) => {
    const distance = camera.position.length();
    stateMix.current = THREE.MathUtils.clamp((2.15 - distance) / 0.75, 0, 1);
    if (focus && flying.current > 0) {
      const radial = new THREE.Vector3(...focus).normalize();
      const ease = 1 - Math.pow(0.22, delta);
      camera.position.lerp(radial.clone().multiplyScalar(1.7), ease);
      controls.target.lerp(radial.clone().multiplyScalar(0.08), ease);
      flying.current = Math.max(0, flying.current - delta);
      spinTarget.current = 0;
      idle.current = 0;
    } else if (!reduce && !focus && !dragging.current) {
      idle.current += delta;
      if (idle.current > 2.6) spinTarget.current = 0.16;
    }
    spin.current += (spinTarget.current - spin.current) * (1 - Math.pow(0.28, delta));
    controls.autoRotate = spin.current > 0.02;
    controls.autoRotateSpeed = spin.current;
    controls.update();
    stamp.current += delta;
    if (stamp.current < 0.08) return;
    stamp.current = 0;
    const close = distance < 2.02;
    const labels: ScreenLabel[] = [];
    for (const cluster of clusters) {
      const open = close || expanded === cluster.id || cluster.members.some((member) => member.id === selected);
      if (!open) {
        const spot = projectSite(cluster.latitude, cluster.longitude, camera, size.width, size.height);
        const hot = cluster.members.some((member) => tones[member.id] === "red");
        labels.push({
          id: cluster.id,
          siteId: cluster.members[0]!.id,
          name: cluster.members.length === 1 ? shortSiteName(cluster.members[0]!.name) : cluster.label,
          x: spot.x,
          y: spot.y,
          anchorX: spot.x,
          anchorY: spot.y,
          opacity: spot.opacity,
          hot,
          cluster: cluster.members.length > 1,
          leader: false,
        });
        continue;
      }
      const pads = cluster.members.map((member) => {
        const spot = projectSite(member.latitude, member.longitude, camera, size.width, size.height);
        return { member, ...spot };
      });
      const shown = pads.filter((pad) => pad.opacity > 0.04).sort((a, b) => a.y - b.y);
      shown.forEach((pad, index) => {
        const spread = shown.length > 1 ? (index - (shown.length - 1) / 2) * 40 : 0;
        labels.push({
          id: pad.member.id,
          siteId: pad.member.id,
          name: shortSiteName(pad.member.name),
          x: pad.x + 18,
          y: pad.y + spread,
          anchorX: pad.x,
          anchorY: pad.y,
          opacity: pad.opacity,
          hot: tones[pad.member.id] === "red",
          cluster: false,
          leader: shown.length > 1,
        });
      });
    }
    publishLabels(labels);
  });
  return null;
}

function Ribbon({ points, color, replayKey }: { points: TrackPoint[]; color: string; replayKey: string }) {
  const geometry = useMemo(() => buildRibbon(points), [points]);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(color) }, uHead: { value: 0 } },
        vertexShader: ribbonVertex,
        fragmentShader: ribbonFragment,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    [color],
  );
  const started = useRef(0);
  useEffect(() => {
    started.current = performance.now();
  }, [replayKey]);
  useFrame(() => {
    const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const elapsed = (performance.now() - started.current) / 1600;
    material.uniforms.uHead!.value = reduce ? 1 : Math.min(1, elapsed);
  });
  if (!geometry) return null;
  return <mesh geometry={geometry} material={material} />;
}

function Corridor({ points, color, replayKey, cruise = true }: { points: TrackPoint[]; color: string; replayKey: string; cruise?: boolean }) {
  if (points.length < 2) return null;
  return (
    <group>
      <Ribbon points={points} color={color} replayKey={replayKey} />
      <Trail points={corridorPoints(points)} color={color} cruise={cruise} />
    </group>
  );
}

function buildRibbon(points: TrackPoint[]) {
  const source = corridorPoints(points);
  if (source.length < 2) return null;
  const step = Math.max(1, Math.floor(source.length / 40));
  const sampled = source.filter((_, index) => index % step === 0);
  const last = source[source.length - 1];
  if (last && sampled[sampled.length - 1] !== last) sampled.push(last);
  const vecs = sampled.map((point) => latLonToVec3(point.lat, point.lon, 1 + (point.altKm / 6371) * 2.4));
  const positions: number[] = [];
  const sides: number[] = [];
  const along: number[] = [];
  const indices: number[] = [];
  vecs.forEach((point, index) => {
    const prev = vecs[Math.max(0, index - 1)]!;
    const next = vecs[Math.min(vecs.length - 1, index + 1)]!;
    const tangent = next.clone().sub(prev);
    if (tangent.lengthSq() < 1e-8) tangent.set(0, 1, 0);
    tangent.normalize();
    const side = new THREE.Vector3().crossVectors(point.clone().normalize(), tangent).normalize();
    const left = point.clone().addScaledVector(side, 0.02);
    const right = point.clone().addScaledVector(side, -0.02);
    positions.push(left.x, left.y, left.z, right.x, right.y, right.z);
    sides.push(0, 1);
    const fade = index / Math.max(1, vecs.length - 1);
    along.push(fade, fade);
  });
  for (let index = 0; index < vecs.length - 1; index += 1) {
    const start = index * 2;
    indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("aSide", new THREE.Float32BufferAttribute(sides, 1));
  geo.setAttribute("aAlong", new THREE.Float32BufferAttribute(along, 1));
  geo.setIndex(indices);
  return geo;
}

function WindowFan({ launch, color }: { launch: LaunchSummary; color: string }) {
  const geometry = useMemo(() => {
    const track = approximateTrajectory(launch);
    const pad = latLonToVec3(launch.pad.latitude, launch.pad.longitude, 1.012);
    const positions = [pad.x, pad.y, pad.z];
    for (let deg = -16; deg <= 16; deg += 2) {
      const dest = destinationPoint(launch.pad.latitude, launch.pad.longitude, track.azimuthDeg + deg, 0.02);
      const point = latLonToVec3(dest.lat, dest.lon, 1.01);
      positions.push(point.x, point.y, point.z);
    }
    positions.push(pad.x, pad.y, pad.z);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    return geo;
  }, [launch]);
  const line = useMemo(() => {
    const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.75, toneMapped: false });
    const object = new THREE.Line(geometry, material);
    object.frustumCulled = false;
    return object;
  }, [color, geometry]);
  return <primitive object={line} />;
}

function orbitLoop(inclination: number, node: number) {
  const inc = (inclination * Math.PI) / 180;
  const shift = (node * Math.PI) / 180;
  const positions: number[] = [];
  for (let index = 0; index <= 160; index += 1) {
    const u = (index / 160) * Math.PI * 2;
    const lat = Math.asin(Math.max(-1, Math.min(1, Math.sin(inc) * Math.sin(u))));
    const lon = Math.atan2(Math.cos(inc) * Math.sin(u), Math.cos(u)) + shift;
    const point = latLonToVec3((lat * 180) / Math.PI, (lon * 180) / Math.PI, 1.016);
    positions.push(point.x, point.y, point.z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return geo;
}

function OrbitLine({ geometry, color }: { geometry: THREE.BufferGeometry; color: string }) {
  const line = useMemo(() => {
    const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.28, toneMapped: false });
    const object = new THREE.Line(geometry, material);
    object.frustumCulled = false;
    return object;
  }, [color, geometry]);
  return <primitive object={line} />;
}

function OrbitRings() {
  const rings = useMemo(
    () => [
      { geo: orbitLoop(51.6, 18), color: "#d7f6ff" },
      { geo: orbitLoop(53, 150), color: "#7ef0ff" },
      { geo: orbitLoop(70, 250), color: "#9fdfff" },
    ],
    [],
  );
  return (
    <group>
      {rings.map((ring) => (
        <OrbitLine key={ring.color} geometry={ring.geo} color={ring.color} />
      ))}
    </group>
  );
}

export function GlobeCanvas({
  sites,
  tones,
  selected,
  expanded = null,
  focus,
  pulseId = null,
  showOrbits = false,
  trackLaunch,
  trackPoints = null,
  replayLaunch = null,
  onSelect,
}: {
  sites: SiteModel[];
  tones: Record<string, "red" | "cyan">;
  selected: string | null;
  expanded?: string | null;
  focus: [number, number, number] | null;
  pulseId?: string | null;
  showOrbits?: boolean;
  trackLaunch: LaunchSummary | null;
  trackPoints?: TrackPoint[] | null;
  replayLaunch?: LaunchSummary | null;
  onSelect: (id: string) => void;
}) {
  const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const stateMix = useRef(0);
  const color = trackPoints?.length ? "#ff3348" : trackLaunch && vehicleHue(trackLaunch.vehicle.family) === "red" ? "#ff3348" : "#7ef0ff";
  const shown = useMemo(() => {
    if (trackPoints?.length) return trackPoints;
    return trackLaunch ? approximateTrajectory(trackLaunch).points : [];
  }, [trackLaunch, trackPoints]);
  return (
    <Canvas
      camera={{ position: [0.2, 0.42, 3.9], fov: 38, near: 0.01, far: 80 }}
      dpr={[1, 1.5]}
      gl={{ antialias: true, powerPreference: "high-performance", alpha: false }}
      onPointerMissed={() => onSelect("")}
    >
      <color attach="background" args={["#03060c"]} />
      <Sky />
      <Earth stateMix={stateMix} onMiss={() => onSelect("")} />
      <Atmosphere />
      <Markers sites={sites} tones={tones} selected={selected} pulseId={pulseId} onSelect={onSelect} />
      {shown.length ? <Corridor points={shown} color={color} replayKey={trackLaunch?.id ?? "track"} cruise={!replayLaunch} /> : null}
      {trackLaunch ? <WindowFan launch={trackLaunch} color={color} /> : null}
      {replayLaunch ? <ReplayVisual launch={replayLaunch} profile={replayProfileFor(replayLaunch)} /> : null}
      {showOrbits ? <OrbitRings /> : null}
      <Rig focus={focus} sites={sites} tones={tones} selected={selected} expanded={expanded} reduce={reduce} stateMix={stateMix} />
    </Canvas>
  );
}
