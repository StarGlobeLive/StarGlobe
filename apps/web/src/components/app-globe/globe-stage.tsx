"use client";

import { noteUserGesture } from "./replay-clock";
import { t as tx } from "@starglobe/data";
import { Canvas } from "@react-three/fiber";
import type { LaunchSummary } from "@starglobe/data";
import React, { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent, type WheelEvent } from "react";
import { getGlobePrefs, hitBase, hitOrbit, hitSolar, setSolarPick, setGlobeMode, setOrbitPick, setGridLayer, subscribeGlobePrefs, type GlobeMode, type OrbitPick } from "./globe-prefs";
import { BASE_PITCH, GlobeScene, MIN_DIST, cloudLayerOn, setCloudLayer, type Spin, camFov } from "./scene";
import { getTileCredit, subscribeTileCredit } from "./tiles";
import { getSolarFar, solarView, subscribeSolar } from "./solar";
import { useLang } from "./i18n";

/** The app's globe (same scene as the iPhone app) with web gestures: drag, pinch and wheel zoom. */
export default function GlobeStage({
  launches,
  selectedId,
  focusId,
  reduce,
  replayLaunch = null,
  onTap,
  sites,
  onSimulate,
  onBaseTap,
  onOrbitTap,
}: {
  launches: LaunchSummary[];
  selectedId: string | null;
  focusId: string | null;
  reduce: boolean;
  replayLaunch?: LaunchSummary | null;
  /** A short tap on the globe (not a drag or pinch). */
  onTap?: () => void;
  sites?: LaunchSummary[];
  /** Start a simulated live launch (demo). */
  onSimulate?: () => void;
  /** A click/tap on a launch-base marker in Launch Bases mode. */
  onBaseTap?: (id: string) => void;
  /** A tap on the Starlink train or the ISS dot. */
  onOrbitTap?: (id: OrbitPick) => void;
}) {
  useLang();
  const prefs = useSyncExternalStore(subscribeGlobePrefs, getGlobePrefs, getGlobePrefs);
  const tileCredit = useSyncExternalStore(subscribeTileCredit, getTileCredit, () => "");
  const solarFar = useSyncExternalStore(subscribeSolar, getSolarFar, () => false);
  // Battery: stop rendering while the tab is hidden.
  const [awake, setAwake] = useState(true);
  useEffect(() => {
    const update = () => setAwake(document.visibilityState !== "hidden");
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  const tapInfo = useRef({ t: 0, x: 0, y: 0, multi: false });
  const [clouds, setClouds] = useState(cloudLayerOn);
  const lastMoveAt = useRef(0);
  const spin = useRef<Spin>({ yaw: 0.4, pitch: BASE_PITCH, dist: 7, dragging: false, hold: false, holdUntil: 0, lastTouch: 0, baseDist: 7, ready: false, vYaw: 0, vPitch: 0 });
  const box = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef({ n: 0, x: 0, y: 0, d: 0 });

  const read = () => {
    const list = [...pointers.current.values()];
    const n = list.length;
    let x = 0;
    let y = 0;
    for (const p of list) {
      x += p.x;
      y += p.y;
    }
    x /= Math.max(1, n);
    y /= Math.max(1, n);
    const d = n >= 2 ? Math.hypot(list[0]!.x - list[1]!.x, list[0]!.y - list[1]!.y) : 0;
    return { n, x, y, d };
  };
  // The widest zoom is the solar-system view (set by the camera rig).
  const clampDist = (value: number) => Math.max(MIN_DIST, Math.min(spin.current.maxDist ?? spin.current.baseDist * 1.12, value));
  // Zoom scales the altitude (not the distance to the Earth's centre), so it stays controllable down to the pads.
  const zoomBy = (factor: number) => {
    // Bigger button steps out in the solar-system range, where the distances span three orders of magnitude.
    const step = spin.current.dist > spin.current.baseDist * 1.12 ? Math.pow(factor, 2.2) : factor;
    spin.current.dist = clampDist(1 + (spin.current.dist - 1) * step);
    spin.current.lastTouch = Date.now();
    noteUserGesture();
  };

  const onDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    gesture.current = read();
    if (pointers.current.size === 1) tapInfo.current = { t: Date.now(), x: event.clientX, y: event.clientY, multi: false };
    else tapInfo.current.multi = true;
    spin.current.dragging = true;
    spin.current.lastTouch = Date.now();
    noteUserGesture();
    spin.current.vYaw = 0;
    spin.current.vPitch = 0;
  };
  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const g = read();
    const prev = gesture.current;
    const state = spin.current;
    if (g.n !== prev.n) {
      gesture.current = g;
      return;
    }
    state.lastTouch = Date.now();
    const height = box.current?.clientHeight || window.innerHeight;
    // Radians per pixel at the front surface, so the globe follows the finger.
    const perPx = (2 * Math.max(0.001, Math.min(2.6, state.dist - 1)) * Math.tan((camFov.value / 2) * (Math.PI / 180))) / Math.max(1, height);
    const dYaw = -(g.x - prev.x) * perPx;
    const dPitch = -(g.y - prev.y) * perPx;
    state.yaw += dYaw;
    state.pitch += dPitch;
    // Fling tracking: smoothed angular velocity of the last moves (single pointer only).
    const nowMs = Date.now();
    const dt = Math.max(8, nowMs - lastMoveAt.current) / 1000;
    if (g.n === 1 && lastMoveAt.current && dt < 0.1) {
      const cap = 4 * Math.max(0.02, Math.min(2.6, state.dist - 1));
      state.vYaw = Math.max(-cap, Math.min(cap, state.vYaw * 0.4 + (dYaw / dt) * 0.6));
      state.vPitch = Math.max(-cap, Math.min(cap, state.vPitch * 0.4 + (dPitch / dt) * 0.6));
    } else {
      state.vYaw = 0;
      state.vPitch = 0;
    }
    lastMoveAt.current = nowMs;
    if (g.n >= 2 && g.d > 1 && prev.d > 1) state.dist = clampDist(1 + (state.dist - 1) * (prev.d / g.d));
    gesture.current = g;
  };
  const onUp = (event: PointerEvent<HTMLDivElement>) => {
    const info = tapInfo.current;
    if (event.type === "pointerup" && !info.multi && info.t && Date.now() - info.t < 400 && Math.hypot(event.clientX - info.x, event.clientY - info.y) < 8) {
      const rect = box.current?.getBoundingClientRect();
      const x = rect ? event.clientX - rect.left : 0;
      const y = rect ? event.clientY - rect.top : 0;
      const pickable = solarView.s < 0.12;
      const solarHit = rect && !pickable ? hitSolar(x, y, event.pointerType === "mouse" ? 36 : 48) : null;
      const id = rect && pickable ? hitBase(x, y, event.pointerType === "mouse" ? 16 : 26) : null;
      const orbit = rect && pickable && !id ? hitOrbit(x, y, event.pointerType === "mouse" ? 20 : 34) : null;
      if (solarHit) {
        setSolarPick(solarHit);
      } else if (id && onBaseTap) onBaseTap(id);
      else if (orbit) {
        setOrbitPick(orbit);
        onOrbitTap?.(orbit);
      } else {
        if (!pickable) setSolarPick(null);
        onTap?.();
      }
    }
    if (pointers.current.size <= 1) tapInfo.current = { t: 0, x: 0, y: 0, multi: false };
    pointers.current.delete(event.pointerId);
    gesture.current = read();
    // No fling after a pinch, a resting finger or a cancelled gesture.
    if (pointers.current.size > 0 || event.type !== "pointerup" || Date.now() - lastMoveAt.current > 70) {
      spin.current.vYaw = 0;
      spin.current.vPitch = 0;
    }
    lastMoveAt.current = 0;
    spin.current.dragging = pointers.current.size > 0;
    spin.current.lastTouch = Date.now();
    noteUserGesture();
  };
  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    zoomBy(Math.exp(event.deltaY * 0.0015));
  };

  return (
    <div
      ref={box}
      data-ui="app-globe"
      className="absolute inset-0 cursor-grab touch-none select-none active:cursor-grabbing"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onWheel={onWheel}
    >
      <Canvas
        dpr={[1, 2]}
        frameloop={awake ? "always" : "never"}
        camera={{ position: [0.2, 3, 6.5], fov: 38, near: 0.05, far: 60 }}
        gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
        onCreated={({ gl }) => gl.setClearColor("#03060c")}
      >
        <GlobeScene launches={launches} selectedId={selectedId} focusId={focusId} spin={spin} reduce={reduce} replayLaunch={replayLaunch} sites={sites} baseId={prefs.mode === "bases" ? prefs.base : null} />
      </Canvas>
      {solarFar ? (
        <div className="pointer-events-none absolute right-3 top-[78px] max-w-[240px] rounded-md bg-ink/60 px-2 py-1 text-right text-[11px] leading-tight text-mist/90 md:right-5">
          <div className="font-semibold uppercase tracking-wide text-cyan">{tx("Not to scale")}</div>
          <div className="text-[10px] text-mist/80">{tx("Distances compressed, planets enlarged")}</div>
        </div>
      ) : null}
      {tileCredit && !solarFar ? (
        <div className="pointer-events-none absolute right-3 top-[78px] max-w-[240px] rounded-md bg-ink/60 px-2 py-1 text-right text-[10px] leading-tight text-mist/90 md:right-5">{tileCredit}</div>
      ) : null}
      <div className="absolute left-3 top-[76px] flex flex-col gap-2 md:left-5" onPointerDown={(event) => event.stopPropagation()}>
        <button type="button" aria-label={tx("Zoom in")} onClick={() => zoomBy(0.6)} className="grid h-9 w-9 place-items-center rounded-full border border-cyan/70 bg-ink/70 text-xl leading-none text-cyan backdrop-blur hover:bg-ink">
          +
        </button>
        <button type="button" aria-label={tx("Zoom out")} onClick={() => zoomBy(1.65)} className="grid h-9 w-9 place-items-center rounded-full border border-cyan/70 bg-ink/70 text-xl leading-none text-cyan backdrop-blur hover:bg-ink">
          −
        </button>
        <button
          type="button"
          aria-label={clouds ? tx("Hide clouds") : tx("Show clouds")}
          aria-pressed={clouds}
          onClick={() => {
            setCloudLayer(!clouds);
            setClouds(!clouds);
          }}
          className={`grid h-9 w-9 place-items-center rounded-full border bg-ink/70 backdrop-blur hover:bg-ink ${clouds ? "border-cyan/70 text-cyan" : "border-cyan/30 text-cyan/50"}`}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill={clouds ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" aria-hidden>
            <path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 9.1 4.5 4.5 0 0 0 7 18z" />
          </svg>
        </button>
        <button
          type="button"
          aria-label={prefs.grid ? tx("Hide latitude and longitude grid") : tx("Show latitude and longitude grid")}
          aria-pressed={prefs.grid}
          title={tx("Latitude / longitude grid")}
          onClick={() => setGridLayer(!prefs.grid)}
          className={`grid h-9 w-9 place-items-center rounded-full border bg-ink/70 backdrop-blur hover:bg-ink ${prefs.grid ? "border-cyan/70 text-cyan" : "border-cyan/30 text-cyan/50"}`}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
            <circle cx="12" cy="12" r="8.5" />
            <path d="M3.5 12h17M5 7.5h14M5 16.5h14M12 3.5v17M12 3.5c-3.2 3-3.2 14 0 17M12 3.5c3.2 3 3.2 14 0 17" />
          </svg>
        </button>
        <div className="flex w-9 flex-col items-center gap-0.5 rounded-full border border-cyan/40 bg-ink/70 py-0.5 backdrop-blur" role="radiogroup" aria-label={tx("Globe mode")}>
          {MODES.map((mode) => {
            const active = prefs.mode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={tx("{mode} globe", { mode: tx(mode.label) })}
                title={tx(mode.label)}
                onClick={() => setGlobeMode(mode.id)}
                className={`group relative grid h-8 w-8 place-items-center rounded-full border-[1.5px] transition-colors ${active ? mode.active : "border-transparent text-mist/80 hover:text-white"}`}
              >
                {mode.icon}
                <span className="pointer-events-none absolute left-10 w-max whitespace-nowrap rounded-md bg-ink/85 px-2 py-0.5 font-mono text-[10px] font-bold tracking-[0.14em] text-white opacity-0 transition-opacity group-hover:opacity-100">
                  {tx(mode.label).toUpperCase()}
                </span>
              </button>
            );
          })}
        </div>
        {onSimulate ? (
          <button
            type="button"
            aria-label={tx("Simulate live launch")}
            title={tx("Simulate live launch")}
            onClick={onSimulate}
            className="grid h-9 w-9 place-items-center rounded-full border border-warm/60 bg-ink/70 text-warm backdrop-blur hover:bg-ink"
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden>
              <path d="M12 2.5c3 2.4 4.5 5.8 4.5 9.5v4h-9v-4c0-3.7 1.5-7.1 4.5-9.5z" />
              <path d="M7.5 13l-2.5 3v2.5l2.5-1.5M16.5 13l2.5 3v2.5l-2.5-1.5" />
              <circle cx="12" cy="9.5" r="1.6" />
              <path d="M10.5 19.5c.4 1.2.9 2 1.5 2.5.6-.5 1.1-1.3 1.5-2.5" />
            </svg>
          </button>
        ) : null}
      </div>
    </div>
  );
}

const MODES: { id: GlobeMode; label: string; active: string; icon: React.ReactNode }[] = [
  {
    id: "realistic",
    label: "Realistic",
    active: "border-cyan bg-cyan/15 text-cyan",
    icon: (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M6 8.5c2 .5 3 2 2.5 3.5s1 2.5 2.5 3-1 3-.5 4.5M14 4c-.5 1.5.5 2.5 2 2.5s2.5 1.5 1.5 3-1 3 1 4" />
      </svg>
    ),
  },
  {
    id: "holographic",
    label: "Holographic 3D",
    active: "border-[#5ff6ff] bg-[#3cf0ff]/15 text-[#5ff6ff]",
    icon: (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
        <circle cx="12" cy="12" r="6.5" />
        <ellipse cx="12" cy="12" rx="10.5" ry="3.6" transform="rotate(-20 12 12)" />
        <path d="M8 10.5h8M7.8 13.5h8.4" strokeOpacity="0.6" />
      </svg>
    ),
  },
  {
    id: "bases",
    label: "World Rocket Launch Sites",
    active: "border-[#ffc857] bg-[#ffc857]/15 text-[#ffc857]",
    icon: (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
        <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
        <circle cx="12" cy="10" r="2.3" />
      </svg>
    ),
  },
];
