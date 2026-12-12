/**
 * Satellite-watching info for the tappable Starlink train and ISS on the globe,
 * plus the shared "sky alerts" preference shape used by both apps.
 * The globe tracks are illustrative; real pass times come from live trackers.
 */
export type OrbitObjectId = "starlink" | "iss";

export interface OrbitFact {
  label: string;
  value: string;
}

export interface OrbitInfo {
  id: OrbitObjectId;
  title: string;
  kicker: string;
  facts: OrbitFact[];
  looks: string;
  bestTime: string;
  note: string;
}

export const ORBIT_INFO: Record<OrbitObjectId, OrbitInfo> = {
  starlink: {
    id: "starlink",
    title: "SpaceX Starlink Train",
    kicker: "STARLINK · SATELLITE TRAIN",
    facts: [
      { label: "Altitude", value: "~550 km (fresh trains start ~280–350 km)" },
      { label: "Inclination", value: "53° main shell (also 43°, 70°, 97.6°)" },
      { label: "Speed", value: "~27,300 km/h · one orbit ≈ 95 min" },
      { label: "Per launch", value: "~20–29 satellites per Falcon 9" },
    ],
    looks:
      "A day or two after launch the satellites still fly close together, so they cross the sky as a silent \"string of pearls\". Over the next 1–3 weeks they climb to their working orbit, spread out and get much fainter.",
    bestTime: "Look 1–2 hours after sunset or before sunrise, when you are in darkness but the satellites, high above you, are still lit by the Sun.",
    note: "The track on this globe is illustrative. Real pass times for your city come from live trackers such as findstarlink.com and heavens-above.com.",
  },
  iss: {
    id: "iss",
    title: "International Space Station (ISS)",
    kicker: "ISS · CREWED OUTPOST",
    facts: [
      { label: "Altitude", value: "~420 km" },
      { label: "Inclination", value: "51.6°" },
      { label: "Speed", value: "~27,600 km/h · one orbit ≈ 93 min" },
      { label: "Brightness", value: "Up to mag −4, brighter than any star" },
    ],
    looks: "A steady, very bright white point without blinking lights, crossing the sky in up to about 6 minutes, and sometimes fading out as it enters Earth's shadow.",
    bestTime: "Visible passes happen 1–2 hours after sunset or before sunrise, in clusters of a few days to about two weeks, then pause.",
    note: "The track on this globe is illustrative. Exact pass times and directions for your city come from heavens-above.com or NASA's Spot the Station.",
  },
};

export interface SkyCity {
  name: string;
  lat: number;
  lon: number;
}

export const SKY_CITIES: SkyCity[] = [
  { name: "Brussels, BE", lat: 50.8503, lon: 4.3517 },
  { name: "Liège, BE", lat: 50.6326, lon: 5.5797 },
  { name: "Antwerp, BE", lat: 51.2194, lon: 4.4025 },
  { name: "Amsterdam, NL", lat: 52.3676, lon: 4.9041 },
  { name: "Paris, FR", lat: 48.8566, lon: 2.3522 },
  { name: "London, UK", lat: 51.5074, lon: -0.1278 },
  { name: "Berlin, DE", lat: 52.52, lon: 13.405 },
  { name: "New York, US", lat: 40.7128, lon: -74.006 },
  { name: "Cocoa Beach, US", lat: 28.3200, lon: -80.6076 },
];

export const DEFAULT_SKY_CITY = "Brussels, BE";

export interface SkyAlertPrefs {
  city: string;
  starlink: boolean;
  iss: boolean;
}

export const DEFAULT_SKY_PREFS: SkyAlertPrefs = { city: DEFAULT_SKY_CITY, starlink: false, iss: false };

export function normalizeSkyPrefs(raw: unknown): SkyAlertPrefs {
  const value = (raw && typeof raw === "object" ? raw : {}) as Partial<SkyAlertPrefs>;
  const city = typeof value.city === "string" && value.city.trim() ? value.city.trim().slice(0, 60) : DEFAULT_SKY_CITY;
  return { city, starlink: value.starlink === true, iss: value.iss === true };
}

export function findSkyCity(name: string): SkyCity | null {
  const key = name.trim().toLowerCase();
  return SKY_CITIES.find((city) => city.name.toLowerCase() === key || city.name.split(",")[0].toLowerCase() === key) ?? null;
}

/** Live pass-prediction links; uses coordinates when the city is a known preset. */
export function skyLinks(id: OrbitObjectId, cityName: string): { label: string; url: string }[] {
  const city = findSkyCity(cityName);
  const loc = city ? `lat=${city.lat}&lng=${city.lon}&loc=${encodeURIComponent(city.name.split(",")[0])}&alt=0&tz=UCT` : "";
  if (id === "iss") {
    return [
      { label: "Heavens-Above ISS passes", url: city ? `https://www.heavens-above.com/PassSummary.aspx?satid=25544&${loc}` : "https://www.heavens-above.com/" },
      { label: "NASA Spot the Station", url: "https://spotthestation.nasa.gov/" },
    ];
  }
  return [
    { label: "FindStarlink.com", url: "https://findstarlink.com/" },
    { label: "Heavens-Above", url: city ? `https://www.heavens-above.com/?${loc}` : "https://www.heavens-above.com/" },
  ];
}

export const SKY_ALERT_STATUS =
  "Saved on this device as your sky-watching preferences. StarGlobe does not compute exact pass times yet, so no automatic pass notifications are sent. Use the live trackers below for tonight's times.";
