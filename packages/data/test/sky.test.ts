import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_SKY_PREFS, ORBIT_INFO, findSkyCity, normalizeSkyPrefs, skyLinks } from "../src/sky";

test("sky prefs normalize and default to Brussels", () => {
  assert.deepEqual(normalizeSkyPrefs(null), DEFAULT_SKY_PREFS);
  assert.equal(DEFAULT_SKY_PREFS.city, "Brussels, BE");
  assert.deepEqual(normalizeSkyPrefs({ city: "  Ghent ", starlink: true, iss: "yes" }), { city: "Ghent", starlink: true, iss: false });
});

test("orbit info and links", () => {
  assert.equal(ORBIT_INFO.starlink.title, "SpaceX Starlink Train");
  assert.match(ORBIT_INFO.iss.title, /ISS/);
  assert.ok(findSkyCity("brussels"));
  assert.match(skyLinks("iss", "Brussels, BE")[0].url, /satid=25544&lat=50\.85/);
  assert.equal(skyLinks("starlink", "Nowhere")[0].url, "https://findstarlink.com/");
});
