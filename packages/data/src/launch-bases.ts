/**
 * Known orbital launch bases worldwide, for the globe's "Launch Bases" mode.
 * Cadence strings are approximate recent annual orbital launch rates (2024-2026), not live counts.
 */
export type CadenceTier = "major" | "medium" | "small";

export type BaseRegion =
  | "USA"
  | "China"
  | "Russia & Kazakhstan"
  | "India"
  | "Europe"
  | "Japan & Korea"
  | "Oceania"
  | "Middle East"
  | "South America"
  | "North Korea";

export interface LaunchBase {
  id: string;
  name: string;
  /** Short uppercase label for the globe (ASCII only). */
  short: string;
  country: string;
  region: BaseRegion;
  lat: number;
  lon: number;
  entities: string;
  launchesPerYear: string;
  cadenceTier: CadenceTier;
  vehicles: string;
  notes: string;
}

export const BASE_REGIONS: BaseRegion[] = ["USA", "China", "Russia & Kazakhstan", "India", "Europe", "Japan & Korea", "Oceania", "Middle East", "South America", "North Korea"];

export const LAUNCH_BASES: LaunchBase[] = [
  // USA
  { id: "ccsfs", name: "Cape Canaveral Space Force Station", short: "CAPE CANAVERAL", country: "USA (Florida)", region: "USA", lat: 28.4889, lon: -80.5778, entities: "SpaceX · ULA · Blue Origin · US Space Force", launchesPerYear: "~80–100 / yr", cadenceTier: "major", vehicles: "Falcon 9 · Vulcan · Atlas V · New Glenn", notes: "Busiest launch site on Earth (SLC-40, SLC-41, LC-36)." },
  { id: "ksc", name: "Kennedy Space Center (LC-39A/B)", short: "KENNEDY SC", country: "USA (Florida)", region: "USA", lat: 28.6082, lon: -80.6041, entities: "NASA · SpaceX", launchesPerYear: "~15–25 / yr", cadenceTier: "medium", vehicles: "Falcon 9 · Falcon Heavy · SLS", notes: "Apollo and Shuttle pads; home of crewed Dragon, Falcon Heavy and Artemis." },
  { id: "vsfb", name: "Vandenberg Space Force Base", short: "VANDENBERG", country: "USA (California)", region: "USA", lat: 34.632, lon: -120.611, entities: "SpaceX · ULA · Firefly · US Space Force", launchesPerYear: "~50–70 / yr", cadenceTier: "major", vehicles: "Falcon 9 · Firefly Alpha · Minotaur", notes: "West Coast hub for polar and sun-synchronous orbits (Starlink, NRO)." },
  { id: "starbase", name: "SpaceX Starbase", short: "STARBASE", country: "USA (Texas)", region: "USA", lat: 25.997, lon: -97.157, entities: "SpaceX", launchesPerYear: "~4–10 / yr", cadenceTier: "medium", vehicles: "Starship / Super Heavy", notes: "Starship factory and pad with the Mechazilla tower that catches boosters." },
  { id: "wallops", name: "Wallops Flight Facility / Mid-Atlantic Regional Spaceport", short: "WALLOPS", country: "USA (Virginia)", region: "USA", lat: 37.8338, lon: -75.4881, entities: "NASA · Virginia Spaceport Authority · Northrop Grumman · Rocket Lab", launchesPerYear: "~1–4 / yr", cadenceTier: "small", vehicles: "Antares · Minotaur · Electron · Neutron (planned)", notes: "Cygnus ISS cargo launches and Rocket Lab's US pad (LC-2)." },
  { id: "kodiak", name: "Pacific Spaceport Complex – Alaska", short: "KODIAK", country: "USA (Alaska)", region: "USA", lat: 57.4353, lon: -152.3378, entities: "Alaska Aerospace · ABL · Astra", launchesPerYear: "~0–2 / yr", cadenceTier: "small", vehicles: "Small launchers · Minotaur IV", notes: "High-latitude site on Kodiak Island for polar orbits." },
  { id: "kwajalein", name: "Reagan Test Site (Kwajalein / Omelek)", short: "KWAJALEIN", country: "Marshall Islands (US Army)", region: "USA", lat: 9.048, lon: 167.743, entities: "US Army · Northrop Grumman", launchesPerYear: "Occasional (~0–1 / yr)", cadenceTier: "small", vehicles: "Pegasus XL (air-launch) · Falcon 1 (historic)", notes: "Near-equatorial atoll; SpaceX's first orbital success (Falcon 1, 2008)." },
  // China
  { id: "jiuquan", name: "Jiuquan Satellite Launch Center", short: "JIUQUAN", country: "China (Inner Mongolia)", region: "China", lat: 40.958, lon: 100.291, entities: "CASC · CMSA · LandSpace · Galactic Energy · iSpace · CAS Space · Space Pioneer", launchesPerYear: "~20–30 / yr", cadenceTier: "major", vehicles: "Long March 2C/2D/2F/4C · Zhuque-2/3 · Ceres-1 · Kinetica-1", notes: "China's crewed Shenzhou site and its main commercial launch hub." },
  { id: "xichang", name: "Xichang Satellite Launch Center", short: "XICHANG", country: "China (Sichuan)", region: "China", lat: 28.246, lon: 102.027, entities: "CASC", launchesPerYear: "~15–25 / yr", cadenceTier: "major", vehicles: "Long March 3A/3B/3C · Long March 2C", notes: "Geostationary workhorse site (BeiDou, Chang'e)." },
  { id: "taiyuan", name: "Taiyuan Satellite Launch Center", short: "TAIYUAN", country: "China (Shanxi)", region: "China", lat: 38.849, lon: 111.608, entities: "CASC", launchesPerYear: "~10–20 / yr", cadenceTier: "medium", vehicles: "Long March 2C/2D/4B/4C/6/6A", notes: "Sun-synchronous and polar missions from northern China." },
  { id: "wenchang", name: "Wenchang Space Launch Site", short: "WENCHANG", country: "China (Hainan)", region: "China", lat: 19.614, lon: 110.951, entities: "CASC · CNSA · CMSA", launchesPerYear: "~10–15 / yr", cadenceTier: "medium", vehicles: "Long March 5/5B/7/7A/8", notes: "Coastal heavy-lift site: Tiangong modules, Chang'e and Tianwen." },
  { id: "hainan-commercial", name: "Hainan Commercial Spaceport", short: "HAINAN COMMERCIAL", country: "China (Hainan)", region: "China", lat: 19.596, lon: 111.03, entities: "Hainan International Commercial Aerospace · CASC", launchesPerYear: "~5–15 / yr", cadenceTier: "medium", vehicles: "Long March 8/8A · Long March 12", notes: "China's first commercial spaceport, next to Wenchang (first launch 2024)." },
  { id: "haiyang", name: "Eastern Aerospace Port (Haiyang Sea Launch)", short: "HAIYANG", country: "China (Shandong)", region: "China", lat: 36.69, lon: 121.24, entities: "CASC · Galactic Energy · CAS Space · Orienspace", launchesPerYear: "~5–10 / yr", cadenceTier: "medium", vehicles: "Long March 11 · Jielong-3 · Ceres-1S · Gravity-1", notes: "Port for sea launches from barges in the Yellow Sea." },
  // Russia & Kazakhstan
  { id: "baikonur", name: "Baikonur Cosmodrome", short: "BAIKONUR", country: "Kazakhstan (leased by Russia)", region: "Russia & Kazakhstan", lat: 45.965, lon: 63.305, entities: "Roscosmos", launchesPerYear: "~5–10 / yr", cadenceTier: "medium", vehicles: "Soyuz-2 · Proton-M", notes: "World's first spaceport (Sputnik, Gagarin); Soyuz crews to the ISS." },
  { id: "plesetsk", name: "Plesetsk Cosmodrome", short: "PLESETSK", country: "Russia (Arkhangelsk)", region: "Russia & Kazakhstan", lat: 62.927, lon: 40.577, entities: "Russian Aerospace Forces", launchesPerYear: "~5–10 / yr", cadenceTier: "medium", vehicles: "Soyuz-2 · Angara-1.2 · Angara-A5", notes: "Northern military cosmodrome for polar and Molniya orbits." },
  { id: "vostochny", name: "Vostochny Cosmodrome", short: "VOSTOCHNY", country: "Russia (Amur)", region: "Russia & Kazakhstan", lat: 51.884, lon: 128.334, entities: "Roscosmos", launchesPerYear: "~2–5 / yr", cadenceTier: "small", vehicles: "Soyuz-2 · Angara-A5", notes: "Russia's newest civilian cosmodrome (Luna-25, 2023)." },
  { id: "kapustin-yar", name: "Kapustin Yar", short: "KAPUSTIN YAR", country: "Russia (Astrakhan)", region: "Russia & Kazakhstan", lat: 48.586, lon: 45.718, entities: "Russian Ministry of Defence", launchesPerYear: "Rare (military)", cadenceTier: "small", vehicles: "Kosmos-3M (historic) · test launches", notes: "Soviet missile range that hosted early small satellite launches." },
  // India
  { id: "sriharikota", name: "Satish Dhawan Space Centre (Sriharikota)", short: "SRIHARIKOTA", country: "India (Andhra Pradesh)", region: "India", lat: 13.733, lon: 80.235, entities: "ISRO · NSIL · Skyroot · Agnikul", launchesPerYear: "~5–8 / yr", cadenceTier: "medium", vehicles: "PSLV · GSLV · LVM3 · SSLV", notes: "Chandrayaan, Aditya-L1 and Gaganyaan launch site." },
  { id: "kulasekarapattinam", name: "Kulasekarapattinam Spaceport", short: "KULASEKARAPATTINAM", country: "India (Tamil Nadu)", region: "India", lat: 8.394, lon: 78.054, entities: "ISRO", launchesPerYear: "Emerging (SSLV site, first orbital launches pending)", cadenceTier: "small", vehicles: "SSLV (planned)", notes: "ISRO's second spaceport, built for small rockets flying south." },
  // Europe
  { id: "kourou", name: "Guiana Space Centre (Kourou)", short: "KOUROU", country: "French Guiana (France)", region: "Europe", lat: 5.239, lon: -52.768, entities: "ESA · CNES · Arianespace · Avio", launchesPerYear: "~5–10 / yr", cadenceTier: "medium", vehicles: "Ariane 6 · Vega-C", notes: "Europe's spaceport near the equator (JWST launched here)." },
  { id: "andoya", name: "Andøya Spaceport", short: "ANDOYA", country: "Norway", region: "Europe", lat: 69.11, lon: 15.59, entities: "Andøya Space · Isar Aerospace", launchesPerYear: "Emerging (first orbital attempt 2025)", cadenceTier: "small", vehicles: "Isar Spectrum", notes: "First orbital launch attempt from continental Europe (March 2025)." },
  { id: "esrange", name: "Esrange Space Center", short: "ESRANGE", country: "Sweden", region: "Europe", lat: 67.893, lon: 21.107, entities: "SSC (Swedish Space Corporation)", launchesPerYear: "Emerging (orbital pad, no orbital launch yet)", cadenceTier: "small", vehicles: "Small launchers (planned) · sounding rockets", notes: "Arctic sounding-rocket range adding an orbital launch complex." },
  { id: "saxavord", name: "SaxaVord Spaceport", short: "SAXAVORD", country: "UK (Shetland)", region: "Europe", lat: 60.82, lon: -0.77, entities: "SaxaVord · RFA · Skyrora", launchesPerYear: "Emerging (first orbital attempts)", cadenceTier: "small", vehicles: "RFA One · Skylark L", notes: "UK's first licensed vertical spaceport, on Unst." },
  // Japan & Korea
  { id: "tanegashima", name: "Tanegashima Space Center", short: "TANEGASHIMA", country: "Japan (Kagoshima)", region: "Japan & Korea", lat: 30.4, lon: 130.975, entities: "JAXA · Mitsubishi Heavy Industries", launchesPerYear: "~3–6 / yr", cadenceTier: "medium", vehicles: "H3 · H-IIA (retired 2025)", notes: "Japan's main spaceport, often called the most beautiful in the world." },
  { id: "uchinoura", name: "Uchinoura Space Center", short: "UCHINOURA", country: "Japan (Kagoshima)", region: "Japan & Korea", lat: 31.251, lon: 131.079, entities: "JAXA (ISAS)", launchesPerYear: "~0–1 / yr", cadenceTier: "small", vehicles: "Epsilon", notes: "Science-mission site (Hayabusa launched here)." },
  { id: "hokkaido", name: "Hokkaido Spaceport (Taiki)", short: "HOKKAIDO", country: "Japan (Hokkaido)", region: "Japan & Korea", lat: 42.5, lon: 143.44, entities: "Space Cotan · Interstellar Technologies", launchesPerYear: "Emerging (orbital launches planned)", cadenceTier: "small", vehicles: "ZERO (in development)", notes: "Commercial spaceport for Japan's private small launchers." },
  { id: "naro", name: "Naro Space Center", short: "NARO", country: "South Korea", region: "Japan & Korea", lat: 34.432, lon: 127.535, entities: "KASA · KARI · Hanwha Aerospace", launchesPerYear: "~1 / yr", cadenceTier: "small", vehicles: "Nuri (KSLV-II)", notes: "Korea's only orbital site; Nuri reached orbit in 2022." },
  // Oceania
  { id: "mahia", name: "Rocket Lab Launch Complex 1 (Mahia)", short: "MAHIA", country: "New Zealand", region: "Oceania", lat: -39.2615, lon: 177.8649, entities: "Rocket Lab", launchesPerYear: "~15–20 / yr", cadenceTier: "medium", vehicles: "Electron", notes: "World's first private orbital launch site, two pads on the Mahia Peninsula." },
  { id: "arnhem", name: "Arnhem Space Centre", short: "ARNHEM", country: "Australia (Northern Territory)", region: "Oceania", lat: -12.38, lon: 136.82, entities: "Equatorial Launch Australia", launchesPerYear: "Emerging (orbital pads planned)", cadenceTier: "small", vehicles: "Sounding rockets (NASA 2022) · orbital launchers planned", notes: "Near-equatorial commercial site on the Gove Peninsula." },
  { id: "bowen", name: "Bowen Orbital Spaceport", short: "BOWEN", country: "Australia (Queensland)", region: "Oceania", lat: -19.886, lon: 148.083, entities: "Gilmour Space", launchesPerYear: "Emerging (first orbital attempt 2025)", cadenceTier: "small", vehicles: "Eris", notes: "Site of Australia's first home-built orbital rocket attempt." },
  // Middle East
  { id: "palmachim", name: "Palmachim Airbase", short: "PALMACHIM", country: "Israel", region: "Middle East", lat: 31.885, lon: 34.68, entities: "Israel Space Agency · IAI", launchesPerYear: "Rare (~0–1 / yr)", cadenceTier: "small", vehicles: "Shavit-2", notes: "Launches westward (retrograde) over the Mediterranean." },
  { id: "semnan", name: "Imam Khomeini Spaceport (Semnan)", short: "SEMNAN", country: "Iran", region: "Middle East", lat: 35.234, lon: 53.921, entities: "Iranian Space Agency", launchesPerYear: "~1–3 / yr", cadenceTier: "small", vehicles: "Simorgh · Safir · Qaem-100", notes: "Iran's main civilian launch site in the Dasht-e Kavir desert." },
  { id: "shahroud", name: "Shahroud Spaceport", short: "SHAHROUD", country: "Iran", region: "Middle East", lat: 36.2, lon: 55.33, entities: "IRGC Aerospace Force", launchesPerYear: "~1–2 / yr", cadenceTier: "small", vehicles: "Qased · Qaem-100", notes: "Military site used for IRGC satellite launches." },
  // South America
  { id: "alcantara", name: "Alcântara Space Center", short: "ALCANTARA", country: "Brazil", region: "South America", lat: -2.373, lon: -44.396, entities: "AEB · Brazilian Air Force · Innospace", launchesPerYear: "Emerging (first orbital attempt 2025)", cadenceTier: "small", vehicles: "HANBIT-Nano (Innospace)", notes: "About 2° from the equator, among the most efficient sites for GEO." },
  // North Korea
  { id: "sohae", name: "Sohae Satellite Launching Station", short: "SOHAE", country: "North Korea", region: "North Korea", lat: 39.66, lon: 124.705, entities: "NATA", launchesPerYear: "~0–2 / yr", cadenceTier: "small", vehicles: "Chollima-1", notes: "Site of North Korea's Malligyong-1 orbital launch (2023)." },
];

/** Bases grouped by region, in display order. */
export function basesByRegion(bases: LaunchBase[] = LAUNCH_BASES): { region: BaseRegion; bases: LaunchBase[] }[] {
  return BASE_REGIONS.map((region) => ({ region, bases: bases.filter((base) => base.region === region) })).filter((group) => group.bases.length);
}

export function findBase(id: string | null | undefined): LaunchBase | null {
  return id ? LAUNCH_BASES.find((base) => base.id === id) ?? null : null;
}
