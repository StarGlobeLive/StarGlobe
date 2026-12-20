import type { HubLink } from "./starship-hub";

/**
 * Starbase readiness tracker for the next Starship flight.
 *
 * To update for a new flight: replace "nextFlightReadiness" (or add a new plan and point
 * "currentReadiness" at it). Every milestone needs a source link; anything not reported stays
 * "pending" (expected, not yet happened) or "unknown" (no public record either way). Never mark a
 * step done from a projection.
 *
 * Flight 16 checked on 14 Dec 2026 against Wikipedia "Starship flight 16", Starship Desk's Flight 16
 * readiness ledger (NASASpaceflight streams, FAA/NOTAM filings, City of Starbase orders) and the City
 * of Starbase beach and road access page. Beach and Highway 4 closures are now issued by the City of
 * Starbase (Mayor's Orders), not Cameron County.
 */

export type ReadinessStatus = "done" | "pending" | "unknown";
export type ReadinessCategory = "vehicle" | "test" | "pad" | "regulatory" | "closure" | "launch";

export interface ReadinessMilestone {
  id: string;
  category: ReadinessCategory;
  label: string;
  /** ISO date (YYYY-MM-DD) when it happened or is targeted; null when not known. */
  date: string | null;
  status: ReadinessStatus;
  detail: string;
  source: HubLink;
}

export interface ReadinessPlan {
  flightNumber: number;
  booster: string;
  ship: string;
  /** No-earlier-than date as reported (YYYY-MM-DD). */
  net: string;
  site: string;
  /** When this plan was last checked (YYYY-MM-DD). */
  checked: string;
  note: string;
  milestones: ReadinessMilestone[];
}

const DESK: HubLink = { label: "Starship Desk: Flight 16 readiness", url: "https://starshipdesk.com/readiness/" };
const WIKI16: HubLink = { label: "Wikipedia: Starship flight 16", url: "https://en.wikipedia.org/wiki/Starship_flight_16" };
const CLOSURES: HubLink = { label: "City of Starbase: beach and road access", url: "https://www.starbase.texas.gov/beach-road-access" };
const SPACEX16: HubLink = { label: "SpaceX: Starship Flight 16", url: "https://www.spacex.com/launches/starship-flight-16" };
const DESK_CLOSURES: HubLink = { label: "Starship Desk: Starbase closures", url: "https://starshipdesk.com/closures/" };

