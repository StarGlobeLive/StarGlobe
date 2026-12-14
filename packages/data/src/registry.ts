import snapshot from "../snapshot/starship-registry.json";
import { reconcileStarshipStatus } from "./flight-log";
import { scoreboard, type StarshipRegistry } from "./starship-registry";

const raw = snapshot as StarshipRegistry;
const flights = raw.flights.map((flight) => ({ ...flight, status: reconcileStarshipStatus(flight.flightNumber, flight.status) }));

/** Launch Library snapshot of flown integrated Starship flights (outcomes reconciled with the flight log). */
export const starshipRegistrySnapshot: StarshipRegistry = { ...raw, flights, scoreboard: scoreboard(flights) };
