"use client";

import { PLANNER_CITIES, SIGHTING_TEXT, planSighting, type LaunchSummary, type SightingPlan } from "@starglobe/data";
import { useEffect, useMemo, useState } from "react";
import { setObserver } from "./globe-prefs";

// "Can I see it?" planner. All copy lives in SIGHTING_TEXT (@starglobe/data).

type Place = { name: string; lat: number; lon: number };
const PLACE_KEY = "starglobe:observer:v1";

const LEVEL_CLASS: Record<SightingPlan["level"], string> = {
  likely: "text-[#6dffa8]",
  possible: "text-[#ffd36b]",
  unlikely: "text-mist",
};

export function SightingCard({ launch, onShow }: { launch: LaunchSummary; onShow?: (launch: LaunchSummary) => void }) {
  const [place, setPlace] = useState<Place | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PLACE_KEY) ?? "null") as Place | null;
      if (saved && Number.isFinite(saved.lat) && Number.isFinite(saved.lon)) {
        setPlace(saved);
        setObserver(saved.lat, saved.lon);
      }
    } catch {
      // ignore a broken saved place
    }
  }, []);
  const choose = (next: Place) => {
    setPlace(next);
    setError(null);
    setObserver(next.lat, next.lon);
    try {
      localStorage.setItem(PLACE_KEY, JSON.stringify(next));
    } catch {
      // not saved; still works this session
    }
  };
  const locate = () => {
    if (!("geolocation" in navigator)) {
      setError(SIGHTING_TEXT.unavailable);
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setBusy(false);
        choose({ name: SIGHTING_TEXT.myLocation, lat: Math.round(position.coords.latitude * 100) / 100, lon: Math.round(position.coords.longitude * 100) / 100 });
      },
      (failure) => {
        setBusy(false);
        setError(failure.code === failure.PERMISSION_DENIED ? SIGHTING_TEXT.denied : SIGHTING_TEXT.unavailable);
      },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 },
    );
  };
  const plan = useMemo(() => (place ? planSighting(place.lat, place.lon, launch) : null), [place, launch]);
  const cityIndex = place ? PLANNER_CITIES.findIndex((c) => c.name === place.name) : -1;
  return (
    <div className="rounded-2xl border border-cyan/20 bg-white/[0.03] p-3" data-ui="sighting-card">
      <div className="font-mono text-[10px] tracking-[0.22em] text-warm">{SIGHTING_TEXT.title}</div>
      <p className="mt-1 text-xs leading-relaxed text-mist">{SIGHTING_TEXT.intro}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={locate} className="rounded-full border border-cyan/50 px-3 py-1.5 text-sm text-cyan hover:bg-cyan/10">
          📍 {busy ? SIGHTING_TEXT.locating : SIGHTING_TEXT.useLocation}
        </button>
        <select
          aria-label={SIGHTING_TEXT.pickCity}
          value={cityIndex}
          onChange={(event) => {
            const city = PLANNER_CITIES[Number(event.target.value)];
            if (city) choose({ name: city.name, lat: city.lat, lon: city.lon });
          }}
          className="min-w-0 flex-1 rounded-full border border-cyan/30 bg-ink px-3 py-1.5 text-sm text-white"
        >
          <option value={-1}>{SIGHTING_TEXT.pickCity}</option>
          {PLANNER_CITIES.map((city, i) => (
            <option key={city.name} value={i}>
              {city.name}
            </option>
          ))}
        </select>
      </div>
      {error ? <p className="mt-1.5 text-xs text-[#ff8a8a]">{error}</p> : null}
      {plan && place ? <PlanView plan={plan} place={place} /> : null}
      {plan && onShow ? (
        <button type="button" onClick={() => onShow(launch)} className="mt-2 w-full rounded-full border border-cyan/40 px-3 py-1.5 text-sm text-cyan hover:bg-cyan/10">
          {SIGHTING_TEXT.showOnGlobe}
        </button>
      ) : null}
    </div>
  );
}

