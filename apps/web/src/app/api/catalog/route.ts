import { isUpcoming, slimLaunch } from "@starglobe/data";
import { getCatalog } from "@/lib/catalog";

export async function GET(request: Request) {
  const catalog = await getCatalog();
  const scope = new URL(request.url).searchParams.get("scope");
  if (scope === "globe") {
    const cutoff = Date.now() - 30 * 86_400_000;
    const launches = catalog.launches
      .filter((launch) => isUpcoming(launch) || launch.status.abbrev === "In Flight" || Date.parse(launch.net) > cutoff)
      .slice(0, 160)
      .map((launch) => slimLaunch(launch, true));
    return Response.json(
      { fetchedAt: catalog.fetchedAt, source: catalog.source, launches },
      { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=900" } },
    );
  }
  if (scope === "upcoming") {
    const cutoff = Date.now() - 86_400_000;
    return Response.json({
      fetchedAt: catalog.fetchedAt,
      source: catalog.source,
      launches: catalog.launches.filter((launch) => Date.parse(launch.net) > cutoff).slice(0, 80),
    });
  }
  return Response.json(catalog);
}
