import { formatRelativeTimeline, formatWhen, isFinished, isFlickrUrl, missionShortName, vehicleHue, youtubeId } from "@starglobe/data";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Countdown } from "@/components/countdown";
import { ShareBar } from "@/components/share-bar";
import { StatusPill } from "@/components/status-pill";
import { VisibilityPanel } from "@/components/visibility-panel";
import { MissionMediaSection } from "@/components/mission-media";
import { getLaunchDetail, getMissionMedia } from "@/lib/catalog";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const launch = await getLaunchDetail(slug);
  if (!launch) return { title: "Launch not found" };
  const description = launch.missionDescription ?? `${launch.name} from ${launch.pad.name}.`;
  return {
    title: launch.name,
    description,
    openGraph: {
      title: launch.name,
      description,
    },
  };
}

export default function LaunchPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<main className="mx-auto max-w-5xl px-4 py-16 text-mist">Loading the mission file…</main>}>
      <LaunchBody params={params} />
    </Suspense>
  );
}

async function LaunchBody({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const launch = await getLaunchDetail(slug);
  if (!launch) notFound();
  const media = await getMissionMedia(slug);
  const hue = vehicleHue(launch.vehicle.family);
  const youtube = launch.vidUrls.map((item) => ({ ...item, id: youtubeId(item.url) })).find((item) => item.id);
  const official = launch.vidUrls.find((item) => item.official);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: launch.name,
    startDate: launch.net,
    eventStatus: launch.status.name,
    eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode",
    location: {
      "@type": "Place",
      name: launch.pad.name,
      address: launch.pad.locationName,
    },
    description: launch.missionDescription,
    image: launch.image,
    organizer: { "@type": "Organization", name: "SpaceX" },
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Link href="/launches" className="font-mono text-xs tracking-[0.18em] text-cyan">
        ALL LAUNCHES
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <StatusPill abbrev={launch.status.abbrev} />
        <span className="font-mono text-xs text-mist">{launch.vehicle.fullName}</span>
        {launch.webcastLive ? <span className="font-mono text-xs text-flare">WEBCAST LIVE</span> : null}
      </div>
      <h1 className={`mt-3 text-4xl tracking-tight md:text-5xl ${hue === "red" ? "text-flare" : "text-white"}`}>
        {missionShortName(launch.name)}
      </h1>
      <p className="mt-2 text-mist">
        {launch.pad.name}
        {launch.pad.locationName ? ` · ${launch.pad.locationName}` : ""} · {formatWhen(launch)}
      </p>
      <Countdown net={launch.net} precision={launch.netPrecision} className="mt-4" />
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <ShareBar launch={launch} />
        <Link href={`/?replay=${launch.slug}`} className="rounded-full border border-cyan/30 px-3 py-2 text-sm text-cyan">
          Watch replay
        </Link>
        <span className="text-xs text-mist">{isFinished(launch) ? "Replay · Illustrative replay, approximate data" : "Preview flight path · Planned path, approximate"}</span>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.4fr_0.8fr]">
        <div className="space-y-6">
          {launch.image && !(isFlickrUrl(launch.image) && media && !media.flickrEnabled) ? (
            <figure>
              <img src={launch.image} alt="" className="w-full rounded-3xl border border-white/10 object-cover" />
              <figcaption className="mt-2 text-xs text-mist">
                {isFlickrUrl(launch.image)
                  ? "SpaceX · CC BY-NC (non-commercial). Linked from Flickr, not rehosted."
                  : "Image via Launch Library 2 / The Space Devs."}
              </figcaption>
            </figure>
          ) : null}
          <section>
            <h2 className="font-mono text-[10px] tracking-[0.22em] text-cyan">MISSION</h2>
            <p className="mt-2 whitespace-pre-wrap text-base leading-relaxed text-white/85">
              {launch.missionDescription ?? "Launch Library has not published a mission description for this flight."}
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-mist">Orbit</dt>
                <dd>{launch.orbit ?? "Not set"}</dd>
              </div>
              <div>
                <dt className="text-mist">Type</dt>
                <dd>{launch.missionType ?? "Not set"}</dd>
              </div>
              <div>
                <dt className="text-mist">Customers</dt>
                <dd>{launch.customers.join(", ") || "Not listed"}</dd>
              </div>
              <div>
                <dt className="text-mist">Probability</dt>
                <dd>{launch.probability == null ? "Not published" : `${launch.probability}%`}</dd>
              </div>
            </dl>
          </section>

          <section>
            <h2 className="font-mono text-[10px] tracking-[0.22em] text-cyan">PAYLOAD</h2>
            {launch.payloads.length ? (
              <ul className="mt-3 space-y-3">
                {launch.payloads.map((payload) => (
                  <li key={payload.name} className="rounded-2xl border border-white/10 p-3">
                    <p className="text-lg">{payload.name}</p>
                    <p className="text-sm text-mist">
                      {[payload.type, payload.orbit, payload.massKg ? `${payload.massKg} kg` : null].filter(Boolean).join(" · ") || "Details pending"}
                    </p>
                    {payload.description ? <p className="mt-2 text-sm text-white/75">{payload.description}</p> : null}
                    {payload.customers.length ? <p className="mt-1 text-xs text-mist">{payload.customers.join(", ")}</p> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm leading-relaxed text-white/75">
                Launch Library did not attach a separate payload manifest. The mission record above is the full public description, including satellite counts and customers when the editors wrote them in.
              </p>
            )}
          </section>

          {launch.boosters.length ? (
            <section>
              <h2 className="font-mono text-[10px] tracking-[0.22em] text-cyan">BOOSTER AND LANDING</h2>
              <ul className="mt-3 space-y-3">
                {launch.boosters.map((booster) => (
                  <li key={booster.serial} className="rounded-2xl border border-white/10 p-3">
                    <p className="text-lg">
                      {booster.serial}
                      {booster.flightNumber ? <span className="text-mist"> · flight {booster.flightNumber}</span> : null}
                    </p>
                    <p className="text-sm text-mist">
                      {booster.flights ? `${booster.flights} flights on this vehicle` : "Flight count pending"}
                      {booster.reused ? " · reused" : ""}
                      {booster.turnaroundDays ? ` · ${booster.turnaroundDays.toFixed(1)} days since the previous flight` : ""}
                    </p>
                    {booster.landing ? (
                      <p className="mt-2 text-sm text-white/80">
                        {booster.landing.type ?? "Landing"} {booster.landing.location ? `at ${booster.landing.location}` : ""}
                        {booster.landing.success == null ? "" : booster.landing.success ? " · success" : " · no"}
                        {booster.landing.downrangeKm ? ` · ${booster.landing.downrangeKm} km downrange` : ""}
                      </p>
                    ) : null}
                    {booster.landing?.description ? <p className="mt-1 text-sm text-mist">{booster.landing.description}</p> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {launch.spacecraft ? (
            <section>
              <h2 className="font-mono text-[10px] tracking-[0.22em] text-cyan">SPACECRAFT</h2>
              <p className="mt-2 text-lg">
                {launch.spacecraft.name}
                {launch.spacecraft.serial ? ` · ${launch.spacecraft.serial}` : ""}
              </p>
              <p className="text-sm text-mist">{launch.spacecraft.config}</p>
              {launch.spacecraft.description ? <p className="mt-2 text-sm text-white/80">{launch.spacecraft.description}</p> : null}
              {launch.spacecraft.landingDescription ? <p className="mt-2 text-sm text-mist">{launch.spacecraft.landingDescription}</p> : null}
            </section>
          ) : null}
        </div>

        <aside className="space-y-4">
          {launch.patches[0] ? (
            <figure className="rounded-3xl border border-white/10 bg-white/[0.03] p-4">
              <img src={launch.patches[0].imageUrl} alt={launch.patches[0].name} className="mx-auto h-40 w-40 object-contain" />
              <figcaption className="mt-2 text-center text-xs text-mist">{launch.patches[0].name} · via Launch Library 2</figcaption>
            </figure>
          ) : null}
          <VisibilityPanel track={launch.track} />
          <section className="rounded-2xl border border-white/10 p-4">
            <h2 className="font-mono text-[10px] tracking-[0.22em] text-cyan">APPROXIMATE TRACK</h2>
            <p className="mt-2 text-sm leading-relaxed text-white/75">{launch.trajectoryNote || "No track for this pad."}</p>
            {launch.inclinationDeg != null ? (
              <p className="mt-2 font-mono text-xs text-mist">
                Inclination {launch.inclinationDeg.toFixed(1)}° · azimuth {launch.azimuthDeg?.toFixed(0)}° · {launch.trajectoryKind}
              </p>
            ) : null}
            {launch.overflown.length ? (
              <p className="mt-2 text-sm text-white/80">Over land: {launch.overflown.map((country) => country.name).join(", ")}.</p>
            ) : (
              <p className="mt-2 text-sm text-mist">No countries on the sampled track, or the path stays over water.</p>
            )}
          </section>
          {launch.timeline.length ? (
            <section className="rounded-2xl border border-white/10 p-4">
              <h2 className="font-mono text-[10px] tracking-[0.22em] text-cyan">TIMELINE</h2>
              <ol className="mt-3 space-y-2">
                {launch.timeline.map((event) => (
                  <li key={`${event.abbrev}-${event.relativeTime}`} className="grid grid-cols-[72px_1fr] gap-2 text-sm">
                    <span className="font-mono text-xs text-cyan">{formatRelativeTimeline(event.relativeTime)}</span>
                    <span>
                      {event.abbrev}
                      <span className="block text-xs text-mist">{event.description}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </aside>
      </div>

      <section className="mt-8">
        <h2 className="font-mono text-[10px] tracking-[0.22em] text-cyan">WEBCAST</h2>
        {youtube ? (
          <div className="mt-3 overflow-hidden rounded-3xl border border-white/10">
            <iframe
              className="aspect-video w-full"
              src={`https://www.youtube-nocookie.com/embed/${youtube.id}`}
              title={youtube.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : (
          <p className="mt-2 text-sm text-mist">No YouTube embed is attached. Official streams are linked out rather than rehosted.</p>
        )}
        <ul className="mt-3 space-y-2 text-sm">
          {official ? (
            <li>
              <a className="text-cyan" href={official.url} target="_blank" rel="noreferrer">
                Official webcast · {official.publisher ?? official.title}
              </a>
            </li>
          ) : null}
          {launch.infoUrls.map((link) => (
            <li key={link.url}>
              <a className="text-cyan" href={link.url} target="_blank" rel="noreferrer">
                {link.title}
              </a>
            </li>
          ))}
          {launch.vidUrls
            .filter((item) => item.url !== official?.url)
            .map((item) => (
              <li key={item.url}>
                <a className="text-mist hover:text-white" href={item.url} target="_blank" rel="noreferrer">
                  {item.type ?? "Video"} · {item.publisher ?? item.title}
                </a>
              </li>
            ))}
        </ul>
      </section>
      {launch.updates.length ? (
        <section className="mt-8">
          <h2 className="font-mono text-[10px] tracking-[0.22em] text-cyan">UPDATES</h2>
          <ul className="mt-3 space-y-2 text-sm text-white/80">
            {launch.updates.map((update) => (
              <li key={update.createdOn + update.comment}>{update.comment}</li>
            ))}
          </ul>
        </section>
      ) : null}
      {launch.failreason || launch.holdreason ? (
        <p className="mt-6 text-sm text-flare">{launch.failreason || launch.holdreason}</p>
      ) : null}
      {media ? <MissionMediaSection media={media} /> : null}
    </main>
  );
}
