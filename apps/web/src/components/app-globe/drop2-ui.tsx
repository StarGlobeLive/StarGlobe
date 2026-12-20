"use client";

import {
  SOLAR_BODY_CARDS,
  STARSHIP_CUTAWAY_HOTSPOTS,
  earthMarsTelemetry,
  earthMoonTelemetry,
  launchShareText,
  missionScorecard,
  replayShareUrl,
  xIntentUrl,
  type LaunchSummary,
} from "@starglobe/data";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { getSolarPick, setSolarPick, subscribeSolarPick } from "./globe-prefs";

/** Mars / Moon info card shown when tapping Mars or Moon in zoomed-out solar-system view. */
export function SolarBodyCard() {
  const pick = useSyncExternalStore(subscribeSolarPick, getSolarPick, () => null);
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!pick) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, [pick]);

  if (!pick || !now) return null;
  const card = SOLAR_BODY_CARDS[pick];
  const mars = pick === "mars" ? earthMarsTelemetry(now) : null;
  const moon = pick === "moon" ? earthMoonTelemetry(now) : null;
  const accent = pick === "mars" ? "border-[#ff7d5c]/50 text-[#ff9c82]" : "border-cyan/50 text-cyan";

  return (
    <div
      className={`pointer-events-auto absolute inset-x-3 bottom-[84px] z-30 mx-auto max-w-md rounded-3xl border bg-[rgba(5,12,22,0.9)] p-4 shadow-[0_0_30px_rgba(0,0,0,0.6)] backdrop-blur-xl md:inset-x-auto md:right-4 md:mx-0 md:w-[360px] ${accent.split(" ")[0]}`}
      data-ui="solar-body-card"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className={`font-mono text-[10px] tracking-[0.2em] uppercase ${accent.split(" ")[1]}`}>{card.subtitle}</div>
          <h3 className="mt-0.5 text-lg font-bold text-white">{card.title}</h3>
          <div className="text-xs text-mist">{card.program}</div>
        </div>
        <button
          type="button"
          onClick={() => setSolarPick(null)}
          className="rounded-full border border-white/15 px-2.5 py-1 font-mono text-xs text-mist hover:text-white"
        >
          ✕
        </button>
      </div>

      {mars ? (
        <div className="mt-3 grid grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-2.5 text-center">
          <div>
            <div className="font-mono text-[9px] tracking-[0.14em] text-mist">DISTANCE</div>
            <div className="mt-0.5 font-mono text-xs font-semibold text-white">{Math.round(mars.distanceKm / 1e6)}M km</div>
            <div className="font-mono text-[10px] text-mist">{mars.distanceAu.toFixed(2)} AU</div>
          </div>
          <div>
            <div className="font-mono text-[9px] tracking-[0.14em] text-mist">LIGHT DELAY</div>
            <div className="mt-0.5 font-mono text-xs font-semibold text-[#ff9c82]">{mars.lightTimeLabel}</div>
            <div className="font-mono text-[10px] text-mist">one-way</div>
          </div>
          <div>
            <div className="font-mono text-[9px] tracking-[0.14em] text-mist">NEXT WINDOW</div>
            <div className="mt-0.5 font-mono text-xs font-semibold text-white">{mars.daysToWindow}d</div>
            <div className="font-mono text-[10px] text-mist">{mars.nextWindowIso}</div>
          </div>
        </div>
      ) : null}

      {moon ? (
        <div className="mt-3 grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-2.5 text-center">
          <div>
            <div className="font-mono text-[9px] tracking-[0.14em] text-mist">EARTH → MOON</div>
            <div className="mt-0.5 font-mono text-xs font-semibold text-white">{moon.distanceKm.toLocaleString()} km</div>
          </div>
          <div>
            <div className="font-mono text-[9px] tracking-[0.14em] text-mist">LIGHT DELAY</div>
            <div className="mt-0.5 font-mono text-xs font-semibold text-cyan">{moon.lightTimeLabel}</div>
          </div>
        </div>
      ) : null}

      <ul className="mt-3 space-y-1.5 text-xs text-mist">
        {card.milestones.map((m) => (
          <li key={m.label} className="leading-snug">
            <span className="font-semibold text-white/95">{m.label}:</span> {m.detail}
            {m.unconfirmed ? <span className="ml-1 rounded border border-warm/40 px-1 font-mono text-[9px] text-warm">unconfirmed</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

const HINT_KEY = "starglobe:hint:v1";

/** 3-second first-open discovery hint pill (shown once per browser). */
export function FirstOpenHint() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem(HINT_KEY)) return;
      localStorage.setItem(HINT_KEY, "1");
    } catch {
      return;
    }
    setVisible(true);
    const id = window.setTimeout(() => setVisible(false), 3800);
    return () => window.clearTimeout(id);
  }, []);
  if (!visible) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[82px] z-30 flex justify-center px-4">
      <div className="rounded-full border border-cyan/35 bg-[rgba(5,12,22,0.85)] px-3.5 py-1.5 text-xs text-cyan shadow-lg backdrop-blur-xl">
        Pinch out for Solar System · Tap Mars, Moon, or any launch site
      </div>
    </div>
  );
}

