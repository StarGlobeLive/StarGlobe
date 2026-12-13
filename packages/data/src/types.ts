export type VehicleFamily = "starship" | "falcon-heavy" | "falcon-9" | "falcon-1" | "other";

export interface LaunchStatus {
  id: number | null;
  name: string;
  abbrev: string;
}

export interface PadSummary {
  id: number;
  name: string;
  locationName: string;
  countryCode: string | null;
  latitude: number;
  longitude: number;
  description: string | null;
  mapImage: string | null;
  wikiUrl: string | null;
  infoUrl: string | null;
  totalLaunchCount: number | null;
}

export interface LaunchSummary {
  id: string;
  slug: string;
  name: string;
  missionName: string;
  missionDescription: string | null;
  missionType: string | null;
  orbit: string | null;
  orbitAbbrev: string | null;
  status: LaunchStatus;
  net: string;
  netPrecision: string;
  windowStart: string | null;
  windowEnd: string | null;
  probability: number | null;
  webcastLive: boolean;
  image: string | null;
  infographic: string | null;
  hashtag: string | null;
  provider: string;
  customers: string[];
  vehicle: {
    configId: number | null;
    name: string;
    fullName: string;
    family: VehicleFamily;
    variant: string | null;
  };
  pad: PadSummary;
  prototype: boolean;
  dragon: boolean;
  /** Flight Log replays: a pre-built ship track (tSec on the replay clock) used instead of the generic model. */
  customTrack?: TrackPoint[];
  /** Flight Log replays: how this flight really ended, for the replay profile. */
  replayHint?: {
    endSec: number;
    boosterReturn: "catch" | "splash" | "lost" | "none";
    shipEnd: "splash" | "catch" | "lost";
    shipEndLabel: string;
    peakKm?: number;
  };
}

export interface BoosterFlight {
  serial: string;
  flights: number | null;
  flightNumber: number | null;
  reused: boolean | null;
  status: string | null;
  image: string | null;
  successfulLandings: number | null;
  attemptedLandings: number | null;
  turnaroundDays: number | null;
  landing: {
    attempt: boolean;
    success: boolean | null;
    description: string | null;
    type: string | null;
    location: string | null;
    downrangeKm: number | null;
  } | null;
}

export interface PayloadInfo {
  name: string;
  type: string | null;
  massKg: number | null;
  orbit: string | null;
  description: string | null;
  customers: string[];
}

export interface SpacecraftInfo {
  name: string;
  serial: string | null;
  config: string | null;
  description: string | null;
  image: string | null;
  flights: number | null;
  landingDescription: string | null;
  landingSuccess: boolean | null;
}

export interface Webcast {
  url: string;
  title: string;
  publisher: string | null;
  type: string | null;
  featureImage: string | null;
  official: boolean;
}

export interface LaunchDetail extends LaunchSummary {
  failreason: string | null;
  holdreason: string | null;
  weatherConcerns: string | null;
  flightclubUrl: string | null;
  updates: { comment: string; createdOn: string; infoUrl: string | null }[];
  timeline: { abbrev: string; description: string; relativeTime: string }[];
  vidUrls: Webcast[];
  infoUrls: { url: string; title: string; source: string | null }[];
  patches: { name: string; imageUrl: string }[];
  boosters: BoosterFlight[];
  spacecraft: SpacecraftInfo | null;
  payloads: PayloadInfo[];
  programs: string[];
  track: TrackPoint[];
  trajectoryNote: string;
  azimuthDeg: number | null;
  inclinationDeg: number | null;
  trajectoryKind: string | null;
  overflown: { name: string; iso: string }[];
}

export interface TrackPoint {
  lat: number;
  lon: number;
  altKm: number;
  tSec: number;
}

export interface Launcher {
  id: number;
  serial: string;
  status: string;
  flights: number;
  flightProven: boolean;
  details: string | null;
  image: string | null;
  family: VehicleFamily;
  configName: string;
  firstLaunch: string | null;
  lastLaunch: string | null;
}

export interface Article {
  id: number;
  title: string;
  url: string;
  image: string | null;
  newsSite: string;
  summary: string;
  publishedAt: string;
  featured: boolean;
}

export interface Catalog {
  fetchedAt: string;
  source: "live" | "snapshot";
  launches: LaunchSummary[];
  launchers: Launcher[];
  news: Article[];
  starshipNews: Article[];
}

export interface LaunchSite {
  id: string;
  name: string;
  region: string;
  latitude: number;
  longitude: number;
  description: string | null;
  pads: {
    id: number;
    name: string;
    description: string | null;
    totalLaunchCount: number | null;
  }[];
}
