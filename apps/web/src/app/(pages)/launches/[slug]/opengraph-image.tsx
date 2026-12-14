import { ImageResponse } from "next/og";
import { getLaunchCard, LaunchCardImage, OG_SIZE } from "@/lib/launch-card";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "StarGlobe launch countdown card";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const card = await getLaunchCard(slug);
  return new ImageResponse(<LaunchCardImage card={card} kicker={card?.status === "Go" || !card ? "LAUNCH" : card.status.toUpperCase()} />, { ...size });
}
