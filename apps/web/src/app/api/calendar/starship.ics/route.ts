import { buildStarshipCalendarIcs, isUpcoming } from "@starglobe/data";
import { getCatalog } from "@/lib/catalog";

export async function GET() {
  const catalog = await getCatalog();
  const upcoming = catalog.launches
    .filter((l) => l.vehicle.family === "starship" && (isUpcoming(l) || l.status.abbrev === "In Flight"))
    .sort((a, b) => Date.parse(a.net) - Date.parse(b.net));
  const body = buildStarshipCalendarIcs(upcoming);
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="starglobe-starship.ics"',
      "Cache-Control": "public, s-maxage=900, stale-while-revalidate=1800",
    },
  });
}
