import { StarshipCutawayMobile, SubscribeCalendarButtonMobile } from "./drop2-ui";
import {
  blockEvolution,
  currentReadiness,
  readinessCounts,
  readinessPercent,
  READINESS_COLOR,
  DIAGRAMS,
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
  type HardwareItem,
  flightUpdates,
  formatWhen,
  hubImageUrl,
  hubScore,
  isMarsStory,
  isStarshipStory,
  isUpcoming,
  MARS_NEWS_URL,
  mergeSpaceNews,
  MISSION_TO_MARS,
  missionShortName,
  normalizeArticle,
  OUTCOME_LABEL,
  raptorGenerations,
  SPACE_NEWS_URL,
  STARSHIP_NEWS_URL,
  starshipHub,
  starshipMilestones,
  starshipSpecs,
  type Article,
  type HubFlight,
  type HubImage,
  type HubLink,
  type LaunchSummary,
  type Milestone, t, uiLocale } from "@starglobe/data";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { countdownText, hudStyles, useNow } from "./hud";
import { Push, Segmented, tap, C } from "./ui";
import { SkyAlertsControls } from "./sky-card";

const openUrl = (url: string) =>
  Linking.openURL(url).catch(() => undefined);
const open = (url: string) => Linking.openURL(url).catch(() => undefined);
const OUTCOME_COLOR = { success: "#5ee6a0", partial: "#ffc65a", failure: "#ff6b84" } as const;

function day(iso: string) {
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString(uiLocale(), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : iso;
}

function milestoneDate(item: Milestone) {
  if (item.precision === "month") return new Date(`${item.date}-01T00:00:00Z`).toLocaleDateString(uiLocale(), { month: "short", year: "numeric", timeZone: "UTC" });
  return day(`${item.date}T00:00:00Z`);
}

function H({ children, red }: { children: ReactNode; red?: boolean }) {
  return <Text style={[s.h, red && { color: "#ffc78a" }]}>{children}</Text>;
}

function Sources({ links }: { links: HubLink[] }) {
  return (
    <Text style={s.fine}>
      Sources:{" "}
      {links.map((link, index) => (
        <Text key={link.url} style={s.link} onPress={() => open(link.url)}>
          {index ? " · " : ""}
          {link.label}
        </Text>
      ))}
    </Text>
  );
}

function Photo({ image, api, hero }: { image: HubImage; api: string; hero?: boolean }) {
  const ratio = image.width / Math.max(1, image.height);
  return (
    <View style={[s.photo, !hero && { flex: 1 }]}>
      <Pressable onPress={() => image.sourceUrl && open(image.sourceUrl)}>
        <Image source={{ uri: hubImageUrl(hero ? image.src : image.thumb, api) }} style={hero ? { width: "100%", aspectRatio: Math.max(1, ratio) } : { width: "100%", height: 96 }} resizeMode="cover" />
      </Pressable>
      <Text style={s.caption} numberOfLines={hero ? 3 : 2}>
        Photo: {image.credit} · {image.license}
      </Text>
    </View>
  );
}

function Badge({ flight }: { flight: HubFlight }) {
  const color = OUTCOME_COLOR[flight.outcome];
  return <Text style={[s.badge, { color, borderColor: color }]}>{t(OUTCOME_LABEL[flight.outcome]).toUpperCase()}</Text>;
}

const TONE = { good: "#5ee6a0", bad: "#ff6b84", info: "#7ef0ff" } as const;

/** Flight Log card: how far it got, both stages' results, key moments, replay on the globe. */
function FlightLogCard({ entry, onReplay }: { entry: FlightLogEntry; onReplay?: (launch: LaunchSummary) => void }) {
  return (
    <View style={[hudStyles.card, s.redCard]}>
      <Text style={s.label}>{t("FLIGHT LOG")}</Text>
      <Text style={s.rowTitle}>{entry.reached}</Text>
      <Text style={s.rowMeta}>
        {entry.booster} / {entry.ship} · Block {entry.block} · {entry.pad} · {entry.payload}
      </Text>
      <View style={[s.split, { marginTop: 8 }]}>
        <View style={{ flex: 1 }}>
          <Text style={s.label}>BOOSTER · {t(STAGE_RESULT_LABEL[entry.boosterResult]).toUpperCase()}</Text>
          <Text style={s.rowMeta}>{entry.boosterNote}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.label}>SHIP · {t(STAGE_RESULT_LABEL[entry.shipResult]).toUpperCase()}</Text>
          <Text style={s.rowMeta}>{entry.shipNote}</Text>
        </View>
      </View>
      <Text style={[s.label, { marginTop: 10 }]}>{t("KEY MOMENTS")}</Text>
      {entry.keyMoments.map((moment) => (
        <View key={moment.label} style={s.tl}>
          <Text style={[s.tlTime, { color: TONE[moment.tone] }]}>{moment.t ?? "●"}</Text>
          <Text style={[s.body, { flex: 1 }]}>{moment.label}</Text>
        </View>
      ))}
      {onReplay ? (
        <Pressable
          onPress={() => {
            tap("medium");
            onReplay(flightLogLaunch(entry));
          }}
          style={[s.btn, s.btnRedFill]}
        >
          <Text style={[s.btnText, { color: "#8fe3ff" }]}>{t("▶ Replay on globe")}</Text>
        </Pressable>
      ) : null}
      <Text style={s.fine}>{t("Replay path is illustrative (modelled ground track, long coasts compressed), not SpaceX trajectory data.")}</Text>
    </View>
  );
}

