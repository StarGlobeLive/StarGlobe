import { loadStarshipRegistry } from "@starglobe/data/server";

export async function GET() {
  const registry = await loadStarshipRegistry();
  return Response.json(registry);
}
