import { buildLaunchIcs, type LaunchSummary } from "@starglobe/data";
import { getCatalog, getLaunchDetail } from "@/lib/catalog";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let launch: LaunchSummary | null = await getLaunchDetail(id).catch(() => null);
  if (!launch) {
    const catalog = await getCatalog();
    launch = catalog.launches.find((l) => l.slug === id || l.id === id) ?? null;
  }
  if (!launch) return new Response("Launch not found", { status: 404 });
  const body = buildLaunchIcs(launch);
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${launch.slug}.ics"`,
      "Cache-Control": "public, s-maxage=900, stale-while-revalidate=1800",
    },
  });
}
