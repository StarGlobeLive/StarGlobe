import assert from "node:assert/strict";
import test from "node:test";
import { classifyRecovery, integratedFlightNumber, statedOrbit } from "../src/starship-registry";

test("integrated flight numbers come from the Launch Library name", () => {
  assert.equal(integratedFlightNumber("Starship | Integrated Flight Test", "Maiden flight"), 1);
  assert.equal(integratedFlightNumber("Starship | Integrated Flight Test 2", null), 2);
  assert.equal(integratedFlightNumber("Starship | Flight 11", null), 11);
  assert.equal(integratedFlightNumber("Starship | Starlink Group 31-2 (Starship Flight 15)", null), 15);
  assert.equal(integratedFlightNumber("Starship SN8 | 12.5 km Flight", null), null);
});

test("recovery words follow the landing sentence", () => {
  assert.equal(classifyRecovery("The booster was successfully caught by the launch pad tower.", true).kind, "catch");
  assert.equal(classifyRecovery("Booster 11 made a soft splashdown in the Gulf of Mexico.", true).kind, "splashdown");
  assert.equal(classifyRecovery("No landing attempt, launch failure.", null).kind, "lost");
  assert.equal(classifyRecovery("The booster has successfully returned to the launch site at Starbase.", true).kind, "returned");
});

test("orbit numbers are read only when the record states them", () => {
  const orbit = statedOrbit("the vehicle reached an apogee of ~39km before tumbling", "Suborbital", "Sub");
  assert.equal(orbit.apogeeKm, 39);
  assert.equal(orbit.perigeeKm, null);
  assert.equal(orbit.inclinationDeg, null);
  const altitude = statedOrbit("fly at an altitude approximately 275 km above Earth", "Low Earth Orbit", "LEO");
  assert.equal(altitude.statedAltitudeKm, 275);
});
