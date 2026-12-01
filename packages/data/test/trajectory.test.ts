import assert from "node:assert/strict";
import test from "node:test";
import { classifyVehicle } from "../src/classify";
import { countdownParts } from "../src/format";
import { haversineKm, isoDurationToSeconds, launchAzimuthDeg } from "../src/math";
import { approximateTrajectory } from "../src/trajectory";
import type { LaunchSummary } from "../src/types";
import { assessVisibility } from "../src/visibility";

function launch(partial: Partial<LaunchSummary>): LaunchSummary {
  return {
    id: "1",
    slug: "test",
    name: partial.name ?? "Falcon 9 Block 5 | Test",
    missionName: "Test",
    missionDescription: partial.missionDescription ?? null,
    missionType: null,
    orbit: null,
    orbitAbbrev: partial.orbitAbbrev ?? "LEO",
    status: { id: 1, name: "Go", abbrev: "Go" },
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
    prototype: false,
    dragon: false,
    ...partial,
    vehicle: {
      configId: 1,
      name: "Falcon 9",
      fullName: "Falcon 9 Block 5",
      family: "falcon-9",
      variant: "Block 5",
      ...partial.vehicle,
    },
    pad: {
      id: 16,
      name: "SLC-4E",
      locationName: "Vandenberg SFB, CA, USA",
      countryCode: "USA",
      latitude: 34.632,
      longitude: -120.611,
      description: null,
      mapImage: null,
      wikiUrl: null,
      infoUrl: null,
      totalLaunchCount: null,
      ...partial.pad,
    },
  };
}

test("starship is classified ahead of the word heavy", () => {
  assert.equal(classifyVehicle("Starship", "Super Heavy"), "starship");
  assert.equal(classifyVehicle("Falcon Heavy"), "falcon-heavy");
  assert.equal(classifyVehicle("Falcon 9 Block 5"), "falcon-9");
});

test("ISS-class azimuth from the Cape points northeast", () => {
  const azimuth = launchAzimuthDeg(28.5, 51.6, false);
  assert.ok(azimuth > 35 && azimuth < 55, `azimuth ${azimuth}`);
});

test("ground track starts on the pad and respects inclination", () => {
  const item = launch({ name: "Falcon 9 Block 5 | Starlink Group 15-1", orbitAbbrev: "LEO" });
  const track = approximateTrajectory(item);
  const start = track.points[0];
  assert.ok(haversineKm(start.lat, start.lon, item.pad.latitude, item.pad.longitude) < 30);
  const maxLat = Math.max(...track.points.map((point) => Math.abs(point.lat)));
  assert.ok(maxLat < track.inclinationDeg + 1.5, `max lat ${maxLat} incl ${track.inclinationDeg}`);
  assert.equal(track.approximate, true);
});

test("suborbital starship arc leaves Starbase toward the Gulf", () => {
  const item = launch({
    name: "Starship | Flight 11",
    orbitAbbrev: "Sub",
    vehicle: { configId: 1, name: "Starship", fullName: "Starship V2", family: "starship", variant: "V2" },
    pad: {
      id: 188,
      name: "Orbital Launch Pad 1",
      locationName: "SpaceX Starbase, TX, USA",
      countryCode: "USA",
      latitude: 25.997,
      longitude: -97.156,
      description: null,
      mapImage: null,
      wikiUrl: null,
      infoUrl: null,
      totalLaunchCount: 10,
    },
  });
  const track = approximateTrajectory(item);
  assert.equal(track.kind, "suborbital");
  assert.ok(track.azimuthDeg > 80 && track.azimuthDeg < 120);
  const end = track.points[track.points.length - 1];
  assert.ok(haversineKm(item.pad.latitude, item.pad.longitude, end.lat, end.lon) > 4000);
});

test("standing on the pad is likely visibility", () => {
  const item = launch({});
  const track = approximateTrajectory(item);
  const report = assessVisibility(item.pad.latitude, item.pad.longitude, track.points);
  assert.equal(report.level, "likely");
});

test("durations and countdown", () => {
  assert.ok(Math.abs((isoDurationToSeconds("P41DT2H17M34S") ?? 0) - (41 * 86400 + 2 * 3600 + 17 * 60 + 34)) < 1);
  const parts = countdownParts("2026-12-02T20:30:00Z", Date.parse("2026-12-02T18:30:00Z"), "MIN");
  assert.equal(parts.past, false);
  assert.equal(parts.hours, 2);
  assert.equal(parts.coarse, false);
});
