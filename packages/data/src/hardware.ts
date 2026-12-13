import { flightLog } from "./flight-log";
import type { HubLink } from "./starship-hub";

/**
 * Hardware tracker: Super Heavy boosters and Starship ships from the integrated-flight era.
 * Checked 13 Dec 2026 against Wikipedia ("List of Starship launches", "List of Starship vehicles"),
 * NASASpaceflight and Starship Desk (starshipdesk.com, built on the community Starship Program
 * Super Spreadsheet). Items resting on a single community source are marked unconfirmed.
 */

export type HardwareStatus = "testing" | "caught" | "recovered" | "on-display" | "expended" | "destroyed" | "scrapped";

export interface HardwareItem {
  id: string;
  kind: "booster" | "ship";
  block: 1 | 2 | 3 | null;
  status: HardwareStatus;
  /** Integrated flight numbers flown. */
  flights: number[];
  note: string;
  unconfirmed?: boolean;
  sources: HubLink[];
}

const LAUNCHES: HubLink = { label: "Wikipedia: List of Starship launches", url: "https://en.wikipedia.org/wiki/List_of_Starship_launches" };
const VEHICLES: HubLink = { label: "Wikipedia: List of Starship vehicles", url: "https://en.wikipedia.org/wiki/List_of_Starship_vehicles" };
const DESK = (id: string): HubLink => ({ label: "Starship Desk: " + id, url: "https://starshipdesk.com/v/" + id + "/" });
const NSF_B18: HubLink = { label: "NASASpaceflight: Booster 18 anomaly", url: "https://www.nasaspaceflight.com/2025/11/booster-18-anomaly-proof-testing/" };
const GARDEN: HubLink = { label: "Starship Desk: Rocket Garden", url: "https://starshipdesk.com/s/rocket-garden/" };

const B = (id: string, block: HardwareItem["block"], status: HardwareStatus, flights: number[], note: string, sources: HubLink[] = [LAUNCHES], unconfirmed?: boolean): HardwareItem => ({ id, kind: "booster", block, status, flights, note, sources, ...(unconfirmed ? { unconfirmed } : {}) });
const S = (id: string, block: HardwareItem["block"], status: HardwareStatus, flights: number[], note: string, sources: HubLink[] = [LAUNCHES, VEHICLES], unconfirmed?: boolean): HardwareItem => ({ id, kind: "ship", block, status, flights, note, sources, ...(unconfirmed ? { unconfirmed } : {}) });

