"use client";

import { StarshipCutawayWeb, SubscribeCalendarButtonWeb } from "./drop2-ui";

import {
  blockEvolution,
  blockSources,
  currentReadiness,
  readinessCounts,
  readinessPercent,
  READINESS_COLOR,
  flightLog,
  flightLogLaunch,
  formatThrust,
  formatTonnes,
  hardware,
  HARDWARE_STATUS,
  hardwareSources,
  hardwareStats,
  nextFlightNote,
  rocketCompareSvg,
  rockets,
  STAGE_RESULT_LABEL,
  type FlightLogEntry,
  countdownParts,
  flightUpdates,
  formatWhen,
  hubScore,
  isUpcoming,
  MISSION_TO_MARS,
  missionShortName,
  OUTCOME_LABEL,
  pad2,
  raptorGenerations,
  raptorSources,
  specsSource,
  starshipHub,
  starshipMilestones,
  starshipSpecs,
  type Article,
  type HubFlight,
  type HubImage,
  type HubLink,
  type LaunchSummary,
  type Milestone, t, uiLocale } from "@starglobe/data";
import Link from "next/link";
import { SkyAlertsControls } from "./sky-card";
import { useEffect, useMemo, useState, type ReactNode } from "react";

/* eslint-disable @next/next/no-img-element */

const OUTCOME_STYLE = {
  success: "border-emerald-400/60 text-emerald-300 bg-emerald-400/10",
  partial: "border-amber-400/60 text-amber-300 bg-amber-400/10",
  failure: "border-[#ff8f8f]/60 text-[#ffb4a8] bg-[#ff8f8f]/10",
} as const;

function countdown(launch: LaunchSummary, now: number) {
  if (!now) return formatWhen(launch);
  const parts = countdownParts(launch.net, now, launch.netPrecision);
  if (!Number.isFinite(parts.totalSec) || parts.coarse) return formatWhen(launch);
  return `T-${pad2(parts.days)}:${pad2(parts.hours)}:${pad2(parts.minutes)}:${pad2(parts.seconds)}`;
}

