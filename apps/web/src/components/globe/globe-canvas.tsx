"use client";

import { approximateTrajectory, vehicleHue, type LaunchSummary, type TrackPoint } from "@starglobe/data";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { publishLabels } from "./label-bus";
import { atmosFragment, atmosVertex, earthFragment, earthVertex, skyFragment, skyVertex, trailFragment, trailVertex } from "./shaders";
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
  highlight,
  stateMix,
  onMiss,
}: {
  highlight: THREE.Texture;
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
        uHighlight: { value: highlight },
        uHasMap: { value: 0 },
        uState: { value: 0 },
        uTime: { value: 0 },
        uHiColor: { value: new THREE.Color("#ff3348") },
      },
      vertexShader: earthVertex,
      fragmentShader: earthFragment,
      toneMapped: false,
    });
  }, [highlight]);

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
    material.uniforms.uHighlight.value = highlight;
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

function Trail({ points, color }: { points: TrackPoint[]; color: string }) {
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
    const cycle = (clock.elapsedTime % 7) / 7;
    material.uniforms.uHead.value = reduce ? 1 : cycle;
    material.uniforms.uSettle.value = reduce || cycle > 0.92 ? 1 : 0;
    const fade = reduce ? 1 : cycle;
    const count = geometry.getAttribute("position").count;
    const index = Math.min(count - 1, Math.floor(fade * (count - 1)));
    const position = geometry.getAttribute("position") as THREE.BufferAttribute;
    if (head.current) {
      head.current.position.set(position.getX(index), position.getY(index), position.getZ(index));
      head.current.visible = true;
    }
  });
  return (
    <group>
      <primitive object={line} />
      <mesh ref={head}>
        <sphereGeometry args={[0.012, 12, 12]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
    </group>
  );
}

function LaunchTrail({ launch }: { launch: LaunchSummary }) {
  const points = useMemo(() => approximateTrajectory(launch).points, [launch]);
  const color = vehicleHue(launch.vehicle.family) === "red" ? "#ff3355" : "#7ef0ff";
  return <Trail points={points} color={color} />;
}

function Markers({
  sites,
  tones,
  selected,
  onSelect,
}: {
  sites: SiteModel[];
  tones: Record<string, "red" | "cyan">;
  selected: string | null;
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
          </group>
        );
      })}
    </group>
  );
}

function Rig({
  focus,
  sites,
  tones,
  reduce,
  stateMix,
}: {
  focus: [number, number, number] | null;
  sites: SiteModel[];
  tones: Record<string, "red" | "cyan">;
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
    next.autoRotateSpeed = 0.32;
    return next;
  }, [camera, gl, reduce]);
  const flying = useRef(0);
  const focusKey = focus ? focus.join(",") : "";
  useEffect(() => {
    flying.current = focus ? 1.3 : 0;
  }, [focusKey, focus]);
  useEffect(() => {
    const stop = () => {
      controls.autoRotate = false;
      flying.current = 0;
    };
    controls.addEventListener("start", stop);
    return () => {
      controls.removeEventListener("start", stop);
      controls.dispose();
    };
  }, [controls]);
  const stamp = useRef(0);
  useFrame((_, delta) => {
    const distance = camera.position.length();
    stateMix.current = THREE.MathUtils.clamp((2.15 - distance) / 0.75, 0, 1);
    if (focus && flying.current > 0) {
      const radial = new THREE.Vector3(...focus).normalize();
      camera.position.lerp(radial.clone().multiplyScalar(1.58), 1 - Math.pow(0.05, delta));
      controls.target.lerp(radial.clone().multiplyScalar(0.12), 1 - Math.pow(0.05, delta));
      flying.current = Math.max(0, flying.current - delta);
      controls.autoRotate = false;
    }
    controls.update();
    stamp.current += delta;
    if (stamp.current < 0.08) return;
    stamp.current = 0;
    publishLabels(
      sites.map((site) => {
        const position = latLonToVec3(site.latitude, site.longitude, 1.02).project(camera);
        return {
          id: site.id,
          name: shortSite(site.name),
          x: (position.x * 0.5 + 0.5) * size.width,
          y: (-position.y * 0.5 + 0.5) * size.height,
          visible: position.z < 1,
          hot: tones[site.id] === "red",
        };
      }),
    );
  });
  return null;
}

