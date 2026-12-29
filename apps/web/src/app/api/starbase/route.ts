import { currentReadiness, isUpcoming, livePhaseAt, readinessPercent } from "@starglobe/data";
import { normalizeLaunch, type LaunchSummary } from "@starglobe/data";
import { getCatalog, getLaunchDetail } from "@/lib/catalog";

const OPEN_METEO_URL =
  "https://api.open-meteo.com/v1/forecast?latitude=25.9972&longitude=-97.1561&current=temperature_2m,precipitation_probability,cloud_cover,wind_speed_10m,wind_gusts_10m,weather_code&wind_speed_unit=kmh&timezone=America%2FChicago";

interface StarbaseWeather {
  tempC: number | null;
  windKmh: number | null;
  gustsKmh: number | null;
  rainPct: number | null;
  cloudPct: number | null;
  code: number | null;
  summary: string;
  observedAt: string | null;
}

function weatherSummary(code: number | null, rainPct: number | null, cloudPct: number | null): string {
  if (code !== null) {
    if (code >= 95) return "Thunderstorms";
    if (code >= 80) return "Rain showers";
    if (code >= 61) return "Rain";
    if (code >= 51) return "Drizzle";
    if (code >= 45) return "Fog";
    if (code === 3) return "Overcast";
    if (code === 2) return "Partly cloudy";
    if (code === 1) return "Mostly clear";
    if (code === 0) return "Clear";
  }
  if ((rainPct ?? 0) >= 40) return "Rain possible";
  if ((cloudPct ?? 0) >= 75) return "Cloudy";
  return "Conditions nominal";
}

async function fetchBocaChicaWeather(): Promise<StarbaseWeather | null> {
  try {
    const res = await fetch(OPEN_METEO_URL, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const data = (await res.json()) as { current?: Record<string, unknown> };
    const c = data.current;
    if (!c) return null;
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
    const code = num(c.weather_code);
    const rainPct = num(c.precipitation_probability);
    const cloudPct = num(c.cloud_cover);
    return {
      tempC: num(c.temperature_2m),
      windKmh: num(c.wind_speed_10m),
      gustsKmh: num(c.wind_gusts_10m),
      rainPct,
      cloudPct,
      code,
      summary: weatherSummary(code, rainPct, cloudPct),
      observedAt: typeof c.time === "string" ? c.time : null,
    };
  } catch {
    return null;
  }
}


/**
 * Live status straight from Launch Library 2 for the terminal window. LL2's free tier allows ~15 requests/hour,
 * so this keeps its own 60 s in-memory cache (one upstream call per minute per instance at most) while clients
 * may poll every 15 s. Falls back to the catalog when LL2 is unavailable or rate limited.
 */
const LIVE_TTL_MS = 60_000;
const liveCache = new Map<string, { at: number; launch: LaunchSummary }>();

async function fetchLiveLaunch(id: string): Promise<LaunchSummary | null> {
  const hit = liveCache.get(id);
  if (hit && Date.now() - hit.at < LIVE_TTL_MS) return hit.launch;
  try {
    const res = await fetch(`https://ll.thespacedevs.com/2.2.0/launch/${encodeURIComponent(id)}/?mode=normal`, {
      cache: "no-store",
      headers: { accept: "application/json", "user-agent": "StarGlobe/0.1 (unofficial fan project)" },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return hit?.launch ?? null;
    const launch = normalizeLaunch(await res.json());
    if (!launch) return hit?.launch ?? null;
    liveCache.set(id, { at: Date.now(), launch });
    return launch;
  } catch {
    return hit?.launch ?? null;
  }
}

export async function GET(request: Request) {
  const wantLive = new URL(request.url).searchParams.get("live") === "1";
  const [catalog, weather] = await Promise.all([
    getCatalog().catch(() => null),
    fetchBocaChicaWeather(),
  ]);

  const pickNow = Date.now();
  // The next Starship flight, or one that lifted off in the last 6 h (so a flight that just launched or is on
  // hold past its NET is still reported instead of jumping to the following flight).
  let starship: LaunchSummary | null =
    catalog?.launches
      .filter((l) => l.vehicle.family === "starship" && Date.parse(l.net) >= pickNow - 6 * 3600_000 && (isUpcoming(l) || ["In Flight", "Success", "Failure", "Partial Failure", "Hold"].includes(l.status.abbrev) || Date.parse(l.net) >= pickNow - 6 * 3600_000))
      .sort((a, b) => Date.parse(a.net) - Date.parse(b.net))[0] ?? null;

  let liveFresh = false;
  if (wantLive && starship) {
    const freshLaunch = await fetchLiveLaunch(starship.id);
    if (freshLaunch) {
      starship = { ...starship, net: freshLaunch.net, netPrecision: freshLaunch.netPrecision, status: freshLaunch.status, webcastLive: freshLaunch.webcastLive };
      liveFresh = true;
    }
  }
  const terminal = starship ? Math.abs(pickNow - Date.parse(starship.net)) < 45 * 60_000 : false;

  let webcasts: { url: string; title: string; official: boolean }[] = [];
  if (starship) {
    try {
      const detail = await getLaunchDetail(starship.slug);
      if (detail?.vidUrls?.length) {
        webcasts = detail.vidUrls.slice(0, 4).map((w) => ({
          url: w.url,
          title: w.title,
          official: w.official,
        }));
      }
    } catch {
      // keep fallback links
    }
  }

  const now = Date.now();
  return Response.json(
    {
      fetchedAt: new Date(now).toISOString(),
      readinessPct: readinessPercent(currentReadiness),
      readinessChecked: currentReadiness.checked,
      flightNumber: currentReadiness.flightNumber,
      vehicle: `${currentReadiness.booster} + ${currentReadiness.ship}`,
      launch: starship
        ? {
            id: starship.id,
            slug: starship.slug,
            name: starship.name,
            net: starship.net,
            netPrecision: starship.netPrecision,
            status: starship.status,
            padName: starship.pad.name,
            webcastLive: starship.webcastLive,
            phase: livePhaseAt(starship, now),
            liftoffConfirmed: ["In Flight", "Success", "Failure", "Partial Failure"].includes(starship.status.abbrev),
          }
        : null,
      webcasts,
      fallbackStreams: [
        { label: "SpaceX on X", url: "https://x.com/SpaceX" },
        { label: "SpaceX Flight 16", url: "https://www.spacex.com/launches/starship-flight-16" },
        { label: "NASASpaceflight", url: "https://www.youtube.com/@NASASpaceflight/streams" },
      ],
      weather,
      liveSource: liveFresh ? "ll2-live" : "catalog",
    },
    {
      headers: {
        "Cache-Control": wantLive || terminal ? "public, s-maxage=15, stale-while-revalidate=15" : "public, s-maxage=900, stale-while-revalidate=1800",
      },
    },
  );
}
