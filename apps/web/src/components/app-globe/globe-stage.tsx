"use client";

import { Canvas } from "@react-three/fiber";
import type { LaunchSummary } from "@starglobe/data";
import { useRef, useState, type PointerEvent, type WheelEvent } from "react";
import { BASE_PITCH, GlobeScene, cloudLayerOn, setCloudLayer, type Spin } from "./scene";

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
}) {
  const tapInfo = useRef({ t: 0, x: 0, y: 0, multi: false });
  const [clouds, setClouds] = useState(cloudLayerOn);
  const spin = useRef<Spin>({ yaw: 0.4, pitch: BASE_PITCH, dist: 7, dragging: false, hold: false, holdUntil: 0, lastTouch: 0, baseDist: 7, ready: false });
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
  const clampDist = (value: number) => Math.max(1.9, Math.min(spin.current.baseDist * 1.12, value));
  const zoomBy = (factor: number) => {
    spin.current.dist = clampDist(spin.current.dist * factor);
    spin.current.lastTouch = Date.now();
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
    const perPx = (2 * Math.max(0.2, state.dist - 1) * Math.tan((38 / 2) * (Math.PI / 180))) / Math.max(1, height);
    state.yaw -= (g.x - prev.x) * perPx;
    state.pitch -= (g.y - prev.y) * perPx;
    if (g.n >= 2 && g.d > 1 && prev.d > 1) state.dist = clampDist(state.dist * (prev.d / g.d));
    gesture.current = g;
  };
  const onUp = (event: PointerEvent<HTMLDivElement>) => {
    const info = tapInfo.current;
    if (event.type === "pointerup" && !info.multi && info.t && Date.now() - info.t < 400 && Math.hypot(event.clientX - info.x, event.clientY - info.y) < 8) onTap?.();
    if (pointers.current.size <= 1) tapInfo.current = { t: 0, x: 0, y: 0, multi: false };
    pointers.current.delete(event.pointerId);
    gesture.current = read();
    spin.current.dragging = pointers.current.size > 0;
    spin.current.lastTouch = Date.now();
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
        camera={{ position: [0.2, 3, 6.5], fov: 38, near: 0.05, far: 60 }}
        gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
        onCreated={({ gl }) => gl.setClearColor("#03060c")}
      >
        <GlobeScene launches={launches} selectedId={selectedId} focusId={focusId} spin={spin} reduce={reduce} replayLaunch={replayLaunch} sites={sites} />
      </Canvas>
      <div className="absolute left-3 top-[76px] flex flex-col gap-2 md:left-5" onPointerDown={(event) => event.stopPropagation()}>
        <button type="button" aria-label="Zoom in" onClick={() => zoomBy(0.72)} className="grid h-9 w-9 place-items-center rounded-full border border-cyan/70 bg-ink/70 text-xl leading-none text-cyan backdrop-blur hover:bg-ink">
          +
        </button>
        <button type="button" aria-label="Zoom out" onClick={() => zoomBy(1.4)} className="grid h-9 w-9 place-items-center rounded-full border border-cyan/70 bg-ink/70 text-xl leading-none text-cyan backdrop-blur hover:bg-ink">
          −
        </button>
        <button
          type="button"
          aria-label={clouds ? "Hide clouds" : "Show clouds"}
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
        {onSimulate ? (
          <button
            type="button"
            aria-label="Simulate live launch"
            title="Simulate live launch"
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
