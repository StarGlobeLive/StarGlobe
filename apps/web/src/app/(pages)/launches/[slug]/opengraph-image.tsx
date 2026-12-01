import { formatWhen, missionShortName, vehicleHue } from "@starglobe/data";
import { ImageResponse } from "next/og";
import { getLaunchDetail } from "@/lib/catalog";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "StarGlobe launch card";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const launch = await getLaunchDetail(slug);
  const title = launch ? missionShortName(launch.name) : "Launch";
  const red = launch ? vehicleHue(launch.vehicle.family) === "red" : false;
  const accent = red ? "#ff3348" : "#7ef0ff";
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#03060c",
          color: "white",
          padding: 64,
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", color: accent, letterSpacing: 6, fontSize: 22 }}>
          <span>STARGLOBE</span>
          <span>{launch?.status.abbrev ?? ""}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 68, lineHeight: 1.05, color: red ? "#ff3348" : "white" }}>{title}</div>
          <div style={{ marginTop: 18, fontSize: 28, color: "#9fb6c6" }}>
            {launch ? `${launch.vehicle.fullName} · ${launch.pad.name}` : "SpaceX launch"}
          </div>
          <div style={{ marginTop: 8, fontSize: 28, color: accent }}>{launch ? formatWhen(launch) : ""}</div>
        </div>
        <div style={{ fontSize: 20, color: "#6e8796" }}>Unofficial fan project. Not affiliated with SpaceX.</div>
      </div>
    ),
    { ...size },
  );
}
