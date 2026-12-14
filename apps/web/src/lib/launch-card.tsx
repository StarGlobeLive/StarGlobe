import { formatWhen, missionShortName, pickNextLaunch, tMinusLabel, vehicleHue, X_HANDLE, type LaunchSummary } from "@starglobe/data";
import { cacheLife } from "next/cache";
import { getCatalog, getLaunchDetail } from "@/lib/catalog";

export interface LaunchCardData {
  title: string;
  rocket: string;
  pad: string;
  when: string;
  tminus: string;
  status: string;
  red: boolean;
  generatedAt: string;
}

function toCard(launch: LaunchSummary | null, now: number): LaunchCardData | null {
  if (!launch) return null;
  return {
    title: missionShortName(launch.name),
    rocket: launch.vehicle.fullName || launch.vehicle.name,
    pad: [launch.pad.name, launch.pad.locationName].filter(Boolean).join(" · "),
    when: formatWhen(launch),
    tminus: tMinusLabel(launch.net, now),
    status: launch.status.abbrev,
    red: vehicleHue(launch.vehicle.family) === "red",
    generatedAt: new Date(now).toISOString(),
  };
}

/** Card data with the T-minus frozen at generation; refreshed with the catalog (about every 15 min). */
export async function getLaunchCard(slug: string): Promise<LaunchCardData | null> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 60 * 60 * 6 });
  const launch = await getLaunchDetail(slug);
  return toCard(launch, Date.now());
}

export async function getNextLaunchCard(): Promise<(LaunchCardData & { slug: string }) | null> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 60 * 60 * 6 });
  const catalog = await getCatalog();
  const next = pickNextLaunch(catalog.launches);
  const data = toCard(next, Date.now());
  return data && next ? { ...data, slug: next.slug } : null;
}

export const OG_SIZE = { width: 1200, height: 630 };

/** The shareable countdown card (Satori JSX: flexbox only). */
export function LaunchCardImage({ card, kicker }: { card: LaunchCardData | null; kicker: string }) {
  const accent = card?.red ? "#ff3348" : "#7ef0ff";
  const finished = card ? card.tminus.startsWith("T+") : false;
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "linear-gradient(135deg, #03060c 0%, #07131c 60%, #0b1d2a 100%)", color: "white", padding: 60, fontFamily: "sans-serif" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 24, letterSpacing: 6 }}>
        <div style={{ display: "flex", alignItems: "center", color: "#7ef0ff" }}>
          <div style={{ width: 34, height: 34, borderRadius: 17, border: "3px solid #7ef0ff", marginRight: 16, display: "flex" }} />
          STARGLOBE
        </div>
        <div style={{ display: "flex", color: accent }}>{kicker}</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", fontSize: 66, lineHeight: 1.05, color: card?.red ? "#ffc78a" : "white" }}>{card?.title ?? "Next launch"}</div>
        <div style={{ display: "flex", marginTop: 16, fontSize: 30, color: "#9fb6c6" }}>{card ? card.rocket : "SpaceX"}</div>
        <div style={{ display: "flex", marginTop: 6, fontSize: 26, color: "#9fb6c6" }}>{card?.pad ?? ""}</div>
        <div style={{ display: "flex", alignItems: "flex-end", marginTop: 28 }}>
          <div style={{ display: "flex", fontSize: 84, fontFamily: "monospace", color: accent, letterSpacing: 2 }}>{card ? (finished ? card.status : card.tminus) : ""}</div>
        </div>
        <div style={{ display: "flex", marginTop: 6, fontSize: 24, color: "#dbeaf3" }}>{card ? "NET " + card.when : ""}</div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 22, color: "#6e8796" }}>
        <div style={{ display: "flex" }}>{card && !finished ? "Countdown as of " + card.generatedAt.slice(0, 16).replace("T", " ") + " UTC · " : ""}star-globe.vercel.app</div>
        <div style={{ display: "flex", color: "#7ef0ff" }}>{X_HANDLE}</div>
      </div>
    </div>
  );
}
