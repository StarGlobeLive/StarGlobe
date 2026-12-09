import { sampleReplay, type ReplayProfile, type ReplaySample } from "@starglobe/data";

export type ReplaySpeed = 1 | 5 | 20;

export const replayClock = {
  active: false,
  playing: false,
  speed: 1 as ReplaySpeed,
  tSec: 0,
  duration: 560,
  /** Latest ship position (set by the scene each frame) so the camera can follow the rocket. */
  has: false,
  lat: 0,
  lon: 0,
};

export interface ReplaySnapshot {
  tSec: number;
  altKm: number;
  speedKmh: number;
  speedMs: number;
  callout: string;
  eventId: string;
  playing: boolean;
  speed: ReplaySpeed;
}

let snapshot: ReplaySnapshot = {
  tSec: 0,
  altKm: 0,
  speedKmh: 0,
  speedMs: 0,
  callout: "",
  eventId: "",
  playing: false,
  speed: 1,
};

const listeners = new Set<() => void>();
let lastPoke = 0;

export function subscribeReplay(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getReplaySnapshot() {
  return snapshot;
}

function emit(sample: ReplaySample) {
  snapshot = {
    tSec: sample.tSec,
    altKm: sample.altKm,
    speedKmh: sample.speedKmh,
    speedMs: sample.speedMs,
    callout: sample.event?.callout ?? "",
    eventId: sample.event?.id ?? "",
    playing: replayClock.playing,
    speed: replayClock.speed,
  };
  listeners.forEach((listener) => listener());
}

export function publishReplay(sample: ReplaySample, force = false) {
  const now = Date.now();
  if (!force && now - lastPoke < 90) return;
  lastPoke = now;
  emit(sample);
}

export function seekReplay(profile: ReplayProfile, tSec: number) {
  replayClock.tSec = Math.min(profile.durationSec, Math.max(0, tSec));
  replayClock.duration = profile.durationSec;
  emit(sampleReplay(profile, replayClock.tSec));
}

export function armReplay(profile: ReplayProfile, playing: boolean) {
  replayClock.active = true;
  replayClock.has = false;
  replayClock.playing = playing;
  replayClock.tSec = 0;
  replayClock.speed = 1;
  replayClock.duration = profile.durationSec;
  emit(sampleReplay(profile, 0));
}

export function stopReplay() {
  replayClock.active = false;
  replayClock.has = false;
  replayClock.playing = false;
  replayClock.tSec = 0;
}
