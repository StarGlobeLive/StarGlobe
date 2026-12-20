import assert from "node:assert/strict";
import test from "node:test";
import { formatLiveClock, isOrbitalStarship, liveMilestoneAt, liveMilestones, livePhaseAt, orbitalMissionProgress, pickLiveLaunch, pickMissionControlLaunch, simRate } from "../src/live";
import { normalizeLaunch, slimLaunch } from "../src/normalize";
import { replayKind, replayProfileFor } from "../src/replay";
import type { LaunchSummary } from "../src/types";

function launch(partial: Partial<LaunchSummary>): LaunchSummary {
  return {
    id: partial.id ?? "1",
    slug: "test",
    name: partial.name ?? "Falcon 9",
    missionName: "Test",
    missionDescription: partial.missionDescription ?? null,
    missionType: null,
    orbit: null,
    orbitAbbrev: "LEO",
    status: partial.status ?? { id: 1, name: "Go", abbrev: "Go" },
    net: partial.net ?? "2026-12-02T20:30:00Z",
    netPrecision: partial.netPrecision ?? "MIN",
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

const NET = Date.parse("2026-12-02T20:30:00Z");

test("live window picks only precise launches between T-60 s and T+10 min", () => {
  const a = launch({ id: "a" });
  const day = launch({ id: "d", netPrecision: "DAY" });
  assert.equal(pickLiveLaunch([a, day], NET - 61_000), null);
  assert.equal(pickLiveLaunch([day, a], NET - 59_000)?.id, "a");
  assert.equal(pickLiveLaunch([a], NET + 599_000)?.id, "a");
  assert.equal(pickLiveLaunch([a], NET + 601_000), null);
  assert.equal(pickLiveLaunch([a], NET, new Set(["a"])), null);
});

test("milestones run terminal count to orbit in order", () => {
  const profile = replayProfileFor(launch({}));
  const ids = liveMilestones(profile).map((item) => item.id);
  assert.deepEqual(ids.slice(0, 3), ["terminal", "ignition", "liftoff"]);
  assert.ok(ids.includes("sep") && ids.includes("landing") && ids.at(-1) === "orbit");
  assert.equal(liveMilestoneAt(profile, -30)?.id, "terminal");
  assert.equal(liveMilestoneAt(profile, 1)?.id, "liftoff");
  const starship = replayProfileFor(launch({ name: "Starship | Flight 12", vehicle: { configId: 2, name: "Starship", fullName: "Starship", family: "starship", variant: null } }));
  assert.ok(liveMilestones(starship).some((item) => item.banner));
});

test("sim pace is real time to T+15 then finishes a flight in about a minute", () => {
  assert.equal(simRate(-5), 1);
  assert.equal(simRate(10), 1);
  let t = -12;
  let real = 0;
  while (t < 560 && real < 200) {
    t += simRate(t, 560) * 0.05;
    real += 0.05;
  }
  assert.ok(real > 40 && real < 65, `took ${real}s`);
  t = -12; real = 0;
  while (t < 860 && real < 200) { t += simRate(t, 860) * 0.05; real += 0.05; }
  assert.ok(real > 40 && real < 70, `starship took ${real}s`);
});

test("live clock formats both sides of T-0", () => {
  assert.equal(formatLiveClock(-12), "T-00:00:12");
  assert.equal(formatLiveClock(-0.4), "T-00:00:01");
  assert.equal(formatLiveClock(155.7), "T+00:02:35");
});

test("3-phase Mission Control detects prelaunch, ascent, and orbital Starship phases", () => {
  const f16 = {
    id: "f16",
    slug: "starship-flight-16",
    name: "Starship | Starlink Group 31-3 (Starship Flight 16)",
    missionName: "Starlink Group 31-3",
    missionDescription: "Double catch attempt for both stages.",
    missionType: "Communications",
    orbit: "Low Earth Orbit",
    orbitAbbrev: "LEO",
    status: { id: 1, name: "Go for Launch", abbrev: "Go" },
    net: "2026-12-20T21:01:29Z",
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
    vehicle: { configId: 1, name: "Starship", fullName: "Starship", family: "starship" as const, variant: null },
    pad: { id: 1, name: "Pad 2", locationName: "Starbase", countryCode: "USA", latitude: 25.997, longitude: -97.156, description: "Long pad description", mapImage: "https://x/m.png", wikiUrl: "https://x/w", infoUrl: "https://x/i", totalLaunchCount: 10 },
    prototype: false,
    dragon: false,
  };
  const t0 = Date.parse(f16.net);
  assert.equal(isOrbitalStarship(f16), true);
  assert.equal(replayKind(f16), "starship-double-catch");
  assert.equal(livePhaseAt(f16, t0 - 2 * 3600_000), "prelaunch");
  assert.equal(livePhaseAt(f16, t0 + 120_000), "ascent");
  assert.equal(livePhaseAt(f16, t0 + 3 * 3600_000), "orbital");
  assert.equal(livePhaseAt(f16, t0 - 4 * 3600_000), null);
  // TBC stands down Mission Control after a scrub
  assert.equal(livePhaseAt({ ...f16, status: { id: 8, name: "To Be Confirmed", abbrev: "TBC" } }, t0 - 600_000), null);
  const mc = pickMissionControlLaunch([f16], t0 - 1800_000);
  assert.equal(mc?.phase, "prelaunch");
  const orb = orbitalMissionProgress(5 * 3600);
  assert.ok(orb.orbitNumber >= 3 && orb.orbitNumber <= 5);
  assert.ok(orb.progressPct > 0 && orb.progressPct < 100);

  const slim = slimLaunch(f16);
  assert.equal(slim.missionDescription, null);
  assert.equal(slim.pad.description, null);
  assert.equal(slim.pad.mapImage, null);
});

test("normalizeLaunch reconciles Starship Flight 2 Partial Failure to Failure", () => {
  const norm = normalizeLaunch({
    id: "f2",
    slug: "starship-integrated-flight-test-2",
    name: "Starship | Integrated Flight Test 2",
    net: "2023-11-18T13:02:50Z",
    status: { id: 7, name: "Launch was a Partial Failure", abbrev: "Partial Failure" },
    rocket: { configuration: { name: "Starship", full_name: "Starship" } },
    pad: { id: 188, name: "Pad 1", latitude: 25.997, longitude: -97.156 },
  });
  assert.equal(norm?.status.abbrev, "Failure");
  assert.equal(norm?.status.name, "Launch Failure");
});
