import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "StarGlobe, live SpaceX launch map";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          backgroundColor: "#03060c",
          color: "white",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ width: 560, height: 630, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div
            style={{
              width: 420,
              height: 420,
              borderRadius: 210,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "#07131c",
              border: "3px solid #7ef0ff",
              position: "relative",
            }}
          >
            <div style={{ position: "absolute", width: 400, height: 2, backgroundColor: "#7ef0ff", top: 209, left: 10, opacity: 0.55 }} />
            <div style={{ position: "absolute", width: 280, height: 2, backgroundColor: "#7ef0ff", top: 120, left: 70, opacity: 0.4 }} />
            <div style={{ position: "absolute", width: 280, height: 2, backgroundColor: "#7ef0ff", top: 298, left: 70, opacity: 0.4 }} />
            <div style={{ position: "absolute", width: 2, height: 400, backgroundColor: "#7ef0ff", left: 209, top: 10, opacity: 0.45 }} />
            <div
              style={{
                position: "absolute",
                width: 180,
                height: 400,
                borderRadius: 90,
                border: "2px solid #7ef0ff",
                left: 120,
                top: 10,
                opacity: 0.35,
              }}
            />
            <div
              style={{
                position: "absolute",
                width: 260,
                height: 120,
                borderTop: "5px solid #ff3348",
                borderRadius: 130,
                top: 168,
                left: 90,
              }}
            />
            <div style={{ position: "absolute", width: 18, height: 18, borderRadius: 9, backgroundColor: "#ff3348", top: 118, left: 268 }} />
            <div style={{ position: "absolute", width: 14, height: 14, borderRadius: 7, backgroundColor: "#7ef0ff", top: 236, left: 112 }} />
            <div style={{ position: "absolute", width: 14, height: 14, borderRadius: 7, backgroundColor: "#7ef0ff", top: 252, left: 292 }} />
          </div>
        </div>
        <div style={{ width: 600, height: 630, display: "flex", flexDirection: "column", justifyContent: "center", paddingRight: 48 }}>
          <div style={{ color: "#7ef0ff", letterSpacing: 6, fontSize: 22 }}>STARGLOBE</div>
          <div style={{ fontSize: 62, lineHeight: 1.05, marginTop: 18 }}>StarGlobe, live SpaceX launch map</div>
          <div style={{ marginTop: 22, fontSize: 26, color: "#93b0c4" }}>Starship in red. Falcon in cyan.</div>
          <div style={{ marginTop: 36, fontSize: 20, color: "#6e8796" }}>Unofficial fan project, not affiliated with SpaceX.</div>
        </div>
      </div>
    ),
    { ...size },
  );
}