/** Interactive Starship V3 + Super Heavy cutaway with tappable hotspots (pure SVG). */
export function StarshipCutawayWeb() {
  const [activeId, setActiveId] = useState<string>(STARSHIP_CUTAWAY_HOTSPOTS[0]!.id);
  const active = useMemo(
    () => STARSHIP_CUTAWAY_HOTSPOTS.find((h) => h.id === activeId) ?? STARSHIP_CUTAWAY_HOTSPOTS[0]!,
    [activeId],
  );
  return (
    <div className="rounded-2xl border border-warm/25 bg-white/[0.03] p-3" data-ui="starship-cutaway">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] tracking-[0.2em] text-warm">INTERACTIVE CUTAWAY · STARSHIP V3</span>
        <span className="text-[10px] text-mist">Tap any hotspot</span>
      </div>
      <div className="mt-2 grid items-center gap-3 sm:grid-cols-[150px_1fr]">
        <svg viewBox="0 0 200 440" className="mx-auto h-[260px] w-[120px]">
          {/* Nosecone + Ship hull */}
          <path d="M100 14 C82 32 76 62 76 92 L76 202 L124 202 L124 92 C124 62 118 32 100 14 Z" fill="#172434" stroke="#7ef0ff" strokeWidth="1.5" />
          {/* Forward & aft flaps */}
          <polygon points="76,56 58,86 76,92" fill="#23364b" stroke="#9fb6c6" strokeWidth="1" />
          <polygon points="124,56 142,86 124,92" fill="#23364b" stroke="#9fb6c6" strokeWidth="1" />
          <polygon points="76,162 52,198 76,202" fill="#23364b" stroke="#9fb6c6" strokeWidth="1" />
          <polygon points="124,162 148,198 124,202" fill="#23364b" stroke="#9fb6c6" strokeWidth="1" />
          {/* Heatshield windward band */}
          <rect x="76" y="88" width="12" height="114" fill="#090f18" opacity="0.85" />
          {/* Hot-stage interstage ring */}
          <rect x="75" y="202" width="50" height="20" fill="#3a261d" stroke="#ffc78a" strokeWidth="1.5" />
          {/* Super Heavy Booster */}
          <rect x="76" y="222" width="48" height="184" fill="#131e2c" stroke="#9fb6c6" strokeWidth="1.5" />
          {/* Grid fins */}
          <rect x="54" y="242" width="22" height="10" rx="2" fill="#2b3d52" stroke="#ffc78a" strokeWidth="1" />
          <rect x="124" y="242" width="22" height="10" rx="2" fill="#2b3d52" stroke="#ffc78a" strokeWidth="1" />
          {/* Booster Raptor skirt */}
          <path d="M74 406 L126 406 L120 422 L80 422 Z" fill="#ff5a36" opacity="0.45" />
          {/* Hotspots */}
          {STARSHIP_CUTAWAY_HOTSPOTS.map((h) => {
            const on = h.id === active.id;
            return (
              <g key={h.id} onClick={() => setActiveId(h.id)} style={{ cursor: "pointer" }}>
                <circle cx={h.x} cy={h.y} r={on ? 13 : 9} fill={on ? "rgba(255,199,138,0.28)" : "rgba(126,240,255,0.18)"} />
                <circle cx={h.x} cy={h.y} r={on ? 6 : 4.5} fill={on ? "#ffc78a" : "#7ef0ff"} stroke="#03060c" strokeWidth="1.5" />
              </g>
            );
          })}
        </svg>
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {STARSHIP_CUTAWAY_HOTSPOTS.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => setActiveId(h.id)}
                className={`rounded-full border px-2.5 py-1 text-[11px] ${
                  h.id === active.id ? "border-warm bg-warm/15 text-warm" : "border-cyan/20 text-mist hover:text-white"
                }`}
              >
                {h.shortLabel}
              </button>
            ))}
          </div>
          <div className="rounded-xl border border-cyan/15 bg-black/25 p-2.5">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-white">{active.label}</span>
              {active.unconfirmed ? (
                <span className="rounded border border-warm/45 px-1.5 font-mono text-[9px] text-warm">unconfirmed</span>
              ) : null}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-cyan">{active.spec}</div>
            <p className="mt-1.5 text-xs leading-relaxed text-mist">{active.detail}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

