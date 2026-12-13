import assert from "node:assert/strict";
import { test } from "node:test";
import { approximateTrajectory, flightLog, flightLogLaunch, hardware, replayProfileFor, rocketCompareSvg, rockets, starshipHub } from "../src/index";

test("flight log covers every hub flight in order", () => {
  assert.equal(flightLog.length, starshipHub.flights.length);
  flightLog.forEach((entry, index) => {
    assert.equal(entry.flightNumber, index + 1);
    const hub = starshipHub.flights[index]!;
    assert.equal(entry.date.slice(0, 10), hub.net.slice(0, 10));
    assert.equal(entry.booster.replace(/-\d$/, ""), (hub.booster ?? "").replace("Booster ", "B"));
    assert.equal(entry.ship, hub.ship);
  });
});

test("replays end where the flight ended", () => {
  for (const entry of flightLog) {
    const launch = flightLogLaunch(entry);
    const profile = replayProfileFor(launch);
    const points = approximateTrajectory(launch).points;
    assert.ok(points.length > 5);
    assert.ok(Math.abs(points[points.length - 1]!.tSec - profile.durationSec) < 2, "flight " + entry.flightNumber);
    if (entry.replay.landing) {
      const end = points[points.length - 1]!;
      assert.ok(Math.abs(end.lat - entry.replay.landing.lat) < 0.5 && Math.abs(end.lon - entry.replay.landing.lon) < 0.5);
    }
  }
});

test("hardware ids are unique and flights exist", () => {
  const ids = new Set(hardware.map((item) => item.id));
  assert.equal(ids.size, hardware.length);
  for (const item of hardware) for (const n of item.flights) assert.ok(flightLog.some((entry) => entry.flightNumber === n));
});

test("size comparison svg draws every rocket", () => {
  const svg = rocketCompareSvg();
  for (const rocket of rockets) assert.ok(svg.includes(Math.round(rocket.heightM) + " m"));
});
