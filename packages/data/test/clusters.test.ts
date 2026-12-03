import assert from "node:assert/strict";
import test from "node:test";
import { clusterSites } from "../src/clusters";

test("Cape Canaveral and Kennedy Space Center share one Florida label", () => {
  const clusters = clusterSites([
    { id: "cape", name: "Cape Canaveral", latitude: 28.562, longitude: -80.577 },
    { id: "ksc", name: "Kennedy Space Center", latitude: 28.608, longitude: -80.604 },
    { id: "vafb", name: "Vandenberg", latitude: 34.632, longitude: -120.613 },
  ]);
  assert.equal(clusters.length, 2);
  const florida = clusters.find((cluster) => cluster.members.length === 2);
  assert.equal(florida?.label, "FLORIDA (CAPE / KSC)");
  assert.deepEqual(florida?.members.map((member) => member.id).sort(), ["cape", "ksc"]);
  assert.equal(clusters.find((cluster) => cluster.members.length === 1)?.label, "VANDENBERG");
});
