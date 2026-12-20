import { missionShortName } from "./format";
import { launchShareUrl, SITE_URL } from "./share";
import type { LaunchSummary } from "./types";

function icsDate(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
}

function icsEscape(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function eventBlock(launch: LaunchSummary, nowMs: number): string | null {
  const start = Date.parse(launch.net);
  if (!Number.isFinite(start)) return null;
  const durationMs = launch.vehicle.family === "starship" ? 75 * 60_000 : 60 * 60_000;
  const end = start + durationMs;
  const url = launchShareUrl(launch, SITE_URL);
  const location = [launch.pad.name, launch.pad.locationName].filter(Boolean).join(", ");
  const descParts = [
    `Vehicle: ${launch.vehicle.fullName || launch.vehicle.name}`,
    `Status: ${launch.status.name} (${launch.status.abbrev})`,
    launch.missionDescription ? launch.missionDescription : null,
    `Track live in 3D on StarGlobe: ${url}`,
  ].filter(Boolean);

  return [
    "BEGIN:VEVENT",
    `UID:${launch.id}@starglobe.vercel.app`,
    `DTSTAMP:${icsDate(nowMs)}`,
    `DTSTART:${icsDate(start)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${icsEscape(missionShortName(launch.name) + " (" + launch.vehicle.name + ")")}`,
    location ? `LOCATION:${icsEscape(location)}` : null,
    `DESCRIPTION:${icsEscape(descParts.join("\n\n"))}`,
    `URL:${url}`,
    "END:VEVENT",
  ]
    .filter((line): line is string => Boolean(line))
    .join("\r\n");
}

/** Single-launch RFC 5545 iCalendar file. */
export function buildLaunchIcs(launch: LaunchSummary, nowMs = Date.now()): string {
  const ev = eventBlock(launch, nowMs);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//StarGlobe//Launch Tracker//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ev,
    "END:VCALENDAR",
    "",
  ]
    .filter((line) => line !== null)
    .join("\r\n");
}

/** Subscribable RFC 5545 iCalendar feed for upcoming Starship launches (auto-updates when T-0 shifts). */
export function buildStarshipCalendarIcs(launches: LaunchSummary[], nowMs = Date.now()): string {
  const events = launches
    .filter((l) => l.vehicle.family === "starship")
    .map((l) => eventBlock(l, nowMs))
    .filter((b): b is string => Boolean(b));

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//StarGlobe//Starship Feed//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:StarGlobe Starship Launches",
    "X-WR-CALDESC:Upcoming SpaceX Starship launches — auto-updated by StarGlobe",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
    ...events,
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
