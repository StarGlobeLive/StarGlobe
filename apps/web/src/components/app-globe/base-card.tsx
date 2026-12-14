"use client";

import { LAUNCH_BASES, basesByRegion, findBase, type CadenceTier, t } from "@starglobe/data";
import { useMemo, useState } from "react";
import { setSelectedBase } from "./globe-prefs";

const TIER: Record<CadenceTier, { color: string; label: string }> = {
  major: { color: "#ff3b5c", label: "Major launch hub" },
  medium: { color: "#22e58b", label: "Active launch base" },
  small: { color: "#10d876", label: "Small / emerging base" },
};

/** Red = major hubs, green = active & emerging bases (matches the pinging beacons on the globe). */
function Legend({ className = "" }: { className?: string }) {
  return (
    <div className={`flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#c9dbe6] ${className}`}>
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: TIER.major.color, boxShadow: `0 0 8px ${TIER.major.color}` }} />
      {t("Major hubs")}
      <span className="text-mist/60">·</span>
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: TIER.medium.color, boxShadow: `0 0 8px ${TIER.medium.color}` }} />
      {t("Active & emerging bases")}
    </div>
  );
}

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
            <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-mist">{t("ORBITAL LAUNCH BASES")}</div>
            <div className="text-lg font-semibold text-white">{LAUNCH_BASES.length} sites worldwide</div>
            <Legend className="mt-1" />
          </div>
          <button type="button" onClick={() => setBrowsing(false)} aria-label={t("Close the base list")} className="grid h-12 w-12 place-items-center rounded-full bg-white/10 text-lg text-white hover:bg-white/20">
            ✕
          </button>
        </div>
        <div className="mt-2 max-h-[45dvh] overflow-y-auto pr-1">
          {groups.map((group) => (
            <div key={group.region} className="mb-2">
              <div className="mb-1 font-mono text-[10px] font-bold tracking-[0.2em] text-[#ff6b84]">{group.region.toUpperCase()}</div>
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
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: TIER[item.cadenceTier].color, boxShadow: `0 0 6px ${TIER[item.cadenceTier].color}` }} />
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
      <div className="pointer-events-none absolute inset-x-0 bottom-[84px] z-20 flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={() => setBrowsing(true)}
          className="pointer-events-auto flex h-11 items-center gap-2 rounded-full border border-[#ff3b5c]/60 bg-[rgba(5,12,22,0.8)] px-5 text-sm font-bold text-[#ffd6dd] backdrop-blur-xl hover:bg-[rgba(5,12,22,0.95)]"
        >
          <span className="h-2.5 w-2.5 rounded-full bg-[#ff3b5c] shadow-[0_0_8px_#ff3b5c]" />
          {LAUNCH_BASES.length} launch bases · Browse all
        </button>
        <Legend className="rounded-full bg-[rgba(4,10,20,0.6)] px-3 py-1" />
      </div>
    );
  }

  const tier = TIER[base.cadenceTier];
  return (
    <div className={shell} style={{ borderColor: `${tier.color}88` }} data-ui="base-card">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="font-mono text-[10px] font-bold tracking-[0.2em]" style={{ color: tier.color }}>
            {t(tier.label).toUpperCase()}
          </div>
          <div className="text-lg font-semibold leading-snug text-white">{base.name}</div>
          <div className="text-sm text-mist">{base.country}</div>
        </div>
        <button type="button" onClick={() => setSelectedBase(null)} aria-label={t("Close base info")} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white/10 text-lg text-white hover:bg-white/20">
          ✕
        </button>
      </div>
      <div className="mt-2 max-h-[46dvh] overflow-y-auto pr-1">
      <dl className="grid gap-1.5">
        {[
          ["Launch company / entity", base.entities, undefined],
          ["Launches per year", base.launchesPerYear, tier.color],
          ["Rockets", base.vehicles, undefined],
          ["Founded", base.founded, undefined],
          ["First orbital launch", base.firstOrbital, undefined],
          ["Notable pads", base.notablePads, undefined],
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
      {base.anecdote ? (
        <div className="mt-3 rounded-2xl border bg-white/[0.05] p-3" style={{ borderColor: `${tier.color}66` }}>
          <div className="font-mono text-[10px] font-bold tracking-[0.2em]" style={{ color: tier.color }}>
            {t("✦ DID YOU KNOW")}
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-white/90">{base.anecdote}</p>
        </div>
      ) : null}
      </div>
      <button type="button" onClick={() => setBrowsing(true)} className="mt-3 w-full rounded-xl border border-cyan/50 py-2 text-sm font-medium text-cyan hover:bg-cyan/10">
        {t("Browse all bases")}
      </button>
    </div>
  );
}