function PlanView({ plan, place }: { plan: SightingPlan; place: Place }) {
  const best = plan.best;
  const time = best ? new Date(best.timeMs).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : null;
  return (
    <div className="mt-3 flex gap-3">
      <div className="min-w-0 flex-1 text-sm">
        <div className="text-xs text-mist">{SIGHTING_TEXT.from(place.name)}</div>
        <div className={"font-semibold " + LEVEL_CLASS[plan.level]}>{plan.headline}</div>
        <p className="text-xs text-mist">{plan.detail}</p>
        {best ? (
          <>
            <p className="mt-1">{best.elevationDeg < 3 ? SIGHTING_TEXT.lowLook(best.compass) : SIGHTING_TEXT.look(best.compass, Math.round(best.elevationDeg))}</p>
            <p suppressHydrationWarning>{SIGHTING_TEXT.when(time ?? "")}</p>
            <p className="text-xs text-mist">{SIGHTING_TEXT.distance(best.distanceKm)}</p>
          </>
        ) : (
          <p className="mt-1">{SIGHTING_TEXT.noView}</p>
        )}
        <p className="mt-1">{SIGHTING_TEXT.jellyfish[plan.jellyfish]}</p>
        <p className="mt-1 text-[11px] text-mist/80">
          {plan.approximate ? SIGHTING_TEXT.approxTime + " " : ""}
          {SIGHTING_TEXT.approxNote}
        </p>
      </div>
      <SkyDome plan={plan} />
    </div>
  );
}

/** Sky dome: outer ring = horizon, centre = overhead; the visible track and the best moment. */
function SkyDome({ plan }: { plan: SightingPlan }) {
  const size = 128;
  const c = size / 2;
  const r = 52;
  const xy = (az: number, el: number) => {
    const d = r * (1 - Math.max(0, Math.min(90, el)) / 90);
    const a = (az * Math.PI) / 180;
    return [c + d * Math.sin(a), c - d * Math.cos(a)] as const;
  };
  const points = plan.path.map((p) => xy(p.azimuthDeg, p.elevationDeg).join(",")).join(" ");
  const best = plan.best ? xy(plan.best.azimuthDeg, plan.best.elevationDeg) : null;
  const labels = SIGHTING_TEXT.compassNESW;
  return (
    <svg width={size} height={size} role="img" aria-label={SIGHTING_TEXT.graphicLabel} className="shrink-0">
      <circle cx={c} cy={c} r={r} stroke="rgba(143,227,255,0.55)" strokeWidth={1} fill="rgba(143,227,255,0.05)" />
      <circle cx={c} cy={c} r={(r * 2) / 3} stroke="rgba(143,227,255,0.2)" strokeWidth={1} fill="none" />
      <circle cx={c} cy={c} r={r / 3} stroke="rgba(143,227,255,0.2)" strokeWidth={1} fill="none" />
      <line x1={c - r} y1={c} x2={c + r} y2={c} stroke="rgba(143,227,255,0.15)" />
      <line x1={c} y1={c - r} x2={c} y2={c + r} stroke="rgba(143,227,255,0.15)" />
      <text x={c} y={c - r - 3} fill="#8fa3b3" fontSize={9} textAnchor="middle">{labels[0]}</text>
      <text x={c + r + 6} y={c + 3} fill="#8fa3b3" fontSize={9} textAnchor="middle">{labels[1]}</text>
      <text x={c} y={c + r + 10} fill="#8fa3b3" fontSize={9} textAnchor="middle">{labels[2]}</text>
      <text x={c - r - 6} y={c + 3} fill="#8fa3b3" fontSize={9} textAnchor="middle">{labels[3]}</text>
      {plan.path.length > 1 ? <polyline points={points} stroke="#ffb86b" strokeWidth={2} fill="none" /> : null}
      {best ? <circle cx={best[0]} cy={best[1]} r={4} fill="#ffb86b" /> : null}
    </svg>
  );
}