function HardwareRow({ item }: { item: HardwareItem }) {
  const status = HARDWARE_STATUS[item.status];
  return (
    <View style={s.hwRow}>
      <Text style={s.hwId}>{item.id}</Text>
      <View style={{ flex: 1 }}>
        <View style={s.row}>
          <Text style={[s.badge, { color: status.color, borderColor: status.color }]}>{t(status.label).toUpperCase()}</Text>
          <Text style={s.rowMeta}>
            {item.block ? t("Block") + " " + item.block : t("Prototype")} · {item.flights.length ? item.flights.map((n) => "F" + n).join(" · ") : t("No flights")}
          </Text>
        </View>
        <Text style={[s.rowMeta2, { marginTop: 3 }]}>
          {item.note}
          {item.unconfirmed ? " (unconfirmed)" : ""}
        </Text>
      </View>
    </View>
  );
}

function HardwareSection() {
  const [kind, setKind] = useState<"booster" | "ship">("booster");
  const stats = hardwareStats();
  const list = hardware.filter((item) => item.kind === kind).slice().reverse();
  return (
    <>
      <View style={[s.split, { marginTop: 10 }]}>
        {(
          [
            ["BOOSTERS", stats.boosters],
            ["SHIPS", stats.ships],
            ["REFLOWN", stats.reflown],
            ["CATCHES", stats.catches],
          ] as const
        ).map(([label, value]) => (
          <View key={label} style={s.tile}>
            <Text style={[s.tileNum, { color: "white" }]}>{value}</Text>
            <Text style={s.tileLabel}>{label}</Text>
          </View>
        ))}
      </View>
      <View style={{ marginTop: 10 }}>
        <Segmented options={[{ id: "booster", label: t("Super Heavy") }, { id: "ship", label: t("Ships") }]} value={kind} onChange={setKind} />
      </View>
      {list.map((item) => (
        <HardwareRow key={item.id} item={item} />
      ))}
      <Sources links={hardwareSources} />
    </>
  );
}

function SizesSection() {
  const xml = useMemo(() => rocketCompareSvg(), []);
  const vb = xml.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
  const vw = Number(vb?.[1] ?? 600);
  const vh = Number(vb?.[2] ?? 340);
  const scale = 1.25;
  return (
    <>
      <StarshipCutawayMobile />
      <H red>{t("TO SCALE")}</H>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={hudStyles.card}>
        <SvgXml xml={xml} width={vw * scale} height={vh * scale} />
      </ScrollView>
      {rockets.map((rocket) => (
        <View key={rocket.id} style={hudStyles.card}>
          <View style={s.row}>
            <View style={[s.dot, { backgroundColor: rocket.color, marginTop: 0 }]} />
            <Text style={[s.rowTitle, { flex: 1 }]}>{rocket.name}</Text>
            <Text style={s.rowMeta}>{rocket.maker}</Text>
          </View>
          <View style={[s.split, { marginTop: 6 }]}>
            <View style={{ flex: 1 }}>
              <Text style={s.label}>{t("HEIGHT")}</Text>
              <Text style={s.body}>{rocket.heightM} m</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.label}>{t("LIFTOFF THRUST")}</Text>
              <Text style={s.body}>{formatThrust(rocket.liftoffThrustKn)}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.label}>{t("TO LEO")}</Text>
              <Text style={s.body}>{formatTonnes(rocket.leoKg)}</Text>
            </View>
          </View>
          <Text style={[s.rowMeta2, { marginTop: 4 }]}>{[rocket.leoNote, rocket.thrustNote, rocket.era].filter(Boolean).join(" · ")}</Text>
        </View>
      ))}
      <Sources links={rockets.map((rocket) => rocket.source)} />
    </>
  );
}

