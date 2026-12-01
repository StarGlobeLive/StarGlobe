import type { MissionMedia, MissionMediaItem } from "@starglobe/data";

function Card({ item }: { item: MissionMediaItem }) {
  return (
    <figure className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
      <a href={item.pageUrl} target="_blank" rel="noreferrer" className="block">
        {item.thumbnailUrl ? (
          <img src={item.thumbnailUrl} alt="" className="h-44 w-full object-cover" />
        ) : (
          <div className="grid h-44 place-items-center text-sm text-mist">Open original</div>
        )}
      </a>
      <figcaption className="space-y-1 p-3">
        <p className="text-sm leading-snug">{item.title}</p>
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-cyan">
          {item.kind === "video" ? "Video · " : ""}
          {item.license}
        </p>
        <p className="text-xs text-mist">Credit: {item.credit}</p>
      </figcaption>
    </figure>
  );
}

export function MissionMediaSection({ media }: { media: MissionMedia }) {
  return (
    <section className="mt-10">
      <h2 className="font-mono text-[10px] tracking-[0.22em] text-cyan">MISSION MEDIA</h2>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-mist">
        Photos and video stay on the publisher&apos;s servers. StarGlobe only links or embeds them, with the credit and license on each frame.
      </p>

      {media.pressLinks.length ? (
        <div className="mt-4 rounded-2xl border border-cyan/20 p-4">
          <p className="font-mono text-[10px] tracking-[0.18em] text-cyan">MISSION PRESS KIT</p>
          <ul className="mt-2 space-y-1 text-sm">
            {media.pressLinks.map((link) => (
              <li key={link.url}>
                <a className="text-cyan" href={link.url} target="_blank" rel="noreferrer">
                  {link.title}
                </a>
                <span className="text-mist"> · {link.label} on spacex.com. Not copied or rehosted.</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="mt-3 text-sm text-mist">Launch Library did not attach a spacex.com press-kit or mission-page URL for this flight.</p>
      )}

      {media.items.length ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {media.items.map((item) => (
            <Card key={item.id} item={item} />
          ))}
        </div>
      ) : (
        <p className="mt-4 text-sm text-mist">No NASA, DVIDS, or ESA items matched this mission name.</p>
      )}

      {media.dvids.status === "skipped" ? <p className="mt-3 text-sm text-mist">{media.dvids.detail}</p> : null}
      {media.dvids.status === "error" ? <p className="mt-3 text-sm text-flare">{media.dvids.detail}</p> : null}
      {media.esa.status === "error" ? <p className="mt-3 text-sm text-flare">{media.esa.detail}</p> : null}

      <div className="mt-6 rounded-2xl border border-white/10 p-4">
        <p className="font-mono text-[10px] tracking-[0.18em] text-mist">SPACEX FLICKR</p>
        {media.flickrEnabled ? (
          media.flickr.length ? (
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {media.flickr.map((item) => (
                <Card key={item.id} item={item} />
              ))}
            </div>
          ) : (
            <p className="mt-2 text-sm text-mist">This flight record has no Flickr URL. Other SpaceX photography is not pulled in.</p>
          )
        ) : (
          <p className="mt-2 text-sm text-white/80">
            SpaceX Flickr embeds are switched off (`SPACEX_FLICKR_ENABLED=false`). They are CC BY-NC (non-commercial) and credited to SpaceX when the flag is on.
          </p>
        )}
      </div>
    </section>
  );
}