export const nextFlightReadiness: ReadinessPlan = {
  flightNumber: 16,
  booster: "B23",
  ship: "S43",
  net: "2026-12-20",
  site: "Starbase, Texas",
  checked: "2026-12-20",
  note: "Go for launch Sunday 20 Dec 2026 from Starbase Pad 2: T-0 adjusted to 3:01:29 p.m. CST (21:01:29 UTC / 22:01:29 CET) in a 75-minute window. Attempting the first-ever full double catch (Booster 23 + Ship 43) and deploying 24 Starlink V3 satellites on a 22.5-hour / 14+ orbit mission. Weather (~30% rain, heavy clouds) is the main watch item; backup attempts 21–22 Dec and from 4 Jan 2027.",
  milestones: [
    { id: "assign", category: "vehicle", label: "Booster 23 and Ship 43 assigned", date: "2026-10-09", status: "done", detail: "NASASpaceflight reported the pair for Flight 16.", source: DESK },
    { id: "b-cryo", category: "test", label: "Booster cryo proof test", date: "2026-10-15", status: "done", detail: "B23 cryo-tested at Massey's (only one proof run reported).", source: WIKI16 },
    { id: "s-cryo", category: "test", label: "Ship cryo proof test", date: "2026-10-23", status: "done", detail: "S43 cryo-tested at Massey's.", source: WIKI16 },
    { id: "s-static", category: "test", label: "Ship static fires", date: "2026-12-05", status: "done", detail: "Single-engine and six-engine static fires at Massey's; rolled back to Mega Bay 2 on 7 Dec.", source: DESK },
    { id: "b-rollout", category: "pad", label: "Booster rollout to Pad 2", date: "2026-12-09", status: "done", detail: "B23 rolled from the ring yard and was lifted onto the Pad 2 launch mount.", source: DESK },
    { id: "b-closure", category: "closure", label: "Beach and Highway 4 closure for the static fire", date: "2026-12-11", status: "done", detail: "City of Starbase Mayor's Order 2026-27 (amended) closed Boca Chica Beach and Highway 4 on 11 Dec.", source: DESK_CLOSURES },
    { id: "b-static", category: "test", label: "Booster static fire (33 engines)", date: "2026-12-11", status: "done", detail: "Full-duration static fire on Pad 2.", source: WIKI16 },
    { id: "b-rollback", category: "vehicle", label: "Booster back in Mega Bay 1 for final checkouts", date: "2026-12-12", status: "done", detail: "Lifted off the mount on 12 Dec; flight termination system install and final checkouts reported by NASASpaceflight on 13 Dec.", source: DESK },
    { id: "notam-launch", category: "regulatory", label: "Launch airspace hazard notices (NOTAM)", date: "2026-12-15", status: "done", detail: "FAA NOTAM A4637/26 (Havana FIR, issued 15 Dec) replaces A4607/26: Boca Chica hazard area, 20–22 Dec and 4–7 Jan 2027 (backup dates), daily 21:00–22:55 UTC.", source: DESK },
    { id: "notam-reentry", category: "regulatory", label: "Re-entry contingency notices", date: "2026-12-13", status: "done", detail: "Hawaii (P6288/26), Tahiti (A1601/26) and Mauritius/Indian Ocean (A0119/26) danger areas filed for Flight 16; later notices include Melbourne FIR E4695/26 (16 Dec) and Easter Island FIR W4445/26 (17 Dec).", source: DESK },
    { id: "faa-licence", category: "regulatory", label: "FAA licence / modification for Flight 16", date: "2026-12-14", status: "done", detail: "FAA licence VOL 23-129 Rev. 11.0, issued and effective 14 Dec 2026; NASASpaceflight, Spaceflight Now and SpaceNotices reported on 15 Dec that it is the Flight 16 licence modification.", source: DESK },
    { id: "marine", category: "regulatory", label: "Marine hazard notices (USCG / NGA)", date: "2026-12-15", status: "done", detail: "Local notices to mariners for Flight 16, including Ship 43's catch attempt, and navigational warnings for the launch and the Indian Ocean and Hawaii contingency re-entry areas were reported by SpaceNotices on 15 Dec.", source: DESK },
    { id: "stack", category: "pad", label: "Ship rollout and full stack on Pad 2", date: "2026-12-19", status: "done", detail: "Ship 43 rolled out and stacked atop Booster 23 on Pad 2 in the predawn hours of 19 Dec 2026.", source: SPACEX16 },
    { id: "wdr", category: "test", label: "Wet dress rehearsal / propellant load", date: null, status: "pending", detail: "None reported for Flight 16.", source: DESK },
    { id: "launch-closure", category: "closure", label: "Launch-day beach and road closure order", date: "2026-12-17", status: "done", detail: "City of Starbase Mayor's Order No. 2026-29, declared 17 Dec 2026 at 6:50 p.m., closes Boca Chica Beach and Highway 4 on Sunday 20 Dec (10:30 a.m. to 9:00 p.m. CT) and Monday 21 Dec (9:15 a.m. to 9:00 p.m. CT) for SpaceX spaceflight activities.", source: CLOSURES },
    { id: "launch", category: "launch", label: "Launch", date: "2026-12-20", status: "pending", detail: "Go for Sunday 20 Dec 2026 at 3:01:29 p.m. CST (21:01:29 UTC / 22:01:29 CET), 75-minute window from Pad 2. First-ever double catch attempt (B23 + S43) with 24 Starlink V3 satellites on a 22.5-hour / 14+ orbit flight. Weather watch (~30% rain); backups 21–22 Dec and from 4 Jan 2027.", source: SPACEX16 },
  ],
};

export const currentReadiness: ReadinessPlan = nextFlightReadiness;

/** Share of milestones completed (the launch itself is not counted). 0..100. */
export function readinessPercent(plan: ReadinessPlan = currentReadiness): number {
  const steps = plan.milestones.filter((item) => item.category !== "launch");
  if (!steps.length) return 0;
  return Math.round((steps.filter((item) => item.status === "done").length / steps.length) * 100);
}

export function readinessCounts(plan: ReadinessPlan = currentReadiness) {
  const counts = { done: 0, pending: 0, unknown: 0 };
  for (const item of plan.milestones) counts[item.status] += 1;
  return counts;
}

export const READINESS_COLOR: Record<ReadinessStatus, string> = { done: "#5ee6a0", pending: "#ffc65a", unknown: "#93b0c4" };
