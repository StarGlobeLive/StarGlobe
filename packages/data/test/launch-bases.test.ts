import assert from "node:assert/strict";
import test from "node:test";
import { LAUNCH_BASES, basesByRegion, findBase } from "../src/launch-bases";

test("launch bases dataset is complete and well-formed", () => {
  assert.ok(LAUNCH_BASES.length >= 32, `only ${LAUNCH_BASES.length} bases`);
  const ids = new Set(LAUNCH_BASES.map((base) => base.id));
  assert.equal(ids.size, LAUNCH_BASES.length);
  for (const base of LAUNCH_BASES) {
    assert.ok(base.lat >= -90 && base.lat <= 90 && base.lon >= -180 && base.lon <= 180, base.id);
    assert.ok(base.name && base.entities && base.launchesPerYear && base.vehicles && base.notes, base.id);
    assert.ok(base.founded && base.firstOrbital && base.notablePads && base.anecdote.length > 60, `lore ${base.id}`);
    assert.match(base.short, /^[A-Z0-9 ]+$/, base.id);
  }
  for (const id of ["jiuquan", "baikonur", "sriharikota", "kourou", "mahia", "starbase", "sohae"]) assert.ok(findBase(id), id);
  assert.equal(basesByRegion().reduce((sum, group) => sum + group.bases.length, 0), LAUNCH_BASES.length);
  assert.ok(LAUNCH_BASES.some((base) => base.cadenceTier === "major"));
});
