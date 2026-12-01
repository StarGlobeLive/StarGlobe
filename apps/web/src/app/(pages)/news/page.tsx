import type { Metadata } from "next";
import { getCatalog } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "News",
  description: "SpaceX headlines from the Spaceflight News API, linked out to the original publishers.",
};

export default async function NewsPage() {
  const catalog = await getCatalog();
  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <p className="font-mono text-[10px] tracking-[0.28em] text-cyan">WIRE</p>
      <h1 className="mt-2 text-4xl tracking-tight">News</h1>
      <p className="mt-2 max-w-2xl text-mist">Stories stay on the publisher's site. StarGlobe only lists the headline, a short summary, and the source.</p>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {catalog.news.map((article) => (
          <a key={article.id} href={article.url} target="_blank" rel="noreferrer" className="overflow-hidden rounded-3xl border border-white/10 bg-white/[0.02]">
            {article.image ? <img src={article.image} alt="" className="h-40 w-full object-cover" /> : null}
            <div className="p-4">
              <p className="font-mono text-[10px] tracking-[0.16em] text-cyan">
                {article.newsSite} · {article.publishedAt.slice(0, 10)}
              </p>
              <h2 className="mt-2 text-lg leading-snug">{article.title}</h2>
              <p className="mt-2 line-clamp-3 text-sm text-mist">{article.summary}</p>
            </div>
          </a>
        ))}
      </div>
    </main>
  );
}
