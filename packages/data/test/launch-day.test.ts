import assert from "node:assert/strict";
import test from "node:test";
import { launchDayState, lookAngles, planSighting, rememberNets, sunElevationDeg, type LaunchSummary } from "../src/index";

const base = {
  id: "x", slug: "x", name: "Starship | Flight 16", missionName: null, missionDescription: null, missionType: null, orbit: "Low Earth Orbit", orbitAbbrev: "LEO",
  status: { id: 1, name: "Go for Launch", abbrev: "Go" }, net: "2026-12-20T22:30:00Z", netPrecision: "MIN", windowStart: null, windowEnd: null, probability: null,
  webcastLive: false, image: null, infographic: null, hashtag: null, provider: "SpaceX", customers: [],
  vehicle: { configId: 1, name: "Starship", fullName: "Starship", family: "starship", variant: null },
  pad: { id: 1, name: "Orbital Launch Pad 2", latitude: 25.997, longitude: -97.157, locationName: "Starbase, TX", countryCode: "USA" },
  prototype: false, dragon: false,
} as unknown as LaunchSummary;

test("look angles: overhead point is straight up", () => {
  const look = lookAngles(26, -97, { lat: 26, lon: -97, altKm: 100 });
  assert.ok(look.elevationDeg > 89);
});

test("sun is up at noon over the subsolar longitude", () => {
  assert.ok(sunElevationDeg(0, 0, Date.parse("2026-03-20T12:00:00Z")) > 80);
});

test("planner: Brownsville sees a Starbase launch, Brussels does not", () => {
  const near = planSighting(25.9, -97.5, base);
  assert.equal(near.level, "likely");
  assert.ok(near.best && near.best.elevationDeg > 10);
  const far = planSighting(50.85, 4.35, base);
  assert.equal(far.level, "unlikely");
  assert.equal(far.best, null);
});

test("launch day: GO within 24 h, scrub after a late slip", () => {
  const now = Date.parse("2026-12-20T20:00:00Z");
  assert.equal(launchDayState(base, now)?.kind, "go");
  const memory = rememberNets({ x: { net: base.net } }, [{ ...base, net: "2026-12-21T22:30:00Z" }], now);
  assert.equal(launchDayState({ ...base, net: "2026-12-21T22:30:00Z" }, now + 60_000, memory.x)?.kind, "scrub");
  assert.equal(launchDayState(base, Date.parse("2026-12-10T00:00:00Z")), null);
});
