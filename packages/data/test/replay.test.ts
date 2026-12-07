import assert from "node:assert/strict";
import test from "node:test";
import { formatReplayClock, replayProfileFor, sampleReplay } from "../src/replay";
import type { LaunchSummary } from "../src/types";

function launch(partial: Partial<LaunchSummary>): LaunchSummary {
  return {
    id: "1",
    slug: "test",
    name: partial.name ?? "Falcon 9",
    missionName: "Test",
    missionDescription: partial.missionDescription ?? null,
    missionType: null,
    orbit: null,
    orbitAbbrev: "LEO",
    status: partial.status ?? { id: 1, name: "Go", abbrev: "Go" },
    net: "2026-12-02T20:30:00Z",
    netPrecision: "MIN",
    windowStart: null,
    windowEnd: null,
    probability: null,
    webcastLive: false,
    image: null,
    infographic: null,
    hashtag: null,
    provider: "SpaceX",
    customers: [],
    vehicle: partial.vehicle ?? { configId: 1, name: "Falcon 9", fullName: "Falcon 9", family: "falcon-9", variant: null },
    pad: {
      id: 1,
      name: "SLC-40",
      locationName: "Cape Canaveral",
      countryCode: "US",
      latitude: 28.5,
      longitude: -80.5,
      description: null,
      mapImage: null,
      wikiUrl: null,
      infoUrl: null,
      totalLaunchCount: 1,
    },
    prototype: false,
    dragon: false,
  };
}

test("Falcon droneship profile includes MECO, separation, burns, legs, and touchdown", () => {
  const profile = replayProfileFor(launch({ name: "Falcon 9 Block 5 | Starlink" }));
  const ids = profile.events.map((event) => event.id);
  for (const id of ["liftoff", "max-q", "meco", "sep", "ses", "boostback", "entry", "landing-burn", "legs", "touchdown", "seco"]) {
    assert.ok(ids.includes(id), id);
  }
  assert.equal(profile.boosterReturn, "ship");
  const meco = sampleReplay(profile, 155);
  assert.ok(meco.altKm > 60 && meco.speedKmh > 7000);
  const mid = sampleReplay(profile, 100);
  assert.ok(mid.altKm > sampleReplay(profile, 30).altKm);
  assert.equal(sampleReplay(profile, 0).speedMs, 0);
});

test("RTLS, Heavy, and Starship catch pick their own callouts", () => {
  assert.equal(replayProfileFor(launch({ missionDescription: "Return to launch site" })).id, "falcon-9-rtls");
  const heavy = replayProfileFor(
    launch({ vehicle: { configId: 1, name: "FH", fullName: "Falcon Heavy", family: "falcon-heavy", variant: null } }),
  );
  assert.match(heavy.events.find((event) => event.id === "touchdown")?.callout ?? "", /pad/i);
  const starship = replayProfileFor(
    launch({
      name: "Starship | Flight 6",
      vehicle: { configId: 1, name: "Starship", fullName: "Starship", family: "starship", variant: null },
    }),
  );
  assert.equal(starship.accent, "red");
  assert.ok(starship.events.some((event) => event.id === "hot-staging"));
  assert.ok(starship.events.some((event) => event.id === "catch"));
  assert.ok(starship.events.some((event) => /plasma/i.test(event.callout)));
  assert.equal(formatReplayClock(65), "T+00:01:05");
});