function FlightDetail({ flight, api, onBack, onReplay }: { flight: HubFlight; api: string; onBack: () => void; onReplay?: (launch: LaunchSummary) => void }) {
  const [hero, ...rest] = flight.images;
  const entry = flightLog.find((item) => item.flightNumber === flight.flightNumber);
  return (
    <ScrollView contentContainerStyle={hudStyles.list} showsVerticalScrollIndicator={false}>
      <Pressable onPress={onBack} hitSlop={8}>
        <Text style={s.back}>{t("← All Starship flights")}</Text>
      </Pressable>
      <View style={s.row}>
        <Badge flight={flight} />
        <Text style={s.meta}>{day(flight.net)}</Text>
      </View>
      <Text style={s.title}>{flight.name}</Text>
      <Text style={s.meta}>{[flight.booster && `Booster ${flight.booster.replace(/^B/, "")}`, flight.ship && `Ship ${flight.ship.replace(/^S/, "")}`, flight.pad].filter(Boolean).join(" · ")}</Text>
      {entry ? <FlightLogCard entry={entry} onReplay={onReplay} /> : null}
      {hero ? <Photo image={hero} api={api} hero /> : null}
      <View style={hudStyles.card}>
        <Text style={s.body}>{flight.outcomeNote}</Text>
      </View>
      <View style={s.split}>
        <View style={[hudStyles.card, { flex: 1 }]}>
          <Text style={s.label}>BOOSTER {flight.booster ?? ""}</Text>
          <Text style={s.body}>{flight.boosterFate}</Text>
        </View>
        <View style={[hudStyles.card, { flex: 1 }]}>
          <Text style={s.label}>SHIP {flight.ship ?? ""}</Text>
          <Text style={s.body}>{flight.shipFate}</Text>
        </View>
      </View>
      {flight.webcasts.map((link) => (
        <Pressable key={link.url} onPress={() => open(link.url)} style={[s.btn, s.btnRed]}>
          <Text style={[s.btnText, { color: "#dbeaf3" }]}>▶ {link.label}</Text>
        </Pressable>
      ))}
      <H>{t("OBJECTIVES")}</H>
      {flight.objectives.map((item) => (
        <Text key={item} style={s.bullet}>
          • {item}
        </Text>
      ))}
      <H red>{t("FIRSTS & MILESTONES")}</H>
      {flight.firsts.map((item) => (
        <Text key={item} style={s.bullet}>
          ★ {item}
        </Text>
      ))}
      {flight.timeline.length ? <H>{t("FLIGHT TIMELINE (SPACEX)")}</H> : null}
      {flight.timeline.map((entry) => (
        <View key={`${entry.t}-${entry.event}`} style={s.tl}>
          <Text style={s.tlTime}>T+{entry.t}</Text>
          <Text style={[s.body, { flex: 1 }]}>{entry.event}</Text>
        </View>
      ))}
      {flight.summary.length ? <H>{t("WHAT HAPPENED (SPACEX ACCOUNT)")}</H> : null}
      {flight.summary.map((para) => (
        <Text key={para.slice(0, 40)} style={s.para}>
          {para}
        </Text>
      ))}
      {rest.length ? <H>{t("PHOTOS")}</H> : null}
      {rest.length ? (
        <View style={s.split}>
          {rest.map((image) => (
            <Photo key={image.src} image={image} api={api} />
          ))}
        </View>
      ) : null}
      <Sources links={entry ? [...flight.sources, ...entry.sources.filter((link) => !flight.sources.some((own) => own.url === link.url))] : flight.sources} />
    </ScrollView>
  );
}


