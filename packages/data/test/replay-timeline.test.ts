import assert from "node:assert/strict";
import test from "node:test";
import { autoCameraShot, clampScrub, plasmaIntensity, replayProfileFor, replayTimelineChips, shotLabel } from "../src/index";
import type { LaunchSummary } from "../src/types";

function launch(name: string): LaunchSummary {
  return { name, missionDescription: null, vehicle: { family: "starship" } } as unknown as LaunchSummary;
}

const flight16 = launch("Starship | Starlink Group 31-3 (Starship Flight 16)");
const profile16 = replayProfileFor({ ...flight16, replayHint: { boosterReturn: "catch", shipEnd: "catch", endSec: 860, shipEndLabel: "Ship caught" } } as never);

test("shot follows the flight and stays on the pad until liftoff is confirmed", () => {
  const p = replayProfileFor(flight16);
  assert.equal(autoCameraShot(p, -30, true), "pad");
  assert.equal(autoCameraShot(p, 40, false), "pad");
  assert.equal(autoCameraShot(p, 40, true), "chase");
  assert.equal(autoCameraShot(p, p.separationSec, true), "staging");
  assert.equal(autoCameraShot(p, p.separationSec + 40, true), "boostback");
  assert.equal(autoCameraShot(p, p.boosterEndSec - 10, true), "catch");
  const reentry = p.events.find((e) => e.id === "reentry")!.tSec;
  assert.equal(autoCameraShot(p, reentry - 20, true), "coast");
  assert.equal(autoCameraShot(p, reentry + 10, true), "reentry");
  const flip = p.events.find((e) => e.id === "flip")!.tSec;
  assert.equal(autoCameraShot(p, flip + 5, true), "belly");
  assert.equal(autoCameraShot(p, p.durationSec - 5, true), "ship-catch");
});

test("scrubbing to a chip lands on the shot for that moment", () => {
  const p = replayProfileFor(flight16);
  const chips = replayTimelineChips(p, flight16);
  const byId = Object.fromEntries(chips.map((c) => [c.id, c]));
  assert.ok(byId.liftoff && byId["hot-staging"] && byId.reentry);
  assert.equal(autoCameraShot(p, byId.liftoff!.tSec, true), "chase");
  assert.equal(autoCameraShot(p, byId.reentry!.tSec + 1, true), "reentry");
  assert.equal(shotLabel(p, "catch"), p.boosterReturn === "catch" ? "BOOSTER CATCH" : "BOOSTER SPLASHDOWN");
});

test("published SpaceX times are used when the hub has them, otherwise marked estimated", () => {
  const f15 = launch("Starship | Starship Flight 15");
  const chips15 = replayTimelineChips(replayProfileFor(f15), f15);
  const hot = chips15.find((c) => c.id === "hot-staging");
  assert.ok(hot && hot.met === "00:02:21" && !hot.estimated);
  const chips16 = replayTimelineChips(replayProfileFor(flight16), flight16);
  assert.ok(chips16.length >= 6);
  assert.ok(chips16.every((c) => c.estimated && c.met === null));
  for (let i = 1; i < chips16.length; i += 1) assert.ok(chips16[i]!.tSec >= chips16[i - 1]!.tSec);
});

test("live scrub cannot go past the current live time", () => {
  const p = replayProfileFor(flight16);
  assert.equal(clampScrub(p, 500, 120), 120);
  assert.equal(clampScrub(p, -5), 0);
  assert.equal(clampScrub(p, 5000), p.durationSec);
});

test("plasma rises after re-entry, peaks, and is gone by the flip", () => {
  const p = replayProfileFor(flight16);
  const start = p.events.find((e) => e.id === "reentry")!.tSec;
  const flip = p.events.find((e) => e.id === "flip")!.tSec;
  assert.equal(plasmaIntensity(p, start - 1), 0);
  assert.ok(plasmaIntensity(p, start + (flip - start) * 0.5) > 0.9);
  assert.equal(plasmaIntensity(p, flip), 0);
  assert.equal(plasmaIntensity(p, flip + 10), 0);
});
