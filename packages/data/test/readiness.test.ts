import assert from "node:assert/strict";
import { test } from "node:test";
import { currentReadiness, readinessCounts, readinessPercent, tMinusLabel, launchShareUrl } from "../src/index";

test("readiness milestones are sourced and dated when done", () => {
  for (const item of currentReadiness.milestones) {
    assert.ok(item.source.url.startsWith("https://"), item.id);
    if (item.status === "done") assert.match(item.date ?? "", /^\d{4}-\d{2}-\d{2}$/);
  }
  const counts = readinessCounts();
  assert.equal(counts.done + counts.pending + counts.unknown, currentReadiness.milestones.length);
  const pct = readinessPercent();
  assert.ok(pct > 0 && pct < 100);
});

test("share helpers", () => {
  assert.equal(tMinusLabel("2026-12-20T00:00:00Z", Date.parse("2026-12-18T21:30:00Z")), "T-1d 02h 30m");
  assert.equal(tMinusLabel("2026-12-20T00:00:00Z", Date.parse("2026-12-20T00:05:00Z")), "T+00h 05m");
  assert.equal(launchShareUrl({ slug: "x" }), "https://star-globe.vercel.app/launches/x");
});
