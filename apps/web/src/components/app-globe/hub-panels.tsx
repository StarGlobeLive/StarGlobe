"use client";

import {
  blockEvolution,
  blockSources,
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
  type Milestone,
} from "@starglobe/data";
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
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : iso;
}

function milestoneDate(item: Milestone) {
  if (item.precision === "month") {
    const d = new Date(`${item.date}-01T00:00:00Z`);
    return d.toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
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
  return <span className={`rounded-full border px-2 py-0.5 font-mono text-[10px] tracking-[0.12em] ${OUTCOME_STYLE[flight.outcome]}`}>{OUTCOME_LABEL[flight.outcome].toUpperCase()}</span>;
}

export function FlightDetail({ flight, onBack }: { flight: HubFlight; onBack?: () => void }) {
  const [hero, ...rest] = flight.images;
  return (
    <article className="grid gap-4" data-ui="flight-detail">
      {onBack ? (
        <button type="button" onClick={onBack} className="justify-self-start text-sm text-cyan">
          ← All Starship flights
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
            Replay on globe
          </Link>
        </div>
      ) : null}
      <Section title="OBJECTIVES">
        <ul className="list-disc space-y-1 pl-5 text-sm text-white/85">
          {flight.objectives.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Section>
      <Section title="FIRSTS & MILESTONES" accent="text-warm">
        <ul className="space-y-1 text-sm text-white/85">
          {flight.firsts.map((item) => (
            <li key={item}>★ {item}</li>
          ))}
        </ul>
      </Section>
      {flight.timeline.length ? (
        <Section title="FLIGHT TIMELINE (SPACEX)">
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
        <Section title="WHAT HAPPENED (SPACEX ACCOUNT)">
          <div className="grid gap-2 text-sm leading-relaxed text-mist">
            {flight.summary.map((para) => (
              <p key={para.slice(0, 40)}>{para}</p>
            ))}
          </div>
        </Section>
      ) : null}
      {rest.length ? (
        <Section title="PHOTOS">
          <div className="grid grid-cols-2 gap-2">
            {rest.map((image) => (
              <Photo key={image.src} image={image} />
            ))}
          </div>
        </Section>
      ) : null}
      <Sources links={flight.sources} />
    </article>
  );
}

/** Starship hub: upcoming flights with countdown, scoreboard, every flight test, key events and photos. */
export function StarshipHubPanel({ launches, now, onPreview }: { launches: LaunchSummary[]; now: number; onPreview?: (launch: LaunchSummary) => void }) {
  const [open, setOpen] = useState<HubFlight | null>(null);
  const upcoming = useMemo(
    () => launches.filter((launch) => launch.vehicle.family === "starship" && isUpcoming(launch, now || Date.parse(starshipHub.generatedAt))).sort((a, b) => Date.parse(a.net) - Date.parse(b.net)).slice(0, 4),
    [launches, now],
  );
  const flights = useMemo(() => [...starshipHub.flights].reverse(), []);
  const score = hubScore();
  const events = starshipMilestones.filter((item) => item.kind !== "hop").slice().reverse();
  if (open) return <FlightDetail flight={open} onBack={() => setOpen(null)} />;
  return (
    <div className="grid gap-5" data-ui="starship-hub">
      <Section title="UPCOMING STARSHIP" accent="text-warm">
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
                    Preview flight path
                  </button>
                ) : null}
                <Link href={`/launches/${launch.slug}`} className="flex-1 rounded-full border border-cyan/50 px-3 py-1.5 text-center text-sm text-cyan">
                  Mission file
                </Link>
              </div>
            </div>
          ))
        ) : (
          <p className="text-sm text-mist">No Starship flight has a NET in the feed right now.</p>
        )}
      </Section>
      <Section title="LAUNCH & SKY ALERTS" accent="text-warm">
        <div className="rounded-2xl border border-cyan/20 bg-white/[0.04] p-3">
          <SkyAlertsControls links="starlink" compact />
        </div>
      </Section>
      <div className="grid grid-cols-4 gap-2 text-center">
        {[
          ["FLIGHTS", score.flights, "text-white"],
          ["SUCCESS", score.success, "text-emerald-300"],
          ["PARTIAL", score.partial, "text-amber-300"],
          ["FAILURE", score.failure, "text-[#ffb4a8]"],
        ].map(([label, value, color]) => (
          <div key={String(label)} className="rounded-2xl border border-cyan/15 bg-white/[0.03] py-2">
            <div className={`text-2xl tabular-nums ${color}`}>{value}</div>
            <div className="font-mono text-[9px] tracking-[0.16em] text-mist">{label}</div>
          </div>
        ))}
      </div>
      <Section title="EVERY FLIGHT TEST">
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
                <span className="block truncate text-xs text-white/70">{flight.firsts[0]}</span>
              </span>
              <span className="text-mist">›</span>
            </button>
          ))}
        </div>
      </Section>
      <Section title="KEY EVENTS">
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
      {starshipHub.gallery.length ? (
        <Section title="GALLERY">
          <div className="grid grid-cols-2 gap-2">
            {starshipHub.gallery.map((image) => (
              <Photo key={image.src} image={image} />
            ))}
          </div>
        </Section>
      ) : null}
      <p className="text-[11px] text-mist/80">
        Flight narratives and timelines: SpaceX mission pages. Dates, vehicles and status: Launch Library 2. Photos: Wikimedia Commons, credited per image. Unofficial fan project, not affiliated with SpaceX.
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
          {option.label}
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
          <Section title="BLOCK EVOLUTION">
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
          <Section title="STACK CUTAWAY">
            <a href="/eng/stack.svg" target="_blank" rel="noreferrer" className="block overflow-hidden rounded-2xl border border-cyan/25">
              <img src="/eng/stack.svg" alt="Blueprint cutaway of Starship V3 on Super Heavy with tanks, flaps, heat shield, engines, hot-stage ring, grid fins and catch points" className="w-full" width={380} height={800} />
            </a>
          </Section>
          <Section title="ENGINE LAYOUT">
            <img src="/eng/engines.svg" alt="Engine layout seen from below: 33 Raptors on Super Heavy, 6 on Starship" className="w-full rounded-2xl border border-cyan/25" width={380} height={300} />
          </Section>
          <p className="text-[11px] text-mist/80">Simplified illustrations drawn for StarGlobe, not to exact scale.</p>
        </>
      ) : null}
      {tab === "engines" ? (
        <Section title="RAPTOR GENERATIONS">
          <Table head={["ENGINE", "THRUST (SL)", "MASS", "NOTES"]} rows={raptorGenerations.map((row) => [<b key="n">{row.name}</b>, row.thrust, row.mass, row.notes])} />
          <Sources links={raptorSources} />
        </Section>
      ) : null}
      {tab === "timeline" ? (
        <Section title="DEVELOPMENT STEPS">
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
        <Section title="HARDWARE & SOFTWARE UPDATES PER FLIGHT">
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
          <p className="text-[11px] text-mist/80">Each flight number links to its SpaceX mission page.</p>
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
        <div className="font-mono text-[10px] tracking-[0.22em] text-[#ff9a6a]">MISSION TO MARS</div>
        <p className="mt-1 text-sm leading-relaxed text-white/85">{MISSION_TO_MARS.summary}</p>
        <span className="mt-2 inline-block text-sm text-[#ff9a6a]">spacex.com/humanspaceflight/mars →</span>
      </a>
      <Segmented options={[{ id: "all", label: "SpaceX" }, { id: "starship", label: "Starship" }, { id: "mars", label: "Mars" }]} value={filter} onChange={setFilter} />
      {!data && !failed ? <p className="text-sm text-mist">Loading headlines…</p> : null}
      {failed ? <p className="text-sm text-mist">News is unavailable right now.</p> : null}
      <div className="grid gap-2">
        {list.map((article) => (
          <ArticleRow key={article.id} article={article} />
        ))}
        {data && !list.length ? <p className="text-sm text-mist">No matching stories in the latest headlines.</p> : null}
      </div>
      <p className="text-[11px] text-mist/80">Headlines from the Spaceflight News API; stories open on the publisher&apos;s site.</p>
    </div>
  );
}
