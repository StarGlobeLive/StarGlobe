"use client";

import { sampleReplay, type ReplayProfile, type ReplaySample } from "@starglobe/data";

export type ReplaySpeed = 1 | 5 | 20;

export const replayClock = {
  active: false,
  playing: false,
  speed: 1 as ReplaySpeed,
  tSec: 0,
  duration: 560,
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
  separated: boolean;
  legs: boolean;
}

const empty: ReplaySnapshot = {
  tSec: 0,
  altKm: 0,
  speedKmh: 0,
  speedMs: 0,
  callout: "",
  eventId: "",
  playing: false,
  speed: 1,
  separated: false,
  legs: false,
};

let snapshot: ReplaySnapshot = empty;
const listeners = new Set<() => void>();
let lastPoke = 0;

export function subscribeReplay(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getReplaySnapshot() {
  return snapshot;
}

function emit(next: ReplaySnapshot) {
  snapshot = next;
  listeners.forEach((listener) => listener());
}

export function snapshotFrom(sample: ReplaySample, playing = replayClock.playing, speed = replayClock.speed): ReplaySnapshot {
  return {
    tSec: sample.tSec,
    altKm: sample.altKm,
    speedKmh: sample.speedKmh,
    speedMs: sample.speedMs,
    callout: sample.event?.callout ?? "",
    eventId: sample.event?.id ?? "",
    playing,
    speed,
    separated: sample.separated,
    legs: sample.legs,
  };
}

export function publishReplay(sample: ReplaySample, force = false) {
  const now = typeof performance === "undefined" ? 0 : performance.now();
  if (!force && now - lastPoke < 90) return;
  lastPoke = now;
  emit(snapshotFrom(sample));
}

export function seekReplay(profile: ReplayProfile, tSec: number) {
  replayClock.tSec = Math.min(profile.durationSec, Math.max(0, tSec));
  replayClock.duration = profile.durationSec;
  emit(snapshotFrom(sampleReplay(profile, replayClock.tSec)));
}

export function armReplay(profile: ReplayProfile, playing: boolean) {
  replayClock.active = true;
  replayClock.playing = playing;
  replayClock.tSec = 0;
  replayClock.speed = 1;
  replayClock.duration = profile.durationSec;
  emit(snapshotFrom(sampleReplay(profile, 0), playing, 1));
}

export function stopReplay() {
  replayClock.active = false;
  replayClock.playing = false;
  replayClock.tSec = 0;
  emit(empty);
}
