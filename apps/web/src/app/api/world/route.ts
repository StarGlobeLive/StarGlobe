import { getWorldLaunches } from "@/lib/catalog";

export async function GET() {
  const world = await getWorldLaunches();
  return Response.json(world, { headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600" } });
}