export const hardware: HardwareItem[] = [
  B("B4", null, "scrapped", [], "First Super Heavy stacked with a ship (Ship 20, Aug 2021). Never flew; later scrapped.", [VEHICLES, GARDEN]),
  B("B7", 1, "destroyed", [1], "Flew Flight 1; engines failed and the stack was terminated before separation."),
  B("B9", 1, "destroyed", [2], "First hot staging, then broke up during boostback."),
  B("B10", 1, "destroyed", [3], "Lost a few hundred metres above the Gulf when only three engines lit for landing."),
  B("B11", 1, "expended", [4], "First soft booster splashdown, in the Gulf of Mexico."),
  B("B12", 1, "on-display", [5], "First booster caught by the tower (Flight 5). On display in Starbase's Rocket Garden since Sep 2025.", [LAUNCHES, DESK("B12")]),
  B("B13", 1, "expended", [6], "Catch aborted; soft splashdown in the Gulf."),
  B("B14", 2, "destroyed", [7, 9], "Caught on Flight 7, then the first booster to fly twice (Flight 9); lost at landing-burn start."),
  B("B15", 2, "expended", [8, 11], "Caught on Flight 8; reflown on Flight 11 with 24 reused engines and splashed down."),
  B("B16", 2, "expended", [10], "Engine-out landing test, then splashdown in the Gulf."),
  B("B17", 2, "scrapped", [], "Cryo-tested in 2025, never flew. Reported scrapped by community trackers.", [DESK("B17")], true),
  B("B18", 3, "destroyed", [], "First Block 3 booster. Badly damaged in a pressure test in Nov 2025 and scrapped; Booster 19 took its place on Flight 12.", [NSF_B18, LAUNCHES]),
  B("B19", 3, "destroyed", [12], "First Block 3 booster to fly; too few engines relit and it hit the Gulf at high speed."),
  B("B20", 3, "destroyed", [13], "Lost engines on the landing burn and hit the water at high speed."),
  B("B21", 3, "expended", [14], "Boosted the first orbital Starship; controlled Gulf splashdown."),
  B("B22", 3, "expended", [15], "Boostback cut short on low propellant; catch aborted, offshore splashdown."),
  B("B23", 3, "testing", [], "Assigned to Flight 16 (NET 20 Dec 2026)."),
  S("S20", null, "on-display", [], "First ship with a full heat shield; stacked on Booster 4 in 2021, retired in 2022. Still in the Rocket Garden.", [VEHICLES, GARDEN]),
  S("S24", 1, "destroyed", [1], "Destroyed with Booster 7 on Flight 1."),
  S("S25", 1, "destroyed", [2], "First ship in space; lost near the end of its burn (fire, flight termination)."),
  S("S26", 1, "scrapped", [], "Expendable test ship without tiles or flaps; static-fire testing only, scrapped Nov 2024.", [VEHICLES]),
  S("S27", 1, "scrapped", [], "Scrapped in Jul 2023 after its common dome failed in testing.", [VEHICLES]),
  S("S28", 1, "destroyed", [3], "Ran the payload-door and propellant-transfer demos; lost during re-entry."),
  S("S29", 1, "expended", [4], "First ship to survive re-entry and splash down."),
  S("S30", 1, "expended", [5], "Precise Indian Ocean splashdown on the first booster-catch flight."),
  S("S31", 1, "expended", [6], "First in-space Raptor relight; some parts recovered for analysis in Australia."),
  S("S32", 1, "scrapped", [], "Last Block 1 ship; never flew, scrapped Feb 2025.", [VEHICLES]),
  S("S33", 2, "destroyed", [7], "First Block 2 ship; lost during ascent (propellant leak and fire)."),
  S("S34", 2, "destroyed", [8], "Lost late in its ascent burn."),
  S("S35", 2, "destroyed", [9], "Reached engine cutoff; payload door stuck, lost control, broke up on re-entry."),
  S("S36", 2, "destroyed", [], "Exploded at the Massey's test site on 18 Jun 2025 before a static fire, delaying Flight 10.", [VEHICLES]),
  S("S37", 2, "expended", [10], "First payload deployment; splashed down within metres of its target."),
  S("S38", 2, "expended", [11], "Last Block 2 ship; on-target Indian Ocean splashdown."),
  S("S39", 3, "expended", [12], "First Block 3 ship; reached cutoff on engine-out capability and splashed down."),
  S("S40", 3, "recovered", [13], "Survived its splashdown, was towed to Christmas Island and shipped back to Starbase (Oct 2026) for analysis."),
  S("S41", 3, "expended", [14], "First Starship to reach orbit; splashed down in the Pacific."),
  S("S42", 3, "caught", [15], "First ship caught by the tower after ~22.5 hours in orbit."),
  S("S43", 3, "testing", [], "Assigned to Flight 16 (NET 20 Dec 2026); cryo-tested Oct 2026."),
  S("S44", 3, "testing", [], "Stacked in Oct 2026; expected for Flight 17.", [VEHICLES], true),
];

export const HARDWARE_STATUS: Record<HardwareStatus, { label: string; color: string }> = {
  testing: { label: "Testing", color: "#7ef0ff" },
  caught: { label: "Caught", color: "#5ee6a0" },
  recovered: { label: "Recovered", color: "#5ee6a0" },
  "on-display": { label: "On display", color: "#c9a8ff" },
  expended: { label: "Expended", color: "#93b0c4" },
  destroyed: { label: "Destroyed", color: "#ff6b84" },
  scrapped: { label: "Scrapped", color: "#ffc65a" },
};

export const hardwareSources: HubLink[] = [LAUNCHES, VEHICLES, { label: "Starship Desk", url: "https://starshipdesk.com/" }, { label: "NASASpaceflight", url: "https://www.nasaspaceflight.com/" }];

export function hardwareStats(items: HardwareItem[] = hardware) {
  const flown = items.filter((item) => item.flights.length);
  return {
    boosters: items.filter((item) => item.kind === "booster").length,
    ships: items.filter((item) => item.kind === "ship").length,
    reflown: flown.filter((item) => item.flights.length > 1).length,
    catches: flightLog.filter((f) => f.boosterResult === "caught").length + flightLog.filter((f) => f.shipResult === "caught").length,
  };
}
