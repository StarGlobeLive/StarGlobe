import type { TrackPoint } from "@starglobe/data";

export function latLonToVec(lat: number, lon: number, radius: number) {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lon + 180) * Math.PI) / 180;
  return {
    x: -radius * Math.sin(phi) * Math.cos(theta),
    y: radius * Math.cos(phi),
    z: radius * Math.sin(phi) * Math.sin(theta),
  };
}

export function viewAngles(lat: number, lon: number) {
  const point = latLonToVec(lat, lon, 1);
  return {
    yaw: Math.atan2(point.x, point.z),
    pitch: Math.acos(Math.max(-1, Math.min(1, point.y))),
  };
}

export function lerpAngle(from: number, to: number, t: number) {
  const delta = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + delta * t;
}

export function decimateTrack(points: TrackPoint[], max = 72): TrackPoint[] {
  if (points.length <= max) return points;
  const step = (points.length - 1) / (max - 1);
  const sampled: TrackPoint[] = [];
  for (let index = 0; index < max; index += 1) sampled.push(points[Math.round(index * step)]!);
  return sampled;
}
