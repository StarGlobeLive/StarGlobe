"use client";

import { LAUNCH_BASES, basesByRegion, findBase, type CadenceTier } from "@starglobe/data";
import { useMemo, useState } from "react";
import { setSelectedBase } from "./globe-prefs";

const TIER: Record<CadenceTier, { color: string; label: string }> = {
  major: { color: "#ffc857", label: "High cadence hub" },
  medium: { color: "#7ef0ff", label: "Regular launches" },
  small: { color: "#b9d3ff", label: "Small / emerging" },
};

/** Launch Bases mode card (web): selected base details, or a browse pill; "Browse all bases" lists every site by region. */
export function BaseCard({ baseId }: { baseId: string | null }) {
  const base = findBase(baseId);
  const [browsing, setBrowsing] = useState(false);
  const groups = useMemo(() => basesByRegion(), []);
  const shell = "absolute inset-x-2 bottom-[76px] z-20 rounded-3xl border bg-[rgba(5,12,22,0.84)] p-3 shadow-[0_0_30px_rgba(0,0,0,0.5)] backdrop-blur-xl md:inset-x-auto md:left-16 md:w-[380px]";

  if (browsing) {
    return (
      <div className={`${shell} border-cyan/30`} data-ui="base-list">
        <div className="flex items-start gap-2">
          <div className="flex-1">
            <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-mist">ORBITAL LAUNCH BASES</div>
            <div className="text-lg font-semibold text-white">{LAUNCH_BASES.length} sites worldwide</div>
          </div>
          <button type="button" onClick={() => setBrowsing(false)} aria-label="Close the base list" className="grid h-12 w-12 place-items-center rounded-full bg-white/10 text-lg text-white hover:bg-white/20">
            ✕
          </button>
        </div>
        <div className="mt-2 max-h-[45dvh] overflow-y-auto pr-1">
          {groups.map((group) => (
            <div key={group.region} className="mb-2">
              <div className="mb-1 font-mono text-[10px] font-bold tracking-[0.2em] text-[#ffc857]">{group.region.toUpperCase()}</div>
              {group.bases.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedBase(item.id);
                    setBrowsing(false);
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left hover:bg-white/5 ${item.id === baseId ? "bg-white/10" : ""}`}
                >
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: TIER[item.cadenceTier].color }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-white">{item.name}</span>
                    <span className="block truncate text-xs text-mist">
                      {item.country} · {item.launchesPerYear}
                    </span>
                  </span>
                  <span className="text-mist/60">›</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!base) {
    return (
      <div className="pointer-events-none absolute inset-x-0 bottom-[84px] z-20 flex justify-center">
        <button
          type="button"
          onClick={() => setBrowsing(true)}
          className="pointer-events-auto flex h-11 items-center gap-2 rounded-full border border-[#ffc857]/55 bg-[rgba(5,12,22,0.8)] px-5 text-sm font-bold text-[#ffe3a3] backdrop-blur-xl hover:bg-[rgba(5,12,22,0.95)]"
        >
          <span className="h-2 w-2 rounded-full bg-[#ffc857]" />
          {LAUNCH_BASES.length} launch bases · Browse all
        </button>
      </div>
    );
  }

  const tier = TIER[base.cadenceTier];
  return (
    <div className={shell} style={{ borderColor: `${tier.color}88` }} data-ui="base-card">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="font-mono text-[10px] font-bold tracking-[0.2em]" style={{ color: tier.color }}>
            {tier.label.toUpperCase()}
          </div>
          <div className="text-lg font-semibold leading-snug text-white">{base.name}</div>
          <div className="text-sm text-mist">{base.country}</div>
        </div>
        <button type="button" onClick={() => setSelectedBase(null)} aria-label="Close base info" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white/10 text-lg text-white hover:bg-white/20">
          ✕
        </button>
      </div>
      <dl className="mt-2 grid gap-1.5">
        {[
          ["Launch company / entity", base.entities, undefined],
          ["Launches per year", base.launchesPerYear, tier.color],
          ["Rockets", base.vehicles, undefined],
        ].map(([label, value, color]) => (
          <div key={label}>
            <dt className="font-mono text-[9px] font-bold tracking-[0.16em] text-mist/70">{String(label).toUpperCase()}</dt>
            <dd className="text-sm text-white/90" style={color ? { color } : undefined}>
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs italic text-mist">{base.notes}</p>
      <button type="button" onClick={() => setBrowsing(true)} className="mt-3 w-full rounded-xl border border-cyan/50 py-2 text-sm font-medium text-cyan hover:bg-cyan/10">
        Browse all bases
      </button>
    </div>
  );
}
