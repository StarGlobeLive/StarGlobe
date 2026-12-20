"use client";

import { countdownParts, formatWhen, groupByProvider, isUpcoming, missionShortName, pad2, starglobeTake, type LaunchDetail, type LaunchSummary, t } from "@starglobe/data";
import { ShareLaunchButton } from "./share-button";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { NotifyButton } from "./launch-day";
import { SightingCard } from "./sighting-card";
import { LaunchExtrasWeb } from "./drop2-ui";

function countdownText(launch: LaunchSummary, now: number) {
  if (!now) return formatWhen(launch);
  const parts = countdownParts(launch.net, now, launch.netPrecision);
  if (!Number.isFinite(parts.totalSec)) return "T-—";
  if (parts.coarse) return formatWhen(launch);
  return `T${parts.past ? "+" : "-"}${pad2(parts.days)}:${pad2(parts.hours)}:${pad2(parts.minutes)}:${pad2(parts.seconds)}`;
}

function Row({ launch, onOpen }: { launch: LaunchSummary; onOpen: (launch: LaunchSummary) => void }) {
  return (
    <button type="button" onClick={() => onOpen(launch)} className="flex w-full items-center gap-2 rounded-xl border border-cyan/10 bg-white/[0.02] px-3 py-2 text-left hover:border-cyan/40">
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-sm font-medium ${launch.vehicle.family === "starship" ? "text-warm" : ""}`}>{missionShortName(launch.name)}</span>
        <span className="block truncate text-xs text-mist">
          {formatWhen(launch)} · {launch.vehicle.name} · {launch.pad.locationName || launch.pad.name}
        </span>
      </span>
      <span className="shrink-0 rounded-full border border-cyan/20 px-2 py-0.5 font-mono text-[10px] text-mist">{launch.status.abbrev}</span>
    </button>
  );
}

/** Upcoming and recent launches grouped by launch provider (collapsible, SpaceX first and open). */
export function LaunchesPanel({ launches, now, onOpen }: { launches: LaunchSummary[]; now: number; onOpen: (launch: LaunchSummary) => void }) {
  const groups = useMemo(() => groupByProvider(launches, now), [launches, now]);
  const [open, setOpen] = useState<Record<string, boolean>>({ SpaceX: true });
  if (!groups.length) return <p className="text-sm text-mist">{t("No launches in the feed right now.")}</p>;
  return (
    <div className="grid gap-2" data-ui="launch-groups">
      {groups.map((group) => {
        const on = open[group.provider] ?? false;
        return (
          <div key={group.provider} className="rounded-2xl border border-cyan/15 bg-white/[0.03]">
            <button type="button" aria-expanded={on} onClick={() => setOpen((state) => ({ ...state, [group.provider]: !on }))} className="flex w-full items-center gap-2 px-3 py-3 text-left">
              <span className={`text-[15px] font-semibold ${group.provider === "SpaceX" ? "text-white" : "text-white/90"}`}>{group.provider}</span>
              <span className="rounded-full bg-cyan/10 px-2 py-0.5 font-mono text-[10px] text-cyan">{group.upcoming.length} upcoming</span>
              {group.recent.length ? <span className="rounded-full bg-white/5 px-2 py-0.5 font-mono text-[10px] text-mist">{group.recent.length} recent</span> : null}
              <span className="ml-auto text-mist">{on ? "▾" : "▸"}</span>
            </button>
            {on ? (
              <div className="grid gap-1.5 px-2 pb-2">
                {group.upcoming.length ? <div className="px-1 font-mono text-[10px] tracking-[0.2em] text-cyan/70">{t("UPCOMING")}</div> : null}
                {group.upcoming.slice(0, 30).map((launch) => (
                  <Row key={launch.id} launch={launch} onOpen={onOpen} />
                ))}
                {group.recent.length ? <div className="px-1 pt-1 font-mono text-[10px] tracking-[0.2em] text-mist/70">{t("RECENT")}</div> : null}
                {group.recent.slice(0, 12).map((launch) => (
                  <Row key={launch.id} launch={launch} onOpen={onOpen} />
                ))}
              </div>
            ) : null}
          </div>
        );
      })}
      <Link href="/launches" className="py-2 text-center text-sm text-cyan">
        {t("SpaceX launch archive →")}
      </Link>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div className="grid grid-cols-[92px_1fr] gap-2 text-sm">
      <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-mist/80">{label}</span>
      <span className="text-white/90">{value}</span>
    </div>
  );
}

/** One launch: mission, rocket, pad, NET and countdown, status, description, orbit, customers, booster and webcast. */
export function LaunchDetailView({
  launch,
  now,
  onBack,
  onShow,
  onPath,
}: {
  launch: LaunchSummary;
  now: number;
  onBack: () => void;
  onShow: (launch: LaunchSummary) => void;
  onPath?: (launch: LaunchSummary) => void;
}) {
  const spacex = launch.provider === "SpaceX";
  const [detail, setDetail] = useState<LaunchDetail | null>(null);
  useEffect(() => {
    setDetail(null);
    if (!spacex) return;
    let alive = true;
    fetch(`/api/launches/${encodeURIComponent(launch.slug)}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data: LaunchDetail | null) => {
        if (alive && data && data.id) setDetail(data);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [launch.slug, spacex]);
  const booster = detail?.boosters?.[0];
  const webcast = detail?.vidUrls?.[0];
  const payloads = detail?.payloads?.map((p) => p.name).filter(Boolean).join(", ");
  const upcoming = isUpcoming(launch, now || Date.now());
  const take = useMemo(() => starglobeTake(launch, detail, now || Date.now()), [launch, detail, now]);
  return (
    <div className="grid gap-3" data-ui="launch-detail">
      <button type="button" onClick={onBack} className="justify-self-start text-sm text-cyan">
        {t("← All launches")}
      </button>
      <div>
        <div className="font-mono text-[10px] tracking-[0.2em] text-mist">{launch.provider.toUpperCase()}</div>
        <h2 className={`text-xl font-semibold ${launch.vehicle.family === "starship" ? "text-warm" : ""}`}>{launch.missionName || missionShortName(launch.name)}</h2>
        <div className="mt-1 font-mono text-2xl tabular-nums text-warm" suppressHydrationWarning>
          {countdownText(launch, now)}
        </div>
        <div className="text-xs text-mist">NET {formatWhen(launch)}</div>
      </div>
      <div className="grid gap-1.5 rounded-2xl border border-cyan/15 bg-white/[0.03] p-3">
        <Fact label={t("Status")} value={launch.status.name} />
        <Fact label={t("Rocket")} value={launch.vehicle.fullName || launch.vehicle.name} />
        <Fact label={t("Pad")} value={launch.pad.name} />
        <Fact label={t("Site")} value={launch.pad.locationName} />
        <Fact label={t("Orbit")} value={launch.orbit} />
        <Fact label={t("Type")} value={launch.missionType} />
        <Fact label={t("Customer")} value={launch.customers.join(", ") || null} />
        <Fact label={t("Payload")} value={payloads || null} />
        <Fact label={t("Booster")} value={booster ? `${booster.serial}${booster.flightNumber ? ` · ${t("flight {n}", { n: booster.flightNumber })}` : ""}` : null} />
        <Fact label={t("Landing")} value={booster?.landing ? [booster.landing.type, booster.landing.location].filter(Boolean).join(" · ") || (booster.landing.attempt ? t("Attempt") : t("None")) : null} />
      </div>
      {upcoming ? <NotifyButton launch={launch} /> : null}
      {upcoming ? <SightingCard launch={launch} onShow={onShow} /> : null}
      <LaunchExtrasWeb launch={launch} />
      <div className="rounded-2xl border border-warm/40 bg-gradient-to-br from-warm/[0.08] to-transparent p-3" data-ui="starglobe-take">
        <div className="font-mono text-[10px] tracking-[0.22em] text-warm">{t("STARGLOBE TAKE")}</div>
        <p className="mt-1 text-sm leading-relaxed text-white/90" suppressHydrationWarning>
          {take}
        </p>
      </div>
      {launch.missionDescription ? <p className="text-sm leading-relaxed text-mist">{launch.missionDescription}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onShow(launch)} className="flex-1 rounded-full border border-cyan/60 px-3 py-2 text-sm text-cyan hover:bg-cyan/10">
          {t("Show on globe")}
        </button>
        <ShareLaunchButton launch={launch} />
        {onPath ? (
          <button type="button" onClick={() => onPath(launch)} className="flex-1 rounded-full bg-cyan px-3 py-2 text-center text-sm font-medium text-ink">
            {upcoming ? t("Preview flight path") : t("Watch replay")}
          </button>
        ) : null}
        {spacex ? (
          <Link href={`/launches/${launch.slug}`} className="flex-1 rounded-full border border-cyan/40 px-3 py-2 text-center text-sm text-cyan">
            {t("Mission file")}
          </Link>
        ) : null}
        {webcast ? (
          <a href={webcast.url} target="_blank" rel="noreferrer" className="flex-1 rounded-full border border-warm/60 px-3 py-2 text-center text-sm text-warm">
            {t("Webcast")}
          </a>
        ) : null}
      </div>
    </div>
  );
}