/** Readiness tracker for the next Starship flight: % of milestones done and the dated list. */
function ReadinessCard() {
  const [open, setOpen] = useState(false);
  const plan = currentReadiness;
  const pct = readinessPercent(plan);
  const counts = readinessCounts(plan);
  return (
    <View style={[hudStyles.card, s.redCard]}>
      <Pressable onPress={() => { tap("light"); setOpen((value) => !value); }}>
        <View style={s.row}>
          <Text style={[s.label, { flex: 1, marginBottom: 0 }]}>{t("READINESS · FLIGHT {n}", { n: plan.flightNumber })} · {plan.booster} / {plan.ship}</Text>
          <Text style={[s.tileNum, { color: "#5ee6a0", fontSize: 20 }]}>{pct}%</Text>
        </View>
        <View style={s.bar}>
          <View style={[s.barFill, { width: `${pct}%` }]} />
        </View>
        <Text style={s.rowMeta}>
          NET {day(plan.net + "T00:00:00Z")} · {plan.site} · {t("{done} done · {pending} pending · {unknown} unknown", { done: counts.done, pending: counts.pending, unknown: counts.unknown })}
        </Text>
        <Text style={[s.link, { marginTop: 4, fontSize: 12 }]}>{open ? t("Hide milestones ▲") : t("Show milestones ▼")}</Text>
      </Pressable>
      <SubscribeCalendarButtonMobile />
      {open ? (
        <View style={{ marginTop: 8 }}>
          {plan.milestones.map((item) => (
            <Pressable key={item.id} onPress={() => openUrl(item.source.url)} style={s.event}>
              <View style={[s.dot, { backgroundColor: READINESS_COLOR[item.status] }]} />
              <View style={{ flex: 1 }}>
                <Text style={s.eventDate}>
                  {item.date ? day(item.date + "T00:00:00Z") : t("Date unknown")} · {t(item.status).toUpperCase()}
                </Text>
                <Text style={s.eventTitle}>{item.label}</Text>
                <Text style={s.rowMeta}>{item.detail}</Text>
                <Text style={[s.link, { fontSize: 11 }]}>{item.source.label} ↗</Text>
              </View>
            </Pressable>
          ))}
          <Text style={s.fine}>{plan.note} {t("Checked {date}. Unofficial: readiness % is just the share of listed steps reported done, not a go/no-go.", { date: day(plan.checked + "T00:00:00Z") })}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Starship hub: upcoming flights with countdown, scoreboard, every flight test, key events. */
export function StarshipHubPanel({ launches, api, onPreview }: { launches: LaunchSummary[]; api: string; onPreview: (launch: LaunchSummary) => void }) {
  const now = useNow();
  const [opened, setOpened] = useState<HubFlight | null>(null);
  const [sub, setSub] = useState<"flights" | "hardware" | "sizes" | "events" | "gallery">("flights");
  const minute = Math.floor(now / 60000);
  const upcoming = useMemo(
    () => launches.filter((launch) => launch.vehicle.family === "starship" && isUpcoming(launch)).sort((a, b) => Date.parse(a.net) - Date.parse(b.net)).slice(0, 3),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [launches, minute],
  );
  const flights = useMemo(() => [...starshipHub.flights].reverse(), []);
  const score = hubScore();
  if (opened) return <Push id={`f${opened.flightNumber}`} style={{ flex: 1 }}><FlightDetail flight={opened} api={api} onBack={() => setOpened(null)} onReplay={onPreview} /></Push>;
  return (
    <ScrollView contentContainerStyle={hudStyles.list} showsVerticalScrollIndicator={false}>
      <H red>{t("UPCOMING STARSHIP")}</H>
      {upcoming.length ? (
        upcoming.map((launch) => (
          <View key={launch.id} style={[hudStyles.card, s.redCard]}>
            <Text style={s.title}>{missionShortName(launch.name)}</Text>
            <Text style={s.meta}>
              NET {formatWhen(launch)} · {launch.pad.name}
            </Text>
            <Text style={s.clock}>{countdownText(launch, now)}</Text>
            <Pressable onPress={() => onPreview(launch)} style={[s.btn, s.btnRedFill]}>
              <Text style={[s.btnText, { color: "#8fe3ff" }]}>{t("Preview flight path")}</Text>
            </Pressable>
          </View>
        ))
      ) : (
        <Text style={s.meta}>{t("No Starship flight has a NET in the feed right now.")}</Text>
      )}
      <ReadinessCard />
      <H red>{t("LAUNCH & SKY ALERTS")}</H>
      <View style={hudStyles.card}>
        <SkyAlertsControls launches={launches} compact />
      </View>
      <View style={[s.split, { marginTop: 8 }]}>
        {(
          [
            ["FLIGHTS", score.flights, "white"],
            ["SUCCESS", score.success, OUTCOME_COLOR.success],
            ["PARTIAL", score.partial, OUTCOME_COLOR.partial],
            ["FAILURE", score.failure, OUTCOME_COLOR.failure],
          ] as const
        ).filter(([label, value]) => label !== "PARTIAL" || value > 0).map(([label, value, color]) => (
          <View key={label} style={s.tile}>
            <Text style={[s.tileNum, { color }]}>{value}</Text>
            <Text style={s.tileLabel}>{label}</Text>
          </View>
        ))}
      </View>
      <View style={{ marginTop: 14 }}>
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
      </View>
      {sub === "flights" ? (
        <Push id="flights">
      <Text style={[s.rowMeta, { marginTop: 8 }]}>
        Flight log: every integrated flight test. Tap one for key moments and a replay on the globe. Next: Flight {nextFlightNote.flightNumber}, {nextFlightNote.booster} / {nextFlightNote.ship}, NET {day(nextFlightNote.net + "T00:00:00Z")}.
      </Text>
      {flights.map((flight) => (
        <Pressable key={flight.flightNumber} onPress={() => { tap("light"); setOpened(flight); }} style={s.flightRow}>
          {flight.images[0] ? (
            <Image source={{ uri: hubImageUrl(flight.images[0].thumb, api) }} style={s.thumb} />
          ) : (
            <View style={[s.thumb, s.thumbNum]}>
              <Text style={{ color: "#ffc78a", fontSize: 18 }}>{flight.flightNumber}</Text>
            </View>
          )}
          <View style={{ flex: 1 }}>
            <View style={s.row}>
              <Text style={s.rowTitle}>Flight {flight.flightNumber}</Text>
              <Badge flight={flight} />
            </View>
            <Text style={s.rowMeta} numberOfLines={1}>
              {day(flight.net)} · {[flight.booster, flight.ship].filter(Boolean).join(" / ")}
            </Text>
            <Text style={s.rowMeta2} numberOfLines={1}>
              {flightLog.find((item) => item.flightNumber === flight.flightNumber)?.reached ?? flight.firsts[0]}
            </Text>
          </View>
          <Text style={s.chev}>›</Text>
        </Pressable>
      ))}
        </Push>
      ) : null}
      {sub === "hardware" ? (
        <Push id="hardware">
          <HardwareSection />
        </Push>
      ) : null}
      {sub === "sizes" ? (
        <Push id="sizes">
          <SizesSection />
        </Push>
      ) : null}
      {sub === "events" ? (
        <Push id="events">
      {starshipMilestones
        .filter((item) => item.kind !== "hop")
        .slice()
        .reverse()
        .map((item) => (
          <View key={`${item.date}-${item.title}`} style={s.event}>
            <View style={[s.dot, { backgroundColor: item.kind === "catch" ? "#ffc78a" : item.kind === "license" ? "#ffc65a" : "#7ef0ff" }]} />
            <View style={{ flex: 1 }}>
              <Text style={s.eventDate}>{milestoneDate(item)}</Text>
              <Text style={s.eventTitle}>{item.title}</Text>
              <Text style={s.rowMeta}>{item.detail}</Text>
            </View>
          </View>
        ))}
        </Push>
      ) : null}
      {sub === "gallery" ? (
        <Push id="gallery">
      {starshipHub.gallery.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {starshipHub.gallery.map((image) => (
            <View key={image.src} style={{ width: 180 }}>
              <Photo image={image} api={api} />
            </View>
          ))}
        </ScrollView>
      ) : null}
        </Push>
      ) : null}
      <Text style={s.fine}>{t("Narratives and timelines: SpaceX mission pages. Dates and vehicles: Launch Library 2. Photos: Wikimedia Commons, credited per image.")}</Text>
    </ScrollView>
  );
}

type EngTab = "overview" | "blueprints" | "raptor" | "timeline" | "flights";

/** Engineering, split into iOS-style segments: Overview, Blueprints, Raptor, Timeline, Flights. */
export function EngineeringPanel() {
  const { width } = useWindowDimensions();
  const w = Math.min(width - 48, 420);
  const [tab, setTab] = useState<EngTab>("blueprints");
  return (
    <View style={{ flex: 1 }}>
      <Segmented
        options={[
          { id: "blueprints", label: "Blueprints" },
          { id: "overview", label: "Specs" },
          { id: "raptor", label: "Engines" },
          { id: "timeline", label: "Timeline" },
          { id: "flights", label: "Updates" },
        ]}
        value={tab}
        onChange={setTab}
      />
      <Push id={tab} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={hudStyles.list} showsVerticalScrollIndicator={false}>
          {tab === "overview" ? (
            <>
              {starshipSpecs.map((group) => (
                <View key={group.title} style={hudStyles.card}>
                  <Text style={s.label}>
                    {group.title.toUpperCase()} · {group.subtitle.toUpperCase()}
                  </Text>
                  {group.rows.map((row) => (
                    <View key={row.label} style={s.fact}>
                      <Text style={s.factLabel}>{row.label}</Text>
                      <Text style={s.factValue}>{row.value}</Text>
                    </View>
                  ))}
                </View>
              ))}
              <H>{t("BLOCK EVOLUTION")}</H>
              {blockEvolution.map((block) => (
                <View key={block.name} style={hudStyles.card}>
                  <Text style={s.rowTitle}>{block.name}</Text>
                  <Text style={s.rowMeta}>{block.flights}</Text>
                  {block.changes.map((change) => (
                    <Text key={change} style={s.bullet}>
                      • {change}
                    </Text>
                  ))}
                </View>
              ))}
              <Text style={s.fine}>{t("Specs: SpaceX Starship page. Earlier-block figures are approximate.")}</Text>
            </>
          ) : null}
          {tab === "blueprints" ? (
            <>
              {DIAGRAMS.map((diagram) => (
                <View key={diagram.id} style={s.diagram}>
                  <SvgXml xml={diagram.svg} width={w} height={(w * diagram.height) / diagram.width} />
                </View>
              ))}
              <Text style={s.fine}>{t("Simplified illustrations drawn for StarGlobe, not to exact scale.")}</Text>
            </>
          ) : null}
          {tab === "raptor" ? (
            <>
              {raptorGenerations.map((row) => (
                <View key={row.name} style={hudStyles.card}>
                  <Text style={s.rowTitle}>{row.name}</Text>
                  <Text style={s.rowMeta}>
                    Thrust {row.thrust} · Mass {row.mass}
                  </Text>
                  <Text style={[s.body, { marginTop: 4 }]}>{row.notes}</Text>
                </View>
              ))}
              <Text style={s.fine}>{t("Raptor 3 thrust is SpaceX's 2024 target figure.")}</Text>
            </>
          ) : null}
          {tab === "timeline" ? (
            <>
              {starshipMilestones
                .filter((item) => item.kind !== "license" && item.kind !== "flight")
                .map((item) => (
                  <View key={`${item.date}-${item.title}`} style={s.event}>
                    <View style={[s.dot, { backgroundColor: "#7ef0ff" }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.eventDate}>{milestoneDate(item)}</Text>
                      <Text style={s.eventTitle}>{item.title}</Text>
                      <Text style={s.rowMeta}>{item.detail}</Text>
                    </View>
                  </View>
                ))}
            </>
          ) : null}
          {tab === "flights" ? (
            <>
              {flightUpdates.map((row) => (
                <Pressable key={row.flight} onPress={() => { tap("light"); open(row.source.url); }} style={s.update}>
                  <Text style={s.updateNum}>{row.flight}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={s.body}>HW · {row.hardware}</Text>
                    <Text style={s.rowMeta}>SW · {row.software}</Text>
                  </View>
                </Pressable>
              ))}
              <Text style={s.fine}>{t("Tap a flight to open its SpaceX mission page.")}</Text>
            </>
          ) : null}
        </ScrollView>
      </Push>
    </View>
  );
}

async function fetchArticles(url: string): Promise<Article[]> {
  const response = await fetch(url);
  if (!response.ok) return [];
  const data = (await response.json()) as { results?: unknown[] };
  return (data.results ?? []).map(normalizeArticle).filter((item): item is Article => Boolean(item));
}

/** SpaceX / Starship / Mars headlines straight from the Spaceflight News API, plus Mission to Mars. */
export function NewsPanel() {
  const [articles, setArticles] = useState<Article[] | null>(null);
  const [filter, setFilter] = useState<"all" | "starship" | "mars">("all");
  useEffect(() => {
    let alive = true;
    Promise.all([fetchArticles(STARSHIP_NEWS_URL), fetchArticles(SPACE_NEWS_URL), fetchArticles(MARS_NEWS_URL)].map((p) => p.catch(() => [] as Article[])))
      .then((lists) => alive && setArticles(mergeSpaceNews(lists, 60)))
      .catch(() => alive && setArticles([]));
    return () => {
      alive = false;
    };
  }, []);
  const list = (articles ?? []).filter((item) => (filter === "all" ? true : filter === "starship" ? isStarshipStory(item) : isMarsStory(item)));
  return (
    <ScrollView contentContainerStyle={hudStyles.list} showsVerticalScrollIndicator={false}>
      <Pressable onPress={() => open(MISSION_TO_MARS.url)} style={s.mars}>
        <Text style={s.marsKicker}>{t("MISSION TO MARS")}</Text>
        <Text style={s.body}>{MISSION_TO_MARS.summary}</Text>
        <Text style={[s.link, { marginTop: 6, color: "#ff9a6a" }]}>spacex.com/humanspaceflight/mars →</Text>
      </Pressable>
      <Segmented options={[{ id: "all", label: "SpaceX" }, { id: "starship", label: "Starship" }, { id: "mars", label: "Mars" }]} value={filter} onChange={setFilter} />
      {articles === null ? <Text style={s.meta}>{t("Loading headlines…")}</Text> : null}
      {articles && !list.length ? <Text style={s.meta}>{t("No matching stories right now.")}</Text> : null}
      {list.map((article) => (
        <Pressable key={article.id} onPress={() => open(article.url)} style={s.news}>
          {article.image ? <Image source={{ uri: article.image }} style={s.newsImg} /> : null}
          <View style={{ flex: 1 }}>
            <Text style={s.newsSite}>
              {article.newsSite} · {day(article.publishedAt)}
            </Text>
            <Text style={s.newsTitle} numberOfLines={3}>
              {article.title}
            </Text>
          </View>
        </Pressable>
      ))}
      <Text style={s.fine}>{t("Headlines from the Spaceflight News API; stories open on the publisher's site.")}</Text>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  h: { color: "rgba(126,240,255,0.85)", fontSize: 10, letterSpacing: 1.8, marginTop: 14, marginBottom: 6 },
  back: { color: "#7ef0ff", fontSize: 14, marginBottom: 8 },
  title: { color: "white", fontSize: 20, fontWeight: "600", marginTop: 4 },
  meta: { color: "#93b0c4", fontSize: 12, marginTop: 2 },
  body: { color: "rgba(255,255,255,0.9)", fontSize: 13, lineHeight: 19 },
  para: { color: "#93b0c4", fontSize: 13, lineHeight: 19, marginBottom: 8 },
  bullet: { color: "rgba(255,255,255,0.88)", fontSize: 13, lineHeight: 19, marginBottom: 2 },
  label: { color: "#93b0c4", fontSize: 10, letterSpacing: 1.4, marginBottom: 4 },
  fine: { color: "#6e8796", fontSize: 11, marginTop: 14, lineHeight: 16 },
  link: { color: "#7ef0ff", textDecorationLine: "underline" },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  split: { flexDirection: "row", gap: 8 },
  badge: { fontSize: 9, letterSpacing: 1, borderWidth: 1, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 1, overflow: "hidden" },
  photo: { borderRadius: 14, overflow: "hidden", borderWidth: 1, borderColor: "rgba(126,240,255,0.2)", backgroundColor: "#000", marginVertical: 8 },
  caption: { color: "#93b0c4", fontSize: 9, paddingHorizontal: 6, paddingVertical: 4 },
  btn: { minHeight: 40, borderRadius: 20, borderWidth: 1, borderColor: "#7ef0ff", alignItems: "center", justifyContent: "center", paddingHorizontal: 10, marginTop: 8 },
  btnRed: { borderColor: "rgba(143,227,255,0.4)" },
  btnRedFill: { borderColor: "rgba(143,227,255,0.55)", backgroundColor: "rgba(143,227,255,0.14)" },
  btnText: { color: "#7ef0ff", fontSize: 14, fontWeight: "600" },
  redCard: { borderColor: "rgba(143,227,255,0.28)", backgroundColor: "rgba(143,227,255,0.06)" },
  clock: { color: "#8fe3ff", fontSize: 22, fontVariant: ["tabular-nums"], marginTop: 6, fontWeight: "700" },
  tile: { flex: 1, alignItems: "center", borderWidth: 1, borderColor: "rgba(126,240,255,0.2)", borderRadius: 14, paddingVertical: 8, backgroundColor: "rgba(7,17,29,0.55)" },
  tileNum: { fontSize: 22, fontVariant: ["tabular-nums"] },
  tileLabel: { color: "#93b0c4", fontSize: 8, letterSpacing: 1.2 },
  flightRow: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: "rgba(126,240,255,0.16)", borderRadius: 16, padding: 8, marginBottom: 6, backgroundColor: "rgba(7,17,29,0.55)" },
  thumb: { width: 54, height: 54, borderRadius: 12 },
  thumbNum: { alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,199,138,0.4)" },
  rowTitle: { color: "white", fontSize: 15, fontWeight: "600" },
  rowMeta: { color: "#93b0c4", fontSize: 12, marginTop: 2 },
  rowMeta2: { color: "rgba(255,255,255,0.7)", fontSize: 12, marginTop: 1 },
  chev: { color: "#93b0c4", fontSize: 18 },
  event: { flexDirection: "row", gap: 10, marginBottom: 10 },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 5 },
  eventDate: { color: "#93b0c4", fontSize: 10 },
  eventTitle: { color: "white", fontSize: 14 },
  tl: { flexDirection: "row", gap: 8, marginBottom: 4 },
  tlTime: { color: "#7ef0ff", fontSize: 11, width: 72, fontVariant: ["tabular-nums"] },
  diagram: { alignItems: "center", borderRadius: 16, overflow: "hidden", borderWidth: 1, borderColor: "rgba(126,240,255,0.3)", marginBottom: 10, backgroundColor: "#04162b" },
  fact: { flexDirection: "row", gap: 8, marginBottom: 4 },
  bar: { height: 6, borderRadius: 3, backgroundColor: "rgba(126,240,255,0.12)", marginVertical: 8, overflow: "hidden" },
  barFill: { height: 6, borderRadius: 3, backgroundColor: "#5ee6a0" },
  hwRow: { flexDirection: "row", gap: 10, alignItems: "flex-start", paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "rgba(126,240,255,0.15)" },
  hwId: { width: 44, color: "#ffc78a", fontSize: 16, fontWeight: "700", fontVariant: ["tabular-nums"] },
  factLabel: { width: 96, color: "rgba(147,176,196,0.85)", fontSize: 12 },
  factValue: { flex: 1, color: "rgba(255,255,255,0.92)", fontSize: 13 },
  update: { flexDirection: "row", gap: 10, borderBottomWidth: 1, borderColor: "rgba(126,240,255,0.1)", paddingVertical: 7 },
  updateNum: { color: "#ffc78a", width: 22, fontSize: 14, fontWeight: "700" },
  mars: { borderWidth: 1, borderColor: "rgba(255,122,69,0.55)", borderRadius: 18, padding: 14, backgroundColor: "rgba(58,18,6,0.6)", marginBottom: 10 },
  marsKicker: { color: "#ff9a6a", fontSize: 10, letterSpacing: 2, marginBottom: 6 },
  seg: { flexDirection: "row", gap: 4, borderWidth: 1, borderColor: "rgba(126,240,255,0.18)", borderRadius: 20, padding: 3, marginBottom: 10 },
  segItem: { flex: 1, alignItems: "center", paddingVertical: 6, borderRadius: 16 },
  segOn: { backgroundColor: "rgba(126,240,255,0.16)" },
  segText: { color: "#93b0c4", fontSize: 13 },
  news: { flexDirection: "row", gap: 10, borderWidth: 1, borderColor: "rgba(126,240,255,0.12)", borderRadius: 14, padding: 8, marginBottom: 6 },
  newsImg: { width: 76, height: 60, borderRadius: 10 },
  newsSite: { color: "#7ef0ff", fontSize: 10, letterSpacing: 0.8 },
  newsTitle: { color: "rgba(255,255,255,0.92)", fontSize: 13, lineHeight: 18, marginTop: 2 },
});
