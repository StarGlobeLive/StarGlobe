export const VEHICLE_PROFILES = [
  {
    slug: "falcon-9",
    name: "Falcon 9",
    kicker: "Workhorse",
    summary:
      "A two-stage orbital rocket. Nine Merlin engines light the booster, one vacuum Merlin flies the second stage, and the booster comes home to a droneship or the launch site when the mission allows it.",
  },
  {
    slug: "falcon-heavy",
    name: "Falcon Heavy",
    kicker: "Three cores",
    summary:
      "Three Falcon 9-class boosters strapped together. The center core and two side boosters give Heavy its lift, and the side boosters are the ones that usually fly back to land.",
  },
  {
    slug: "dragon",
    name: "Dragon",
    kicker: "Cargo and crew",
    summary:
      "SpaceX's capsule, flown on Falcon 9. Cargo Dragons resupply the International Space Station. Crew Dragon carries people. The fleet below is every SpaceX launch whose name is a Dragon, CRS, or crew flight.",
  },
  {
    slug: "starship",
    name: "Starship and Super Heavy",
    kicker: "The red one",
    summary:
      "A fully reusable two-stage vehicle flown from Starbase. Super Heavy is the booster. Starship is the ship. On this map every Starship flight is drawn in red, from the early hops to the V3 flights that started deploying satellites.",
  },
  {
    slug: "merlin",
    name: "Merlin",
    kicker: "Falcon engine",
    summary:
      "Merlin burns rocket-grade kerosene and liquid oxygen. The sea-level Merlin 1D flies in a cluster of nine on Falcon 9 and Falcon Heavy. A vacuum variant, with a much larger nozzle, powers the second stage.",
  },
  {
    slug: "raptor",
    name: "Raptor",
    kicker: "Starship engine",
    summary:
      "Raptor burns liquid methane and liquid oxygen in a full-flow staged-combustion cycle. The generation flying with Starship V3 is Raptor 3. Super Heavy lights a full cluster; the ship uses sea-level and vacuum Raptors.",
  },
] as const;
