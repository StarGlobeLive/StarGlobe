import "server-only";
import { normalizeDetail, normalizeLaunch } from "./normalize";
import { starshipRegistrySnapshot } from "./registry";
import { isIntegratedStarship, scoreboard, toStarshipFlight, type StarshipFlightRecord, type StarshipRegistry } from "./starship-registry";
import { isRateLimit, RateLimitError } from "./upstream";

async function fetchMissing(ids: string[]): Promise<StarshipFlightRecord[]> {
  const flights: StarshipFlightRecord[] = [];
  for (const id of ids) {
    const url = `https://ll.thespacedevs.com/2.3.0/launches/${id}/`;
    const response = await fetch(url, {
      headers: { accept: "application/json", "user-agent": "StarGlobe/0.1 (starship registry)" },
      signal: AbortSignal.timeout(12_000),
    });
    if (response.status === 429) throw new RateLimitError(url);
    if (!response.ok) continue;
    const raw = (await response.json()) as unknown;
    const summary = normalizeLaunch(raw);
    if (!summary) continue;
    const flight = toStarshipFlight(normalizeDetail(raw, summary));
    if (flight) flights.push(flight);
  }
  return flights;
}

export async function loadStarshipRegistry(): Promise<StarshipRegistry> {
  const snapshot = starshipRegistrySnapshot;
  let flights = snapshot.flights.slice();
  let source: StarshipRegistry["source"] = "snapshot";
  try {
    const { loadCatalog } = await import("./server");
    const catalog = await loadCatalog();
    const missing = catalog.launches
      .filter(isIntegratedStarship)
      .filter((launch) => !flights.some((flight) => flight.id === launch.id))
      .map((launch) => launch.id);
    if (missing.length) {
      const extra = await fetchMissing(missing);
      if (extra.length) {
        flights = [...flights, ...extra];
        source = "live";
      }
    }
  } catch (error) {
    if (isRateLimit(error)) {
      console.warn("[starglobe] Starship registry rate limited. Serving the committed snapshot.");
    } else {
      console.error("[starglobe] starship registry refresh failed, using snapshot", error);
    }
  }

  flights.sort((a, b) => a.flightNumber - b.flightNumber);
  return {
    fetchedAt: source === "live" ? new Date().toISOString() : snapshot.fetchedAt,
    source,
    flights,
    scoreboard: scoreboard(flights),
  };
}
