export interface CutawayHotspot {
  id: string;
  label: string;
  shortLabel: string;
  stage: "ship" | "interstage" | "booster";
  /** Position on the 200x440 vertical Starship V3 schematic. */
  x: number;
  y: number;
  spec: string;
  detail: string;
  unconfirmed?: boolean;
}

/**
 * Interactive Starship V3 + Super Heavy cutaway hotspots.
 * Specs reflect published SpaceX Starship V3 figures; any unconfirmed V3 detail is marked explicitly.
 */
export const STARSHIP_CUTAWAY_HOTSPOTS: CutawayHotspot[] = [
  {
    id: "payload",
    label: "Payload Bay & Starlink V3 Dispenser",
    shortLabel: "Payload Bay",
    stage: "ship",
    x: 100,
    y: 66,
    spec: "100+ t to LEO · Starlink V3 Pez door",
    detail: "Pressurized nosecone fairing housing the automated side-slot dispenser used to deploy Starlink V3 satellites on orbital flights.",
  },
  {
    id: "heatshield",
    label: "Heatshield Tiles & Forward Flaps",
    shortLabel: "Heatshield",
    stage: "ship",
    x: 78,
    y: 122,
    spec: "Hexagonal ceramic TPS + leeward flaps",
    detail: "Thousands of silica tiles protect the windward belly during Mach 25 orbital re-entry, paired with redesigned leeward-shifted forward flaps.",
  },
  {
    id: "ship-engines",
    label: "Ship Raptor 3 Engines",
    shortLabel: "Ship Engines",
    stage: "ship",
    x: 100,
    y: 186,
    spec: "3 Sea-Level + 3 Raptor Vacuum (V3)",
    detail: "Integrated secondary flow paths eliminate external heat shielding on Raptor 3, saving mass while boosting chamber pressure and thrust.",
    unconfirmed: true,
  },
  {
    id: "hot-stage",
    label: "Hot-Stage Ring",
    shortLabel: "Hot-Stage",
    stage: "interstage",
    x: 100,
    y: 214,
    spec: "Vented stainless interstage",
    detail: "Allows Starship's upper-stage engines to ignite while still attached to Super Heavy, improving payload-to-orbit performance without stage-sep ullage loss.",
  },
  {
    id: "grid-fins",
    label: "Super Heavy Grid Fins & Catch Pins",
    shortLabel: "Grid Fins & Pins",
    stage: "booster",
    x: 124,
    y: 248,
    spec: "Heavy steel grid fins + Mechazilla load points",
    detail: "Steer the returning 71 m booster through the atmosphere and transfer landing loads onto the Pad 1/2 tower chopsticks during a mid-air catch.",
  },
  {
    id: "booster-engines",
    label: "Booster 33 Raptor 3 Cluster",
    shortLabel: "33 Raptors",
    stage: "booster",
    x: 100,
    y: 398,
    spec: "~80.8 MN (8,240 tf) liftoff thrust",
    detail: "20 fixed outer ring engines + 13 gimbaled inner/center engines deliver over twice Saturn V's liftoff thrust and throttle down to 3 center engines for tower catch.",
    unconfirmed: true,
  },
];
