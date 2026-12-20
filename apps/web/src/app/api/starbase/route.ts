import { currentReadiness, isUpcoming, livePhaseAt, readinessPercent } from "@starglobe/data";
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

export async function GET() {
  const [catalog, weather] = await Promise.all([
    getCatalog().catch(() => null),
    fetchBocaChicaWeather(),
  ]);

  const starship =
    catalog?.launches
      .filter((l) => l.vehicle.family === "starship" && (isUpcoming(l) || l.status.abbrev === "In Flight"))
      .sort((a, b) => Date.parse(a.net) - Date.parse(b.net))[0] ?? null;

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
          }
        : null,
      webcasts,
      fallbackStreams: [
        { label: "SpaceX on X", url: "https://x.com/SpaceX" },
        { label: "SpaceX Flight 16", url: "https://www.spacex.com/launches/starship-flight-16" },
        { label: "NASASpaceflight", url: "https://www.youtube.com/@NASASpaceflight/streams" },
      ],
      weather,
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=900, stale-while-revalidate=1800",
      },
    },
  );
}
