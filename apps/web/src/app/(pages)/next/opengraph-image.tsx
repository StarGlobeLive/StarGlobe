import { ImageResponse } from "next/og";
import { getNextLaunchCard, LaunchCardImage, OG_SIZE } from "@/lib/launch-card";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "StarGlobe next launch countdown card";

export default async function Image() {
  const card = await getNextLaunchCard();
  return new ImageResponse(<LaunchCardImage card={card} kicker="NEXT LAUNCH" />, { ...size });
}
