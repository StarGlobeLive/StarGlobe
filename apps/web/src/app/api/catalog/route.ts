import { loadCatalog } from "@starglobe/data/server";

export async function GET(request: Request) {
  const catalog = await loadCatalog();
  const scope = new URL(request.url).searchParams.get("scope");
  if (scope === "upcoming") {
    return Response.json({
      fetchedAt: catalog.fetchedAt,
      source: catalog.source,
      launches: catalog.launches.filter((launch) => Date.parse(launch.net) > Date.now() - 86400000).slice(0, 80),
    });
  }
  return Response.json(catalog);
}
