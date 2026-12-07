"use client";

import {
  approximateTrajectory,
  boosterProgress,
  sampleReplay,
  trackPointAt,
  type LaunchSummary,
  type ReplayProfile,
} from "@starglobe/data";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { publishReplay, replayClock } from "./replay-clock";

const ALT = 3.1;

function latLonToVec3(lat: number, lon: number, radius: number) {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lon + 180) * Math.PI) / 180;
  return new THREE.Vector3(-radius * Math.sin(phi) * Math.cos(theta), radius * Math.cos(phi), radius * Math.sin(phi) * Math.sin(theta));
}

function lift(lat: number, lon: number, altKm: number) {
  return latLonToVec3(lat, lon, 1 + (Math.min(altKm, 300) / 6371) * ALT);
}

export function ReplayVisual({ launch, profile }: { launch: LaunchSummary; profile: ReplayProfile }) {
  const points = useMemo(() => approximateTrajectory(launch).points, [launch]);
  const ship = useRef<THREE.Group>(null);
  const booster = useRef<THREE.Group>(null);
  const plume = useRef<THREE.Mesh>(null);
  const boosterPlume = useRef<THREE.Mesh>(null);
  const glow = useRef<THREE.Mesh>(null);
  const legs = useRef<THREE.Group>(null);
  const arms = useRef<THREE.Group>(null);
  const shipMesh = useRef<THREE.Group>(null);
  const color = profile.accent === "red" ? "#ff3348" : "#7ef0ff";
  const pad = launch.pad;

  useFrame((_, delta) => {
    if (!replayClock.active) return;
    if (replayClock.playing) {
      replayClock.tSec = Math.min(profile.durationSec, replayClock.tSec + delta * replayClock.speed);
      if (replayClock.tSec >= profile.durationSec) replayClock.playing = false;
    }
    const sample = sampleReplay(profile, replayClock.tSec);
    publishReplay(sample);
    const shipPoint = trackPointAt(points, sample.tSec);
    const shipPos = lift(shipPoint.lat, shipPoint.lon, sample.altKm);
    if (ship.current) {
      ship.current.position.copy(shipPos);
      ship.current.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), shipPos.clone().normalize());
    }
    if (shipMesh.current) shipMesh.current.rotation.z = sample.flip ? Math.PI : 0;
    if (plume.current) {
      const burning = !sample.reentry && sample.tSec < profile.durationSec - 20;
      plume.current.visible = burning;
      const scale = 0.4 + Math.min(sample.speedKmh / 20000, 1.4);
      plume.current.scale.set(1, scale, 1);
    }
    if (glow.current) {
      glow.current.visible = sample.reentry;
      glow.current.scale.setScalar(sample.reentry ? 1.8 : 1);
    }
    const showBooster = sample.separated && sample.tSec <= profile.boosterEndSec + 12;
    if (booster.current) {
      booster.current.visible = showBooster;
      const sep = trackPointAt(points, profile.separationSec);
      const progress = boosterProgress(profile, sample.tSec);
      const hold = profile.boosterReturn === "ship" || profile.boosterReturn === "splash" ? 0.4 : 0;
      const goalLat = sep.lat + (pad.latitude - sep.lat) * (profile.boosterReturn === "pad" || profile.boosterReturn === "catch" ? 1 : hold);
      const goalLon = sep.lon + (pad.longitude - sep.lon) * (profile.boosterReturn === "pad" || profile.boosterReturn === "catch" ? 1 : hold);
      const lat = sep.lat + (goalLat - sep.lat) * progress;
      const lon = sep.lon + (goalLon - sep.lon) * progress;
      const alt = Math.max(0, sep.altKm * (1 - progress));
      const pos = lift(lat, lon, alt);
      booster.current.position.copy(pos);
      booster.current.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pos.clone().normalize());
    }
    if (boosterPlume.current) boosterPlume.current.visible = showBooster && sample.boosterFlame;
    if (legs.current) legs.current.scale.setScalar(sample.legs ? 1 : 0.02);
    if (arms.current && profile.boosterReturn === "catch") {
      const close = Math.min(1, boosterProgress(profile, sample.tSec));
      arms.current.scale.set(1, 1, 0.35 + (1 - close) * 1.4);
      arms.current.visible = sample.separated;
    }
  });

  const armAnchor = lift(pad.latitude, pad.longitude, 0);
  const armQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), armAnchor.clone().normalize());

  return (
    <group>
      <group ref={ship}>
        <group ref={shipMesh}>
          <mesh>
            <sphereGeometry args={[0.012, 8, 8]} />
            <meshBasicMaterial color={color} toneMapped={false} />
          </mesh>
          <mesh ref={plume} position={[0, -0.02, 0]}>
            <coneGeometry args={[0.008, 0.04, 6]} />
            <meshBasicMaterial color={color} transparent opacity={0.75} toneMapped={false} />
          </mesh>
          <mesh ref={glow}>
            <sphereGeometry args={[0.02, 8, 8]} />
            <meshBasicMaterial color="#ff6633" transparent opacity={0.35} toneMapped={false} />
          </mesh>
        </group>
      </group>
      <group ref={booster} visible={false}>
        <mesh>
          <sphereGeometry args={[0.01, 8, 8]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
        <mesh ref={boosterPlume} position={[0, -0.018, 0]}>
          <coneGeometry args={[0.007, 0.03, 6]} />
          <meshBasicMaterial color="#ffb15a" transparent opacity={0.8} toneMapped={false} />
        </mesh>
        <group ref={legs} position={[0, -0.008, 0]}>
          <mesh position={[0.008, 0, 0]} rotation={[0, 0, 0.5]}>
            <boxGeometry args={[0.012, 0.002, 0.002]} />
            <meshBasicMaterial color="#e8f7ff" toneMapped={false} />
          </mesh>
          <mesh position={[-0.008, 0, 0]} rotation={[0, 0, -0.5]}>
            <boxGeometry args={[0.012, 0.002, 0.002]} />
            <meshBasicMaterial color="#e8f7ff" toneMapped={false} />
          </mesh>
        </group>
      </group>
      {profile.boosterReturn === "catch" ? (
        <group ref={arms} position={armAnchor} quaternion={armQuat}>
          <mesh position={[0.016, 0.02, 0]}>
            <boxGeometry args={[0.004, 0.004, 0.02]} />
            <meshBasicMaterial color="#d7f6ff" toneMapped={false} />
          </mesh>
          <mesh position={[-0.016, 0.02, 0]}>
            <boxGeometry args={[0.004, 0.004, 0.02]} />
            <meshBasicMaterial color="#d7f6ff" toneMapped={false} />
          </mesh>
        </group>
      ) : null}
    </group>
  );
}
