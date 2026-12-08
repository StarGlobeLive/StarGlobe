import { getSpaceNews } from "@/lib/catalog";

export async function GET() {
  const news = await getSpaceNews();
  return Response.json(news, { headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600" } });
}
