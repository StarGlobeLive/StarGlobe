"use client";

import { ORBIT_INFO, SKY_ALERT_STATUS, SKY_CITIES, skyLinks, type OrbitObjectId, t } from "@starglobe/data";
import { useState, useSyncExternalStore } from "react";
import { getServerSkyPrefs, getSkyPrefs, setSkyPrefs, subscribeSkyPrefs } from "./sky-alerts";

/** City picker + Starlink-train / ISS pass alert switches, shared by the orbit card and the Starship tab (city syncs everywhere). */
export function SkyAlertsControls({ links, compact }: { links?: OrbitObjectId; compact?: boolean }) {
  const sky = useSyncExternalStore(subscribeSkyPrefs, getSkyPrefs, getServerSkyPrefs);
  const [draft, setDraft] = useState("");
  const commit = () => {
    const value = draft.trim();
    if (!value) return;
    setSkyPrefs({ city: value });
    setDraft("");
  };
  return (
    <div className="grid gap-2.5" data-ui="sky-alerts">
      <Toggle label={t("Local Starlink train pass alerts")} meta={t("Fresh satellite trains over {city}", { city: sky.city })} on={sky.starlink} onClick={() => setSkyPrefs({ starlink: !sky.starlink })} />
      <Toggle label={t("Bright ISS pass alerts")} meta={t("Bright evening/morning ISS passes over {city}", { city: sky.city })} on={sky.iss} onClick={() => setSkyPrefs({ iss: !sky.iss })} />
      <div>
        <div className="mb-1.5 font-mono text-[9px] font-bold tracking-[0.16em] text-mist/70">{t("VIEWING LOCATION · {city}", { city: sky.city.toUpperCase() })}</div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {SKY_CITIES.map((city) => {
            const on = city.name === sky.city;
            return (
              <button
                key={city.name}
                type="button"
                aria-pressed={on}
                onClick={() => setSkyPrefs({ city: city.name })}
                className={`h-8 shrink-0 rounded-full border px-3 text-xs font-semibold ${on ? "border-cyan bg-cyan/20 text-white" : "border-cyan/25 bg-white/[0.04] text-[#c9dbe6] hover:bg-white/10"}`}
              >
                {city.name}
              </button>
            );
          })}
        </div>
        <form
          className="mt-2 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            commit();
          }}
        >
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={60}
            placeholder={t("Any other city…")}
            aria-label={t("Viewing city")}
            className="h-10 min-w-0 flex-1 rounded-xl border border-cyan/20 bg-white/[0.07] px-3 text-sm text-white placeholder:text-mist/50"
          />
          <button type="submit" className="h-10 rounded-xl border border-cyan/50 bg-cyan/15 px-4 text-sm font-bold text-cyan hover:bg-cyan/25">
            {t("Set")}
          </button>
        </form>
      </div>
      <p className="text-xs leading-relaxed text-mist">
        {compact ? "Sky alerts are saved in this browser; exact pass times come from the live trackers. Starship launch reminders (T-1 h, T-10 min) live in the iPhone app's Alerts." : SKY_ALERT_STATUS}
      </p>
      {links ? (
        <div className="flex flex-wrap gap-2">
          {skyLinks(links, sky.city).map((link) => (
            <a key={link.url} href={link.url} target="_blank" rel="noreferrer" className="flex h-10 items-center gap-1.5 rounded-xl border border-cyan/40 px-3 text-sm font-semibold text-cyan hover:bg-cyan/10">
              ↗ {link.label}
            </a>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Toggle({ label, meta, on, onClick }: { label: string; meta: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onClick} className="flex min-h-12 w-full items-center gap-3 rounded-2xl bg-white/[0.05] p-2.5 text-left hover:bg-white/[0.08]">
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-white">{label}</span>
        <span className="block text-xs text-mist">{meta}</span>
      </span>
      <span className={`relative h-7 w-[46px] shrink-0 rounded-full border transition-colors ${on ? "border-cyan bg-cyan/35" : "border-white/20 bg-white/10"}`}>
        <span className={`absolute top-[3px] h-5 w-5 rounded-full transition-all ${on ? "left-[22px] bg-cyan" : "left-[3px] bg-[#cfdbe3]"}`} />
      </span>
    </button>
  );
}

/** Glass info card for the tapped Starlink train or ISS. Tap the globe outside it (or ✕) to dismiss. */
export function OrbitCard({ id, onClose }: { id: OrbitObjectId; onClose: () => void }) {
  const info = ORBIT_INFO[id];
  return (
    <div
      className="absolute inset-x-2 bottom-[76px] z-20 rounded-3xl border border-cyan/40 bg-[rgba(5,12,22,0.86)] p-3 shadow-[0_0_30px_rgba(0,0,0,0.5)] backdrop-blur-xl md:inset-x-auto md:left-16 md:w-[400px]"
      data-ui="orbit-card"
      role="dialog"
      aria-label={info.title}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-cyan">{info.kicker}</div>
          <div className="text-lg font-semibold leading-snug text-white">{info.title}</div>
        </div>
        <button type="button" onClick={onClose} aria-label={t("Close")} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white/10 text-lg text-white hover:bg-white/20">
          ✕
        </button>
      </div>
      <div className="mt-2 max-h-[50dvh] overflow-y-auto pr-1">
        <dl className="grid grid-cols-2 gap-2">
          {info.facts.map((fact) => (
            <div key={fact.label}>
              <dt className="font-mono text-[9px] font-bold tracking-[0.16em] text-mist/70">{fact.label.toUpperCase()}</dt>
              <dd className="text-sm text-white/90">{fact.value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-3 font-mono text-[10px] font-bold tracking-[0.2em] text-cyan">{t("WHAT YOU'LL SEE")}</div>
        <p className="mt-1 text-sm leading-relaxed text-white/85">{info.looks}</p>
        <div className="mt-3 font-mono text-[10px] font-bold tracking-[0.2em] text-cyan">{t("BEST TIME TO LOOK")}</div>
        <p className="mt-1 text-sm leading-relaxed text-white/85">{info.bestTime}</p>
        <p className="mt-2 text-xs italic leading-relaxed text-mist">{info.note}</p>
        <div className="mb-2 mt-3 font-mono text-[10px] font-bold tracking-[0.2em] text-cyan">{t("LOCAL PASS ALERTS")}</div>
        <SkyAlertsControls links={id} />
      </div>
    </div>
  );
}
