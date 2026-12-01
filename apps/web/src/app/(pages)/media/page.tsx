import type { Metadata } from "next";
import { getCatalog } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Media",
  description: "Launch photography surfaced by Launch Library 2 and article art from the Spaceflight News API.",
};

export default async function MediaPage() {
  const catalog = await getCatalog();
  const shots = [
    ...catalog.launches
      .filter((launch) => launch.image)
      .slice(0, 36)
      .map((launch) => ({ src: launch.image as string, title: launch.name, credit: "Launch Library 2 / The Space Devs", href: `/launches/${launch.slug}` })),
    ...catalog.news
      .filter((article) => article.image)
      .slice(0, 12)
      .map((article) => ({ src: article.image as string, title: article.title, credit: article.newsSite, href: article.url })),
  ];
  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <p className="font-mono text-[10px] tracking-[0.28em] text-cyan">IMAGERY</p>
      <h1 className="mt-2 text-4xl tracking-tight">Media</h1>
      <p className="mt-2 max-w-2xl text-mist">
        Nothing here is rehosted from SpaceX Flickr. Photos are the URLs Launch Library and the news API already publish. Open a frame for the credit and the original page.
      </p>
      <div className="mt-6 columns-1 gap-4 sm:columns-2 lg:columns-3">
        {shots.map((shot) => (
          <a key={shot.src} href={shot.href} className="mb-4 block break-inside-avoid overflow-hidden rounded-2xl border border-white/10" target={shot.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
            <img src={shot.src} alt={shot.title} className="w-full object-cover" />
            <span className="block p-3 text-sm">
              {shot.title}
              <span className="mt-1 block text-xs text-mist">{shot.credit}</span>
            </span>
          </a>
        ))}
      </div>
    </main>
  );
}