function shortSite(name: string) {
  if (name === "Starbase") return "STARBASE TX";
  if (name === "Vandenberg") return "VANDENBERG";
  if (name === "Kennedy Space Center") return "LC-39A";
  if (name === "Cape Canaveral") return "SLC-40";
  if (name === "Omelek Island") return "OMELEK";
  return name.toUpperCase();
}

export function GlobeCanvas({
  sites,
  tones,
  selected,
  focus,
  trackLaunch,
  trackPoints = null,
  onSelect,
}: {
  sites: SiteModel[];
  tones: Record<string, "red" | "cyan">;
  selected: string | null;
  focus: [number, number, number] | null;
  trackLaunch: LaunchSummary | null;
  trackPoints?: TrackPoint[] | null;
  onSelect: (id: string) => void;
}) {
  const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const stateMix = useRef(0);
  const highlight = useMemo(() => {
    const texture = new THREE.CanvasTexture(document.createElement("canvas"));
    texture.colorSpace = THREE.NoColorSpace;
    return texture;
  }, []);
  return (
    <Canvas
      camera={{ position: [1.5, 0.45, 2.35], fov: 40, near: 0.01, far: 80 }}
      dpr={[1, 1.5]}
      gl={{ antialias: true, powerPreference: "high-performance", alpha: false }}
      onPointerMissed={() => onSelect("")}
    >
      <color attach="background" args={["#03060c"]} />
      <Sky />
      <Earth highlight={highlight} stateMix={stateMix} onMiss={() => onSelect("")} />
      <Atmosphere />
      <Markers sites={sites} tones={tones} selected={selected} onSelect={onSelect} />
      {trackPoints?.length ? <Trail points={trackPoints} color="#ff3355" /> : trackLaunch ? <LaunchTrail launch={trackLaunch} /> : null}
      <Rig focus={focus} sites={sites} tones={tones} reduce={reduce} stateMix={stateMix} />
      <HighlightBridge texture={highlight} launch={trackLaunch} points={trackPoints ?? null} />
    </Canvas>
  );
}

function HighlightBridge({
  texture,
  launch,
  points,
}: {
  texture: THREE.Texture;
  launch: LaunchSummary | null;
  points: TrackPoint[] | null;
}) {
  useEffect(() => {
    let alive = true;
    const canvas = texture.image as HTMLCanvasElement;
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const sampled = points?.length ? points : launch ? approximateTrajectory(launch).points : [];
    if (!sampled.length) {
      texture.needsUpdate = true;
      return;
    }
    void import("@starglobe/data/overflight").then(({ countriesAlong, COUNTRIES }) => {
      if (!alive) return;
      const track = { points: sampled };
      const hits = new Set(countriesAlong(track.points).map((country) => `${country.iso}:${country.name}`));
      const color = points?.length || (launch && vehicleHue(launch.vehicle.family) === "red") ? "rgba(255,51,72,0.95)" : "rgba(126,240,255,0.9)";
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = color;
      for (const country of COUNTRIES) {
        if (!hits.has(`${country.iso}:${country.name}`)) continue;
        ctx.beginPath();
        for (const ring of country.rings) {
          ring.forEach(([lon, lat], index) => {
            const x = ((lon + 180) / 360) * canvas.width;
            const y = ((90 - lat) / 180) * canvas.height;
            if (index === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.closePath();
        }
        ctx.fill("evenodd");
      }
      texture.needsUpdate = true;
    });
    return () => {
      alive = false;
    };
  }, [launch, points, texture]);
  return null;
}
