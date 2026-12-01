import { getCatalog } from "@/lib/catalog";

export async function GET(request: Request) {
  const catalog = await getCatalog();
  const scope = new URL(request.url).searchParams.get("scope");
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