function day(iso: string) {
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString(uiLocale(), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : iso;
}

function milestoneDate(item: Milestone) {
  if (item.precision === "month") {
    const d = new Date(`${item.date}-01T00:00:00Z`);
    return d.toLocaleDateString(uiLocale(), { month: "short", year: "numeric", timeZone: "UTC" });
  }
  return day(`${item.date}T00:00:00Z`);
}

function Section({ title, children, accent = "text-cyan" }: { title: string; children: ReactNode; accent?: string }) {
  return (
    <section className="grid gap-2">
      <h3 className={`font-mono text-[10px] tracking-[0.22em] ${accent}`}>{title}</h3>
      {children}
    </section>
  );
}

function Sources({ links }: { links: HubLink[] }) {
  return (
    <p className="text-[11px] leading-relaxed text-mist/80">
      Sources:{" "}
      {links.map((link, index) => (
        <span key={link.url}>
          {index ? " · " : ""}
          <a href={link.url} target="_blank" rel="noreferrer" className="underline decoration-cyan/30 hover:text-cyan">
            {link.label}
          </a>
        </span>
      ))}
    </p>
  );
}

export function Photo({ image, hero = false }: { image: HubImage; hero?: boolean }) {
  return (
    <figure className="overflow-hidden rounded-2xl border border-cyan/15 bg-black/40">
      <a href={image.src} target="_blank" rel="noreferrer">
        <img
          src={hero ? image.src : image.thumb}
          alt={image.title}
          loading="lazy"
          width={image.width}
          height={image.height}
          className={`w-full object-cover ${hero ? "max-h-[320px]" : "h-28"}`}
        />
      </a>
      <figcaption className="px-2 py-1.5 text-[10px] leading-snug text-mist">
        {hero ? <span className="block text-white/80">{image.title}</span> : null}
        Photo: {image.credit} ·{" "}
        {image.licenseUrl ? (
          <a href={image.licenseUrl} target="_blank" rel="noreferrer" className="underline">
            {image.license}
          </a>
        ) : (
          image.license
        )}
        {image.sourceUrl ? (
          <>
            {" "}·{" "}
            <a href={image.sourceUrl} target="_blank" rel="noreferrer" className="underline">
              Wikimedia Commons
            </a>
          </>
        ) : null}
      </figcaption>
    </figure>
  );
}

function OutcomeBadge({ flight }: { flight: HubFlight }) {
  return <span className={`rounded-full border px-2 py-0.5 font-mono text-[10px] tracking-[0.12em] ${OUTCOME_STYLE[flight.outcome]}`}>{t(OUTCOME_LABEL[flight.outcome]).toUpperCase()}</span>;
}

const TONE_CLASS = { good: "text-emerald-300", bad: "text-[#ffb4a8]", info: "text-cyan" } as const;

/** Flight Log card: how far it got, both stages' results, key moments, replay on the globe. */
function FlightLogCard({ entry, onReplay }: { entry: FlightLogEntry; onReplay?: (launch: LaunchSummary) => void }) {
  return (
    <div className="grid gap-3 rounded-2xl border border-cyan/25 bg-cyan/[0.05] p-3" data-ui="flight-log">
      <div>
        <div className="font-mono text-[10px] tracking-[0.18em] text-mist">{t("FLIGHT LOG")}</div>
        <div className="mt-1 font-semibold text-white">{entry.reached}</div>
        <div className="text-xs text-mist">
          {entry.booster} / {entry.ship} · Block {entry.block} · {entry.pad} · {entry.payload}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div>
          <div className="font-mono text-[10px] tracking-[0.14em] text-mist">BOOSTER · {t(STAGE_RESULT_LABEL[entry.boosterResult]).toUpperCase()}</div>
          <div className="mt-0.5 text-white/85">{entry.boosterNote}</div>
        </div>
        <div>
          <div className="font-mono text-[10px] tracking-[0.14em] text-mist">SHIP · {t(STAGE_RESULT_LABEL[entry.shipResult]).toUpperCase()}</div>
          <div className="mt-0.5 text-white/85">{entry.shipNote}</div>
        </div>
      </div>
      <ol className="grid gap-1 text-sm">
        {entry.keyMoments.map((moment) => (
          <li key={moment.label} className="grid grid-cols-[72px_1fr] gap-2">
            <span className={"font-mono text-[11px] tabular-nums " + TONE_CLASS[moment.tone]}>{moment.t ?? "●"}</span>
            <span className="text-white/85">{moment.label}</span>
          </li>
        ))}
      </ol>
      {onReplay ? (
        <button type="button" onClick={() => onReplay(flightLogLaunch(entry))} className="rounded-full border border-cyan/55 bg-cyan/10 px-3 py-2 text-sm font-medium text-cyan hover:bg-cyan/20">
          {t("▶ Replay on globe")}
        </button>
      ) : null}
      <p className="text-[11px] text-mist/80">{t("Replay path is illustrative (modelled ground track, long coasts compressed), not SpaceX trajectory data.")}</p>
    </div>
  );
}

function HardwareSection() {
  const [kind, setKind] = useState<"booster" | "ship">("booster");
  const stats = hardwareStats();
  const list = hardware.filter((item) => item.kind === kind).slice().reverse();
  return (
    <div className="grid gap-3" data-ui="hardware">
      <div className="grid grid-cols-4 gap-2 text-center">
        {(
          [
            ["BOOSTERS", stats.boosters],
            ["SHIPS", stats.ships],
            ["REFLOWN", stats.reflown],
            ["CATCHES", stats.catches],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-cyan/15 bg-white/[0.03] py-2">
            <div className="text-2xl tabular-nums text-white">{value}</div>
            <div className="font-mono text-[9px] tracking-[0.16em] text-mist">{label}</div>
          </div>
        ))}
      </div>
      <Segmented options={[{ id: "booster", label: t("Super Heavy") }, { id: "ship", label: t("Ships") }]} value={kind} onChange={setKind} />
      <ul className="grid gap-1">
        {list.map((item) => {
          const status = HARDWARE_STATUS[item.status];
          return (
            <li key={item.id} className="grid grid-cols-[48px_1fr] gap-2 border-b border-cyan/10 py-2">
              <span className="font-mono text-base font-semibold tabular-nums text-warm">{item.id}</span>
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border px-2 py-0.5 font-mono text-[10px] tracking-[0.12em]" style={{ color: status.color, borderColor: status.color }}>
                    {t(status.label).toUpperCase()}
                  </span>
                  <span className="text-xs text-mist">
                    {item.block ? t("Block") + " " + item.block : t("Prototype")} · {item.flights.length ? item.flights.map((n) => "F" + n).join(" · ") : t("No flights")}
                  </span>
                </span>
                <span className="mt-1 block text-xs text-white/80">
                  {item.note}
                  {item.unconfirmed ? " (unconfirmed)" : ""}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      <Sources links={hardwareSources} />
    </div>
  );
}

function SizesSection() {
  const svg = useMemo(() => rocketCompareSvg(), []);
  return (
    <div className="grid gap-3" data-ui="rocket-sizes">
      <StarshipCutawayWeb />
      <Section title={t("TO SCALE")} accent="text-warm">
        <div className="overflow-x-auto rounded-2xl border border-cyan/15 bg-black/30 p-2">
          <div className="min-w-[640px]" dangerouslySetInnerHTML={{ __html: svg }} />
        </div>
      </Section>
      <div className="grid gap-2">
        {rockets.map((rocket) => (
          <div key={rocket.id} className="rounded-2xl border border-cyan/15 bg-white/[0.03] p-3">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: rocket.color }} />
              <span className="flex-1 font-semibold text-white">{rocket.name}</span>
              <span className="text-xs text-mist">{rocket.maker}</span>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-sm">
              <div>
                <div className="font-mono text-[10px] tracking-[0.14em] text-mist">{t("HEIGHT")}</div>
                <div className="text-white/90">{rocket.heightM} m</div>
              </div>
              <div>
                <div className="font-mono text-[10px] tracking-[0.14em] text-mist">{t("LIFTOFF THRUST")}</div>
                <div className="text-white/90">{formatThrust(rocket.liftoffThrustKn)}</div>
              </div>
              <div>
                <div className="font-mono text-[10px] tracking-[0.14em] text-mist">{t("TO LEO")}</div>
                <div className="text-white/90">{formatTonnes(rocket.leoKg)}</div>
              </div>
            </div>
            <div className="mt-1 text-xs text-mist">{[rocket.leoNote, rocket.thrustNote, rocket.era].filter(Boolean).join(" · ")}</div>
          </div>
        ))}
      </div>
      <Sources links={rockets.map((rocket) => rocket.source)} />
    </div>
  );
}

export function FlightDetail({ flight, onBack, onReplay }: { flight: HubFlight; onBack?: () => void; onReplay?: (launch: LaunchSummary) => void }) {
  const [hero, ...rest] = flight.images;
  const entry = flightLog.find((item) => item.flightNumber === flight.flightNumber);
  return (
    <article className="grid gap-4" data-ui="flight-detail">
      {onBack ? (
        <button type="button" onClick={onBack} className="justify-self-start text-sm text-cyan">
          {t("← All Starship flights")}
        </button>
      ) : null}
      <header>
        <div className="flex flex-wrap items-center gap-2">
          <OutcomeBadge flight={flight} />
          <span className="font-mono text-[11px] text-mist">{day(flight.net)}</span>
        </div>
        <h2 className="mt-1 text-2xl font-semibold text-warm">{flight.name}</h2>
        <p className="text-sm text-mist">
          {[flight.booster && `Booster ${flight.booster.replace(/^B/, "")}`, flight.ship && `Ship ${flight.ship.replace(/^S/, "")}`, flight.pad, flight.site].filter(Boolean).join(" · ")}
        </p>
      </header>
      {entry ? <FlightLogCard entry={entry} onReplay={onReplay} /> : null}
      {hero ? <Photo image={hero} hero /> : null}
      <p className="rounded-2xl border border-cyan/15 bg-white/[0.03] p-3 text-sm leading-relaxed text-white/90">{flight.outcomeNote}</p>
      <div className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-2xl border border-cyan/15 p-3">
          <div className="font-mono text-[10px] tracking-[0.18em] text-mist">BOOSTER {flight.booster ?? ""}</div>
          <div className="mt-1 text-white/90">{flight.boosterFate}</div>
        </div>
        <div className="rounded-2xl border border-cyan/15 p-3">
          <div className="font-mono text-[10px] tracking-[0.18em] text-mist">SHIP {flight.ship ?? ""}</div>
          <div className="mt-1 text-white/90">{flight.shipFate}</div>
        </div>
      </div>
      {flight.webcasts.length ? (
        <div className="flex flex-wrap gap-2">
          {flight.webcasts.map((link) => (
            <a key={link.url} href={link.url} target="_blank" rel="noreferrer" className="flex-1 rounded-full border border-warm/60 px-3 py-2 text-center text-sm text-warm hover:bg-warm/10">
              ▶ {link.label}
            </a>
          ))}
          <Link href={`/launches/${flight.slug}`} className="flex-1 rounded-full border border-cyan/60 px-3 py-2 text-center text-sm text-cyan hover:bg-cyan/10">
            {t("Replay on globe")}
          </Link>
        </div>
      ) : null}
      <Section title={t("OBJECTIVES")}>
        <ul className="list-disc space-y-1 pl-5 text-sm text-white/85">
          {flight.objectives.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Section>
      <Section title={t("FIRSTS & MILESTONES")} accent="text-warm">
        <ul className="space-y-1 text-sm text-white/85">
          {flight.firsts.map((item) => (
            <li key={item}>★ {item}</li>
          ))}
        </ul>
      </Section>
      {flight.timeline.length ? (
        <Section title={t("FLIGHT TIMELINE (SPACEX)")}>
          <ol className="grid gap-1 text-sm">
            {flight.timeline.map((entry) => (
              <li key={`${entry.t}-${entry.event}`} className="grid grid-cols-[72px_1fr] gap-2">
                <span className="font-mono text-[11px] tabular-nums text-cyan">T+{entry.t}</span>
                <span className="text-white/85">{entry.event}</span>
              </li>
            ))}
          </ol>
        </Section>
      ) : null}
      {flight.summary.length ? (
        <Section title={t("WHAT HAPPENED (SPACEX ACCOUNT)")}>
          <div className="grid gap-2 text-sm leading-relaxed text-mist">
            {flight.summary.map((para) => (
              <p key={para.slice(0, 40)}>{para}</p>
            ))}
          </div>
        </Section>
      ) : null}
      {rest.length ? (
        <Section title={t("PHOTOS")}>
          <div className="grid grid-cols-2 gap-2">
            {rest.map((image) => (
              <Photo key={image.src} image={image} />
            ))}
          </div>
        </Section>
      ) : null}
      <Sources links={entry ? [...flight.sources, ...entry.sources.filter((link) => !flight.sources.some((own) => own.url === link.url))] : flight.sources} />
    </article>
  );
}


/** Readiness tracker for the next Starship flight. */
function ReadinessCard() {
  const [openList, setOpenList] = useState(false);
  const plan = currentReadiness;
  const pct = readinessPercent(plan);
  const counts = readinessCounts(plan);
  return (
    <div className="rounded-2xl border border-cyan/25 bg-cyan/[0.05] p-3" data-ui="readiness">
      <button type="button" onClick={() => setOpenList((value) => !value)} className="w-full text-left">
        <div className="flex items-center gap-2">
          <span className="flex-1 font-mono text-[10px] tracking-[0.18em] text-mist">
            {t("READINESS · FLIGHT {n}", { n: plan.flightNumber })} · {plan.booster} / {plan.ship}
          </span>
          <span className="text-xl tabular-nums text-emerald-300">{pct}%</span>
        </div>
        <div className="my-2 h-1.5 overflow-hidden rounded-full bg-cyan/10">
          <div className="h-full rounded-full bg-emerald-300" style={{ width: pct + "%" }} />
        </div>
        <div className="text-xs text-mist">
          NET {day(plan.net + "T00:00:00Z")} · {plan.site} · {t("{done} done · {pending} pending · {unknown} unknown", { done: counts.done, pending: counts.pending, unknown: counts.unknown })}
        </div>
        <div className="mt-1 text-xs text-cyan">{openList ? t("Hide milestones ▲") : t("Show milestones ▼")}</div>
      </button>
      <div className="mt-2"><SubscribeCalendarButtonWeb /></div>
      {openList ? (
        <ol className="mt-3 grid gap-2 border-l border-cyan/20 pl-3">
          {plan.milestones.map((item) => (
            <li key={item.id} className="relative">
              <span className="absolute -left-[17px] top-1.5 h-2 w-2 rounded-full" style={{ backgroundColor: READINESS_COLOR[item.status] }} />
              <div className="font-mono text-[10px] text-mist">
                {item.date ? day(item.date + "T00:00:00Z") : t("Date unknown")} · {t(item.status).toUpperCase()}
              </div>
              <div className="text-sm text-white/90">{item.label}</div>
              <div className="text-xs text-mist">{item.detail}</div>
              <a href={item.source.url} target="_blank" rel="noreferrer" className="text-[11px] text-cyan underline decoration-cyan/30">
                {item.source.label} ↗
              </a>
            </li>
          ))}
        </ol>
      ) : null}
      {openList ? (
        <p className="mt-2 text-[11px] text-mist/80">
          {plan.note} {t("Checked {date}. Unofficial: readiness % is just the share of listed steps reported done, not a go/no-go.", { date: day(plan.checked + "T00:00:00Z") })}
        </p>
      ) : null}
    </div>
  );
}

/** Starship hub: upcoming flights with countdown, scoreboard, every flight test, key events and photos. */
export function StarshipHubPanel({ launches, now, onPreview }: { launches: LaunchSummary[]; now: number; onPreview?: (launch: LaunchSummary) => void }) {
  const [open, setOpen] = useState<HubFlight | null>(null);
  const [sub, setSub] = useState<"flights" | "hardware" | "sizes" | "events" | "gallery">("flights");
  const upcoming = useMemo(
    () => launches.filter((launch) => launch.vehicle.family === "starship" && isUpcoming(launch, now || Date.parse(starshipHub.generatedAt))).sort((a, b) => Date.parse(a.net) - Date.parse(b.net)).slice(0, 4),
    [launches, now],
  );
  const flights = useMemo(() => [...starshipHub.flights].reverse(), []);
  const score = hubScore();
  const events = starshipMilestones.filter((item) => item.kind !== "hop").slice().reverse();
  if (open) return <FlightDetail flight={open} onBack={() => setOpen(null)} onReplay={onPreview} />;
  return (
    <div className="grid gap-5" data-ui="starship-hub">
      <Section title={t("UPCOMING STARSHIP")} accent="text-warm">
        {upcoming.length ? (
          upcoming.map((launch) => (
            <div key={launch.id} className="rounded-2xl border border-cyan/20 bg-white/[0.04] p-3">
              <div className="font-semibold text-warm">{missionShortName(launch.name)}</div>
              <div className="text-xs text-mist">
                NET {formatWhen(launch)} · {launch.pad.name}
              </div>
              <div className="mt-1 font-mono text-xl tabular-nums text-warm" suppressHydrationWarning>
                {countdown(launch, now)}
              </div>
              <div className="mt-2 flex gap-2">
                {onPreview ? (
                  <button type="button" onClick={() => onPreview(launch)} className="flex-1 rounded-full border border-cyan/55 bg-cyan/10 px-3 py-1.5 text-sm font-medium text-cyan hover:bg-cyan/20">
                    {t("Preview flight path")}
                  </button>
                ) : null}
                <Link href={`/launches/${launch.slug}`} className="flex-1 rounded-full border border-cyan/50 px-3 py-1.5 text-center text-sm text-cyan">
                  {t("Mission file")}
                </Link>
              </div>
            </div>
          ))
        ) : (
          <p className="text-sm text-mist">{t("No Starship flight has a NET in the feed right now.")}</p>
        )}
      </Section>
      <ReadinessCard />
      <Section title={t("LAUNCH & SKY ALERTS")} accent="text-warm">
        <div className="rounded-2xl border border-cyan/20 bg-white/[0.04] p-3">
          <SkyAlertsControls links="starlink" compact />
        </div>
      </Section>
      <div className={`grid gap-2 text-center ${score.partial ? "grid-cols-4" : "grid-cols-3"}`}>
        {(
          [
            ["FLIGHTS", score.flights, "text-white"],
            ["SUCCESS", score.success, "text-emerald-300"],
            ["PARTIAL", score.partial, "text-amber-300"],
            ["FAILURE", score.failure, "text-[#ffb4a8]"],
          ] as const
        ).filter(([label, value]) => label !== "PARTIAL" || value > 0).map(([label, value, color]) => (
          <div key={String(label)} className="rounded-2xl border border-cyan/15 bg-white/[0.03] py-2">
            <div className={`text-2xl tabular-nums ${color}`}>{value}</div>
            <div className="font-mono text-[9px] tracking-[0.16em] text-mist">{label}</div>
          </div>
        ))}
      </div>
      <Segmented
        options={[
          { id: "flights", label: "Flights" },
          { id: "hardware", label: "Hardware" },
          { id: "sizes", label: "Sizes" },
          { id: "events", label: "Events" },
          { id: "gallery", label: "Gallery" },
        ]}
        value={sub}
        onChange={setSub}
      />
      {sub === "hardware" ? <HardwareSection /> : null}
      {sub === "sizes" ? <SizesSection /> : null}
      {sub === "flights" ? (
      <Section title={t("FLIGHT LOG · EVERY FLIGHT TEST")}>
        <p className="text-xs text-mist">
          Tap a flight for key moments{onPreview ? " and a replay on the globe" : ""}. Next: Flight {nextFlightNote.flightNumber}, {nextFlightNote.booster} / {nextFlightNote.ship}, NET {day(nextFlightNote.net + "T00:00:00Z")}.
        </p>
        <div className="grid gap-2">
          {flights.map((flight) => (
            <button key={flight.flightNumber} type="button" onClick={() => setOpen(flight)} className="flex items-center gap-3 rounded-2xl border border-cyan/15 bg-white/[0.03] p-2 text-left hover:border-cyan/50">
              {flight.images[0] ? (
                <img src={flight.images[0].thumb} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
              ) : (
                <div className="grid h-14 w-14 shrink-0 place-items-center rounded-xl border border-warm/30 font-mono text-lg text-warm">{flight.flightNumber}</div>
              )}
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="font-semibold text-warm">Flight {flight.flightNumber}</span>
                  <OutcomeBadge flight={flight} />
                </span>
                <span className="block truncate text-xs text-mist">
                  {day(flight.net)} · {[flight.booster, flight.ship].filter(Boolean).join(" / ")} · {flight.pad}
                </span>
                <span className="block truncate text-xs text-white/70">{flightLog.find((item) => item.flightNumber === flight.flightNumber)?.reached ?? flight.firsts[0]}</span>
              </span>
              <span className="text-mist">›</span>
            </button>
          ))}
        </div>
      </Section>
      ) : null}
      {sub === "events" ? (
      <Section title={t("KEY EVENTS")}>
        <ol className="grid gap-2 border-l border-cyan/20 pl-3">
          {events.map((item) => (
            <li key={`${item.date}-${item.title}`} className="relative">
              <span className={`absolute -left-[17px] top-1.5 h-2 w-2 rounded-full ${item.kind === "catch" ? "bg-warm" : item.kind === "license" ? "bg-amber-300" : "bg-cyan"}`} />
              <div className="font-mono text-[10px] text-mist">{milestoneDate(item)}</div>
              <div className="text-sm text-white/90">{item.title}</div>
              <div className="text-xs text-mist">{item.detail}</div>
            </li>
          ))}
        </ol>
      </Section>
      ) : null}
      {sub === "gallery" && starshipHub.gallery.length ? (
        <Section title={t("GALLERY")}>
          <div className="grid grid-cols-2 gap-2">
            {starshipHub.gallery.map((image) => (
              <Photo key={image.src} image={image} />
            ))}
          </div>
        </Section>
      ) : null}
      <p className="text-[11px] text-mist/80">
        {t("Flight narratives and timelines: SpaceX mission pages. Dates, vehicles and status: Launch Library 2. Photos: Wikimedia Commons, credited per image. Unofficial fan project, not affiliated with SpaceX.")}
      </p>
    </div>
  );
}

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-cyan/15">
      <table className="w-full text-left text-xs">
        <thead className="bg-cyan/[0.06] font-mono text-[10px] tracking-[0.12em] text-cyan">
          <tr>
            {head.map((cell) => (
              <th key={cell} className="px-2 py-1.5 font-normal">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-t border-cyan/10 align-top">
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className="px-2 py-1.5 text-white/85">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type EngTab = "specs" | "blueprints" | "engines" | "timeline" | "updates";

export function Segmented<T extends string>({ options, value, onChange }: { options: { id: T; label: string }[]; value: T; onChange: (id: T) => void }) {
  return (
    <div role="tablist" className="flex gap-0.5 overflow-x-auto rounded-xl bg-white/[0.07] p-0.5 [scrollbar-width:none]">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="tab"
          aria-selected={option.id === value}
          onClick={() => onChange(option.id)}
          className={`min-h-9 flex-1 whitespace-nowrap rounded-[10px] px-3 text-[13px] transition-colors ${option.id === value ? "bg-cyan/20 font-semibold text-white" : "text-mist hover:text-white"}`}
        >
          {t(option.label)}
        </button>
      ))}
    </div>
  );
}

/** Engineering, split into segments: Specs, Blueprints, Engines, Timeline, Updates. */
export function EngineeringPanel() {
  const [tab, setTab] = useState<EngTab>("blueprints");
  const devSteps = starshipMilestones.filter((item) => item.kind === "hop" || item.kind === "vehicle" || item.kind === "test" || item.kind === "catch" || item.kind === "pad");
  return (
    <div className="grid gap-4" data-ui="engineering">
      <Segmented
        options={[
          { id: "blueprints", label: "Blueprints" },
          { id: "specs", label: "Specs" },
          { id: "engines", label: "Engines" },
          { id: "timeline", label: "Timeline" },
          { id: "updates", label: "Updates" },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === "specs" ? (
        <>
          {starshipSpecs.map((group) => (
            <Section key={group.title} title={`${group.title.toUpperCase()} · ${group.subtitle.toUpperCase()}`}>
              <Table head={["", "V3"]} rows={group.rows.map((row) => [<span key="l" className="text-mist">{row.label}</span>, row.value])} />
            </Section>
          ))}
          <Sources links={[specsSource]} />
          <Section title={t("BLOCK EVOLUTION")}>
            <div className="grid gap-2">
              {blockEvolution.map((block) => (
                <div key={block.name} className="rounded-2xl border border-cyan/15 bg-white/[0.03] p-3">
                  <div className="font-semibold">{block.name}</div>
                  <div className="text-xs text-mist">{block.flights}</div>
                  <ul className="mt-1 list-disc pl-5 text-sm text-white/85">
                    {block.changes.map((change) => (
                      <li key={change}>{change}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <Sources links={blockSources} />
          </Section>
        </>
      ) : null}
      {tab === "blueprints" ? (
        <>
          <Section title={t("STACK CUTAWAY")}>
            <a href="/eng/stack.svg" target="_blank" rel="noreferrer" className="block overflow-hidden rounded-2xl border border-cyan/25">
              <img src="/eng/stack.svg" alt="Blueprint cutaway of Starship V3 on Super Heavy with tanks, flaps, heat shield, engines, hot-stage ring, grid fins and catch points" className="w-full" width={380} height={800} />
            </a>
          </Section>
          <Section title={t("ENGINE LAYOUT")}>
            <img src="/eng/engines.svg" alt="Engine layout seen from below: 33 Raptors on Super Heavy, 6 on Starship" className="w-full rounded-2xl border border-cyan/25" width={380} height={300} />
          </Section>
          <p className="text-[11px] text-mist/80">{t("Simplified illustrations drawn for StarGlobe, not to exact scale.")}</p>
        </>
      ) : null}
      {tab === "engines" ? (
        <Section title={t("RAPTOR GENERATIONS")}>
          <Table head={["ENGINE", "THRUST (SL)", "MASS", "NOTES"]} rows={raptorGenerations.map((row) => [<b key="n">{row.name}</b>, row.thrust, row.mass, row.notes])} />
          <Sources links={raptorSources} />
        </Section>
      ) : null}
      {tab === "timeline" ? (
        <Section title={t("DEVELOPMENT STEPS")}>
          <ol className="grid gap-2 border-l border-cyan/20 pl-3">
            {devSteps.map((item) => (
              <li key={`${item.date}-${item.title}`} className="relative">
                <span className="absolute -left-[17px] top-1.5 h-2 w-2 rounded-full bg-cyan" />
                <div className="font-mono text-[10px] text-mist">{milestoneDate(item)}</div>
                <div className="text-sm text-white/90">{item.title}</div>
                <div className="text-xs text-mist">{item.detail}</div>
              </li>
            ))}
          </ol>
        </Section>
      ) : null}
      {tab === "updates" ? (
        <Section title={t("HARDWARE & SOFTWARE UPDATES PER FLIGHT")}>
          <Table
            head={["FLT", "HARDWARE", "SOFTWARE / OPS"]}
            rows={flightUpdates.map((row) => [
              <a key="f" href={row.source.url} target="_blank" rel="noreferrer" className="font-mono text-warm underline decoration-warm/30">
                {row.flight}
              </a>,
              row.hardware,
              row.software,
            ])}
          />
          <p className="text-[11px] text-mist/80">{t("Each flight number links to its SpaceX mission page.")}</p>
        </Section>
      ) : null}
    </div>
  );
}

type NewsPayload = { articles: Article[]; starship: Article[]; mars: Article[] };

function ArticleRow({ article }: { article: Article }) {
  return (
    <a href={article.url} target="_blank" rel="noreferrer" className="flex gap-3 rounded-2xl border border-cyan/10 bg-white/[0.02] p-2 hover:border-cyan/40">
      {article.image ? <img src={article.image} alt="" loading="lazy" className="h-16 w-20 shrink-0 rounded-xl object-cover" /> : null}
      <span className="min-w-0">
        <span className="block font-mono text-[10px] tracking-[0.12em] text-cyan">
          {article.newsSite} · {day(article.publishedAt)}
        </span>
        <span className="line-clamp-3 text-sm leading-snug text-white/90">{article.title}</span>
      </span>
    </a>
  );
}

/** SpaceX / Starship / Mars headlines (Spaceflight News API) plus the Mission to Mars summary. */
export function NewsPanel() {
  const [data, setData] = useState<NewsPayload | null>(null);
  const [filter, setFilter] = useState<"all" | "starship" | "mars">("all");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch("/api/news")
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((payload: NewsPayload) => alive && setData(payload))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);
  const list = data ? (filter === "all" ? data.articles : data[filter]) : [];
  return (
    <div className="grid gap-4" data-ui="news">
      <a href={MISSION_TO_MARS.url} target="_blank" rel="noreferrer" className="block rounded-2xl border border-[#ff7a45]/50 bg-gradient-to-br from-[#3a1206]/80 to-[#120408]/80 p-3 hover:border-[#ff7a45]">
        <div className="font-mono text-[10px] tracking-[0.22em] text-[#ff9a6a]">{t("MISSION TO MARS")}</div>
        <p className="mt-1 text-sm leading-relaxed text-white/85">{MISSION_TO_MARS.summary}</p>
        <span className="mt-2 inline-block text-sm text-[#ff9a6a]">spacex.com/humanspaceflight/mars →</span>
      </a>
      <Segmented options={[{ id: "all", label: "SpaceX" }, { id: "starship", label: "Starship" }, { id: "mars", label: "Mars" }]} value={filter} onChange={setFilter} />
      {!data && !failed ? <p className="text-sm text-mist">{t("Loading headlines…")}</p> : null}
      {failed ? <p className="text-sm text-mist">{t("News is unavailable right now.")}</p> : null}
      <div className="grid gap-2">
        {list.map((article) => (
          <ArticleRow key={article.id} article={article} />
        ))}
        {data && !list.length ? <p className="text-sm text-mist">{t("No matching stories in the latest headlines.")}</p> : null}
      </div>
      <p className="text-[11px] text-mist/80">{t("Headlines from the Spaceflight News API; stories open on the publisher's site.")}</p>
    </div>
  );
}