/** One-tap webcal subscription button for the Starship hub. */
export function SubscribeCalendarButtonWeb() {
  return (
    <a
      href="webcal://star-globe.vercel.app/api/calendar/starship.ics"
      className="flex items-center justify-center gap-2 rounded-2xl border border-cyan/35 bg-cyan/[0.07] px-3 py-2 text-xs font-medium text-cyan hover:bg-cyan/15"
    >
      <span>📅 Subscribe to Starship Calendar (auto-updates)</span>
    </a>
  );
}

/** Add to Calendar (.ics), Mission Scorecard, and X Share strip inside launch panels. */
export function LaunchExtrasWeb({ launch }: { launch: LaunchSummary }) {
  const scorecard = useMemo(() => missionScorecard(launch), [launch]);
  const tweetUrl = useMemo(() => xIntentUrl(launchShareText(launch), replayShareUrl(launch)), [launch]);
  const icsUrl = `/api/launches/${encodeURIComponent(launch.slug)}/calendar.ics`;
  return (
    <div className="mt-2 space-y-2 rounded-2xl border border-cyan/15 bg-white/[0.03] p-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {scorecard.map((item) => (
          <span
            key={item.id}
            className={`rounded-full border px-2 py-0.5 font-mono text-[10px] ${
              item.state === "done"
                ? "border-emerald-400/45 text-emerald-300"
                : item.state === "failed"
                  ? "border-rose-400/45 text-rose-300"
                  : "border-cyan/25 text-mist"
            }`}
          >
            {item.state === "done" ? "✓ " : item.state === "failed" ? "✕ " : "○ "}
            {item.label}
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <a
          href={icsUrl}
          className="flex-1 rounded-full border border-cyan/35 px-3 py-1.5 text-center text-xs text-cyan hover:bg-cyan/10"
        >
          📅 Add to Calendar
        </a>
        <a
          href={tweetUrl}
          target="_blank"
          rel="noreferrer"
          className="flex-1 rounded-full border border-warm/45 px-3 py-1.5 text-center text-xs text-warm hover:bg-warm/10"
        >
          𝕏 Share Scorecard
        </a>
      </div>
    </div>
  );
}
