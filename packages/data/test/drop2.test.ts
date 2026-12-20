import assert from "node:assert/strict";
import test from "node:test";
import {
  buildLaunchIcs,
  buildStarshipCalendarIcs,
  earthMarsTelemetry,
  earthMoonTelemetry,
  missionScorecard,
  replayShareUrl,
  SOLAR_BODY_CARDS,
  STARSHIP_CUTAWAY_HOTSPOTS,
  xIntentUrl,
} from "../src/index";
import snapshotJson from "../snapshot/catalog.json";
import { reconcileStarshipStatus } from "../src/flight-log";

test("earthMarsTelemetry and earthMoonTelemetry return physical distances and light-time", () => {
  const now = Date.UTC(2026, 11, 20, 20, 0, 0);
  const mars = earthMarsTelemetry(now);
  assert.ok(mars.distanceAu > 0.35 && mars.distanceAu < 2.7, "Mars AU range");
  assert.ok(mars.lightTimeSec > 180 && mars.lightTimeSec < 1500, "Mars light-time sec");
  assert.match(mars.lightTimeLabel, /^\d+m \d{2}s$/);
  assert.ok(mars.daysToWindow >= 0 && mars.daysToWindow <= 800);
  assert.match(mars.nextWindowIso, /^\d{4}-\d{2}-\d{2}$/);

  const moon = earthMoonTelemetry(now);
  assert.ok(moon.distanceKm >= 356_000 && moon.distanceKm <= 407_000);
  assert.ok(moon.lightTimeSec > 1.1 && moon.lightTimeSec < 1.5);
  assert.equal(SOLAR_BODY_CARDS.mars.id, "mars");
  assert.equal(SOLAR_BODY_CARDS.moon.id, "moon");
});

test("buildLaunchIcs and buildStarshipCalendarIcs emit valid RFC 5545 VCALENDAR", () => {
  const launch = {
    id: "f16-id",
    slug: "starship-flight-16",
    name: "Starship | Starlink Group 31-3 (Starship Flight 16)",
    missionName: "Starlink Group 31-3",
    missionDescription: "Double catch attempt.",
    missionType: "Communications",
    orbit: "LEO",
    orbitAbbrev: "LEO",
    status: { id: 1, name: "Go for Launch", abbrev: "Go" },
    net: "2026-12-20T21:10:45Z",
    netPrecision: "SEC",
    windowStart: null,
    windowEnd: null,
    probability: null,
    webcastLive: true,
    image: null,
    infographic: null,
    hashtag: null,
    provider: "SpaceX",
    customers: [],
    vehicle: { configId: 1, name: "Starship", fullName: "Starship V3", family: "starship" as const, variant: null },
    pad: { id: 1, name: "Pad 2", locationName: "Starbase, TX", countryCode: "USA", latitude: 25.997, longitude: -97.156, description: null, mapImage: null, wikiUrl: null, infoUrl: null, totalLaunchCount: 10 },
    prototype: false,
    dragon: false,
  };
  const single = buildLaunchIcs(launch);
  assert.ok(single.includes("BEGIN:VCALENDAR"));
  assert.ok(single.includes("BEGIN:VEVENT"));
  assert.ok(single.includes("DTSTART:20261220T211045Z"));
  assert.ok(single.includes("END:VCALENDAR"));

  const feed = buildStarshipCalendarIcs([launch]);
  assert.ok(feed.includes("X-WR-CALNAME:StarGlobe Starship Launches"));
  assert.ok(feed.includes("UID:f16-id@starglobe.vercel.app"));
});

test("Starship V3 cutaway hotspots and X share scorecard helpers", () => {
  assert.equal(STARSHIP_CUTAWAY_HOTSPOTS.length, 6);
  const score = missionScorecard({
    name: "Starship | Flight 16",
    status: { id: 1, name: "Go", abbrev: "Go" },
    vehicle: { family: "starship" },
    missionDescription: "Double catch attempt",
  });
  assert.equal(score.length, 5);
  assert.equal(score[4]?.label, "Ship Catch");
  assert.equal(replayShareUrl({ slug: "f16" }), "https://star-globe.vercel.app/launches/f16?replay=1");
  assert.ok(xIntentUrl("Test", "https://star-globe.vercel.app").startsWith("https://x.com/intent/tweet?"));
});

test("Flight 2 in catalog snapshot reconciles to Failure", () => {
  const f2 = (snapshotJson as { launches: Array<{ name: string; status: { abbrev: string; name: string } }> }).launches.find((l) =>
    /Integrated Flight Test 2/i.test(l.name),
  );
  assert.ok(f2);
  const fixed = reconcileStarshipStatus(2, f2.status);
  assert.equal(fixed.abbrev, "Failure");
});
