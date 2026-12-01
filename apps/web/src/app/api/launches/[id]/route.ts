import { loadLaunchDetail } from "@starglobe/data/server";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const launch = await loadLaunchDetail(id);
  if (!launch) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(launch);
}
