import assert from "node:assert/strict";
import test from "node:test";
import { gatedLiveTSec, liveGate, newLiftoffWatch, updateLiftoffWatch, type LiftoffWatch } from "../src/live";
import type { LaunchSummary } from "../src/types";

function launch(net: string, abbrev: string): LaunchSummary {
  return {
    id: "f16",
    slug: "f16",
    name: "Starship | Starship Flight 16",
    missionName: "Flight 16",
    missionDescription: null,
    missionType: null,
    orbit: null,
    orbitAbbrev: "LEO",
    status: { id: 1, name: abbrev, abbrev },
    net,
    netPrecision: "SEC",
    windowStart: null,
    windowEnd: null,
    probability: null,
    webcastLive: false,
    image: null,
    infographic: null,
    hashtag: null,
    provider: "SpaceX",
    customers: [],
    vehicle: { configId: 1, name: "Starship", fullName: "Starship V3", family: "starship", variant: null },
    pad: { id: 1, name: "Pad 2", locationName: "Starbase", countryCode: "USA", latitude: 25.99, longitude: -97.15, description: null, mapImage: null, wikiUrl: null, infoUrl: null, totalLaunchCount: 1 },
    prototype: false,
    dragon: false,
  };
}

const NET = "2026-12-21T21:10:00Z";
const netMs = Date.parse(NET);

test("hold at T-60 s freezes the live clock and never plays liftoff", () => {
  let w: LiftoffWatch = newLiftoffWatch(launch(NET, "Go"));
  const holdAt = netMs - 60_000;
  const held = launch(NET, "Hold");
  w = updateLiftoffWatch(w, held, holdAt);
  assert.equal(liveGate(held, holdAt), "hold");
  // four minutes later, still holding: clock stays at T-60 s, never positive
  const later = holdAt + 4 * 60_000;
  assert.ok(gatedLiveTSec(w, held, later) <= -59.9 && gatedLiveTSec(w, held, later) >= -60.1);
  assert.equal(w.liftoffMs, null);
});

test("NET reached without confirmation waits at T-0 instead of launching", () => {
  let w = newLiftoffWatch(launch(NET, "Go"));
  const go = launch(NET, "Go");
  w = updateLiftoffWatch(w, go, netMs - 30_000);
  w = updateLiftoffWatch(w, go, netMs + 1_000);
  assert.equal(liveGate(go, netMs + 1_000), "awaiting");
  assert.ok(gatedLiveTSec(w, go, netMs + 180_000) < 0);
  assert.equal(w.liftoffMs, null);
});

test("late liftoff after a hold anchors to the corrected NET", () => {
  let w = newLiftoffWatch(launch(NET, "Go"));
  const go = launch(NET, "Go");
  w = updateLiftoffWatch(w, go, netMs + 1_000);
  const actual = "2026-12-21T21:13:57Z";
  const flying = launch(actual, "In Flight");
  const confirmedAt = Date.parse(actual) + 20_000;
  w = updateLiftoffWatch(w, flying, confirmedAt);
  assert.equal(w.liftoffMs, Date.parse(actual));
  assert.ok(Math.abs(gatedLiveTSec(w, flying, confirmedAt) - 20) < 0.01);
});

test("late liftoff after a hold without a corrected NET anchors to confirmation, never ahead", () => {
  let w = newLiftoffWatch(launch(NET, "Go"));
  const go = launch(NET, "Go");
  w = updateLiftoffWatch(w, go, netMs + 1_000);
  const flying = launch(NET, "In Flight");
  const confirmedAt = netMs + 240_000;
  w = updateLiftoffWatch(w, flying, confirmedAt);
  assert.equal(w.liftoffMs, confirmedAt);
  assert.equal(gatedLiveTSec(w, flying, confirmedAt), 0);
});

test("on-time liftoff confirmed within the grace period stays on the NET", () => {
  let w = newLiftoffWatch(launch(NET, "Go"));
  const go = launch(NET, "Go");
  w = updateLiftoffWatch(w, go, netMs - 20_000);
  w = updateLiftoffWatch(w, go, netMs + 5_000);
  const flying = launch(NET, "In Flight");
  w = updateLiftoffWatch(w, flying, netMs + 30_000);
  assert.equal(w.liftoffMs, netMs);
});

test("scrub to TBC stands down and a recycle resumes the countdown", () => {
  let w = newLiftoffWatch(launch(NET, "Go"));
  const tbc = launch(NET, "TBC");
  assert.equal(liveGate(tbc, netMs - 600_000), "scrubbed");
  w = updateLiftoffWatch(w, tbc, netMs - 600_000);
  assert.ok(gatedLiveTSec(w, tbc, netMs + 60_000) < 0);
  const recycled = launch("2026-12-22T21:00:00Z", "Go");
  w = updateLiftoffWatch(w, recycled, netMs);
  assert.equal(liveGate(recycled, netMs), "counting");
  assert.equal(w.heldSinceMs, null);
  assert.ok(gatedLiveTSec(w, recycled, netMs) < -3600);
});
