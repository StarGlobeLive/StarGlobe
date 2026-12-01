import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeDetail, normalizeLaunch } from "../src/normalize";
import { isIntegratedStarship, scoreboard, toStarshipFlight, type StarshipRegistry } from "../src/starship-registry";

const here = path.dirname(fileURLToPath(import.meta.url));
const rawDir = process.env.STARGLOBE_STARSHIP_RAW || "/tmp/sg-probe/starship";
const out = path.join(here, "../snapshot/starship-registry.json");

const flights = fs
  .readdirSync(rawDir)
  .filter((name) => name.endsWith(".json"))
  .map((name) => JSON.parse(fs.readFileSync(path.join(rawDir, name), "utf8")) as unknown)
  .map((raw) => {
    const summary = normalizeLaunch(raw);
    if (!summary || !isIntegratedStarship(summary)) return null;
    return toStarshipFlight(normalizeDetail(raw, summary));
  })
  .filter((flight): flight is NonNullable<typeof flight> => Boolean(flight))
  .sort((a, b) => a.flightNumber - b.flightNumber);

const registry: StarshipRegistry = {
  fetchedAt: new Date().toISOString(),
  source: "snapshot",
  flights,
  scoreboard: scoreboard(flights),
};

fs.writeFileSync(out, JSON.stringify(registry));
console.log(
  `registry flights ${flights.map((flight) => flight.flightNumber).join(",")} bytes ${fs.statSync(out).size}`,
);
for (const flight of flights) {
  console.log(
    `#${flight.flightNumber} ${flight.boosterSerial ?? "?"} / ${flight.shipSerial ?? "?"} ${flight.boosterRecovery.kind}/${flight.shipReentry.kind} pts ${flight.track.length} countries ${flight.overflown.length} apogee ${flight.orbit.apogeeKm} alt ${flight.orbit.statedAltitudeKm}`,
  );
}
