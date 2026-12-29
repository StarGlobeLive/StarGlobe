import { sampleReplay, type ReplayProfile, type ReplaySample } from "@starglobe/data";

export type ReplaySpeed = 1 | 5 | 15 | 20;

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
  /** Live Launch mode: tSec can be negative (terminal count). */
  live: false,
  /** Simulated live launch (own clock) vs a real launch synced to its NET. */
  sim: false,
  /** Cinematic pacing for simulations (1x through T+15 s, then accelerate). */
  auto: true,
  netMs: 0,
  /** Last time the 3D scene advanced the clock (ms). The HUD ticks it when the scene isn't running. */
  frameMs: 0,
  /** Real live launch: false until the launch status confirms liftoff; the clock never passes T-0 before that. */
  liftoffConfirmed: true,
  /** Real live launch on hold / scrubbed: clock frozen at frozenTSec. */
  frozen: false,
  frozenTSec: -0.05,
  /** Confirmed liftoff time (ms) the ascent timeline is anchored to; 0 = use netMs. */
  liveAnchorMs: 0,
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
  live: boolean;
  sim: boolean;
  auto: boolean;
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
  live: false,
  sim: false,
  auto: true,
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
    tSec: replayClock.live ? replayClock.tSec : sample.tSec,
    altKm: sample.altKm,
    speedKmh: sample.speedKmh,
    speedMs: sample.speedMs,
    callout: sample.event?.callout ?? "",
    eventId: sample.event?.id ?? "",
    playing: replayClock.playing,
    speed: replayClock.speed,
    live: replayClock.live,
    sim: replayClock.sim,
    auto: replayClock.auto,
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
  replayClock.tSec = Math.min(profile.durationSec, Math.max(replayClock.live ? -60 : 0, tSec));
  replayClock.duration = profile.durationSec;
  emit(sampleReplay(profile, replayClock.tSec));
}

export function armReplay(profile: ReplayProfile, playing: boolean) {
  replayClock.live = false;
  replayClock.sim = false;
  replayClock.auto = true;
  replayClock.active = true;
  resumeAutoCamera();
  replayClock.has = false;
  replayClock.playing = playing;
  replayClock.tSec = 0;
  replayClock.speed = 1;
  replayClock.duration = profile.durationSec;
  emit(sampleReplay(profile, 0));
}

/** Live Launch mode: a real launch synced to its NET, or a simulation from startSec. */
export function armLive(profile: ReplayProfile, options: { sim: boolean; netMs: number; startSec: number; confirmed?: boolean }) {
  replayClock.active = true;
  replayClock.has = false;
  replayClock.live = true;
  resumeAutoCamera();
  replayClock.sim = options.sim;
  replayClock.auto = true;
  replayClock.netMs = options.netMs;
  replayClock.liftoffConfirmed = options.sim || Boolean(options.confirmed);
  replayClock.frozen = false;
  replayClock.liveAnchorMs = 0;
  replayClock.playing = true;
  replayClock.speed = 1;
  replayClock.duration = profile.durationSec;
  replayClock.tSec = options.sim
    ? options.startSec
    : options.confirmed
      ? Math.min(profile.durationSec, (Date.now() - options.netMs) / 1000)
      : Math.min(-0.05, (Date.now() - options.netMs) / 1000);
  emit(sampleReplay(profile, replayClock.tSec));
}

/** Live clock for a real launch: frozen on hold, held at T-0 until liftoff is confirmed, then anchored to liftoff. */
export function liveClockTSec(durationSec: number, now = Date.now()): number {
  if (replayClock.frozen) return replayClock.frozenTSec;
  const anchor = replayClock.liveAnchorMs || replayClock.netMs;
  const raw = (now - anchor) / 1000;
  if (!replayClock.liftoffConfirmed) return Math.min(raw, -0.05);
  return Math.min(durationSec, raw);
}

/** Called by the live HUD whenever the liftoff watch or launch status changes. */
export function setLiveGate(state: { confirmed: boolean; frozen: boolean; frozenTSec: number; anchorMs: number }) {
  replayClock.liftoffConfirmed = state.confirmed;
  replayClock.frozen = state.frozen;
  replayClock.frozenTSec = state.frozenTSec;
  replayClock.liveAnchorMs = state.anchorMs;
}

/** Advance the live clock from the HUD when no 3D scene is driving it (reduced motion, GL fallback). */
export function tickLiveFallback(profile: ReplayProfile, rate: number, dtSec: number) {
  if (!replayClock.active || !replayClock.live || Date.now() - replayClock.frameMs < 600) return;
  if (!replayClock.sim) replayClock.tSec = liveClockTSec(profile.durationSec);
  else if (replayClock.playing) replayClock.tSec = Math.min(profile.durationSec, replayClock.tSec + dtSec * rate);
  emit(sampleReplay(profile, replayClock.tSec));
}

export function stopReplay() {
  replayClock.live = false;
  replayClock.sim = false;
  replayClock.auto = true;
  replayClock.active = false;
  replayClock.has = false;
  replayClock.playing = false;
  replayClock.tSec = 0;
}

/** Auto camera for replays and Live mode. The scene writes the desired pose; the rig applies it unless the user took over. */
export const autoCamera = {
  enabled: true,
  userTookOver: false,
  active: false,
  gestureSeq: 0,
  seenGesture: 0,
  px: 0, py: 0, pz: 0,
  tx: 0, ty: 0, tz: 0,
  shot: "",
};

export function noteUserGesture() {
  autoCamera.gestureSeq += 1;
}

export function resumeAutoCamera() {
  autoCamera.enabled = true;
  autoCamera.userTookOver = false;
  autoCamera.seenGesture = autoCamera.gestureSeq;
}

export function setAutoCameraEnabled(on: boolean) {
  autoCamera.enabled = on;
  if (on) {
    autoCamera.userTookOver = false;
    autoCamera.seenGesture = autoCamera.gestureSeq;
  }
}
