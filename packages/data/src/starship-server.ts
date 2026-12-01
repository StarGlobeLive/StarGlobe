import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import "server-only";
import { normalizeDetail } from "./normalize";
import { starshipRegistrySnapshot } from "./registry";
import { isIntegratedStarship, scoreboard, toStarshipFlight, type StarshipFlightRecord, type StarshipRegistry } from "./starship-registry";

const TTL_MS = 15 * 60 * 1000;
const cacheFile = path.join(process.env.STARGLOBE_CACHE_DIR || path.join(os.tmpdir(), "starglobe"), "starship-registry.json");

function readCache(): StarshipRegistry | null {
  try {
    const stat = fs.statSync(cacheFile);
    if (Date.now() - stat.mtimeMs > TTL_MS) return null;
    const parsed = JSON.parse(fs.readFileSync(cacheFile, "utf8")) as StarshipRegistry;
    return parsed.flights?.length ? parsed : null;
  } catch {
    return null;
  }
}

async function fetchMissing(ids: string[]): Promise<StarshipFlightRecord[]> {
  const flights: StarshipFlightRecord[] = [];
  for (const id of ids) {
    const response = await fetch(`https://ll.thespacedevs.com/2.3.0/launches/${id}/`, {
      headers: { accept: "application/json", "user-agent": "StarGlobe/0.1 (starship registry cache)" },
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    } as RequestInit);
    if (response.status === 429) throw new Error("Launch Library rate limit");
    if (!response.ok) continue;
    const raw = (await response.json()) as unknown;
    const summary = (await import("./normalize")).normalizeLaunch(raw);
    if (!summary) continue;
    const flight = toStarshipFlight(normalizeDetail(raw, summary));
    if (flight) flights.push(flight);
  }
  return flights;
}

export async function loadStarshipRegistry(): Promise<StarshipRegistry> {
  const cached = readCache();
  if (cached) return cached;

  const snapshot = starshipRegistrySnapshot;
  let flights = snapshot.flights.slice();
  let source: StarshipRegistry["source"] = "snapshot";
  try {
    const { loadCatalog } = await import("./server");
    const catalog = await loadCatalog();
    const wanted = catalog.launches.filter(isIntegratedStarship);
    const have = new Set(flights.map((flight) => flight.id));
    const missing = wanted.filter((launch) => !have.has(launch.id)).map((launch) => launch.id);
    if (missing.length) {
      const extra = await fetchMissing(missing);
      if (extra.length) {
        flights = [...flights, ...extra];
        source = "live";
      }
    }
  } catch (error) {
    console.error("[starglobe] starship registry refresh failed, using snapshot", error);
  }

  flights.sort((a, b) => a.flightNumber - b.flightNumber);
  const registry: StarshipRegistry = {
    fetchedAt: snapshot.fetchedAt,
    source,
    flights,
    scoreboard: scoreboard(flights),
  };
  try {
    fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
    fs.writeFileSync(cacheFile, JSON.stringify(registry));
  } catch {
    /* best-effort */
  }
  return registry;
}
