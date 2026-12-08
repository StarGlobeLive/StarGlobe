import type { HubLink } from "./starship-hub";

const SX_STARSHIP: HubLink = { label: "SpaceX: Starship", url: "https://www.spacex.com/vehicles/starship/" };
const WIKI_RAPTOR: HubLink = { label: "Wikipedia: SpaceX Raptor", url: "https://en.wikipedia.org/wiki/SpaceX_Raptor" };
const WIKI_STARSHIP: HubLink = { label: "Wikipedia: SpaceX Starship", url: "https://en.wikipedia.org/wiki/SpaceX_Starship" };
const sx = (n: number): HubLink => ({ label: `SpaceX Flight ${n} page`, url: `https://www.spacex.com/launches/${n === 1 ? "starship-flight-test" : `starship-flight-${n}`}/` });

export interface SpecRow {
  label: string;
  value: string;
}

export interface SpecGroup {
  title: string;
  subtitle: string;
  rows: SpecRow[];
}

/** Current (V3) vehicle, from SpaceX's Starship page. */
export const starshipSpecs: SpecGroup[] = [
  {
    title: "Full stack",
    subtitle: "Starship V3 + Super Heavy",
    rows: [
      { label: "Height", value: "124 m" },
      { label: "Diameter", value: "9 m" },
      { label: "Payload to LEO", value: "100+ t, fully reusable" },
      { label: "Engines", value: "39 Raptor (33 + 6)" },
      { label: "Propellant", value: "Liquid methane + liquid oxygen" },
    ],
  },
  {
    title: "Super Heavy",
    subtitle: "First stage (booster)",
    rows: [
      { label: "Height", value: "72 m" },
      { label: "Propellant", value: "3,650 t" },
      { label: "Thrust", value: "8,240 tf" },
      { label: "Engines", value: "33 Raptor: 13 centre (gimballed), 20 outer" },
      { label: "Recovery", value: "Return to launch site, catch by tower arms" },
    ],
  },
  {
    title: "Starship",
    subtitle: "Second stage (ship)",
    rows: [
      { label: "Height", value: "52 m" },
      { label: "Propellant", value: "1,600 t" },
      { label: "Thrust", value: "1,614 tf" },
      { label: "Engines", value: "3 sea-level Raptor + 3 Raptor Vacuum" },
      { label: "Recovery", value: "Heat-shield re-entry, flaps, flip, tower catch" },
    ],
  },
];
export const specsSource = SX_STARSHIP;

export interface RaptorRow {
  name: string;
  thrust: string;
  mass: string;
  notes: string;
}

/** Figures from SpaceX's 2024 Raptor comparison (thrust at sea level). */
export const raptorGenerations: RaptorRow[] = [
  { name: "Raptor 1", thrust: "185 tf", mass: "2,080 kg", notes: "Flew on the 2019–2021 hop prototypes (Starhopper, SN5–SN15)." },
  { name: "Raptor 2", thrust: "230 tf", mass: "1,630 kg", notes: "Simplified design for Flights 1–11; still needs a protective engine shroud." },
  { name: "Raptor 3", thrust: "280 tf (2024 target)", mass: "1,525 kg (1,720 kg incl. vehicle-side hardware)", notes: "Plumbing and sensors integrated into the engine, no heat shield needed. First flew on Flight 12." },
];
export const raptorSources = [WIKI_RAPTOR, SX_STARSHIP];

export interface BlockRow {
  name: string;
  flights: string;
  changes: string[];
}

/** Earlier-block figures are approximate and marked as such. */
export const blockEvolution: BlockRow[] = [
  {
    name: "Block 1 (V1)",
    flights: "Flights 1–6 (2023–2024)",
    changes: ["Raptor 2 on both stages", "Ship propellant about 1,200 t (approx.)", "Four booster grid fins", "Separate hot-stage ring added from Flight 2, jettisoned from Flight 4"],
  },
  {
    name: "Block 2 (V2)",
    flights: "Flights 7–11 (2025)",
    changes: ["Forward flaps made smaller and moved towards the leeward side", "Ship propellant about 1,500 t (approx.)", "Redesigned avionics and propellant feed system", "Booster reflights from Flight 9"],
  },
  {
    name: "Block 3 (V3)",
    flights: "Flights 12+ (2026)",
    changes: ["Raptor 3 on both stages", "Stack 124 m, about 1.2 m taller than V2", "Three larger grid fins (was four)", "Integrated hot-stage ring (no longer jettisoned)", "Ship 1,600 t / booster 3,650 t propellant", "Launches from Pad 2"],
  },
];
export const blockSources = [SX_STARSHIP, WIKI_STARSHIP];

export interface FlightUpdate {
  flight: number;
  hardware: string;
  software: string;
  source: HubLink;
}

/** What changed for each flight (hardware vs flight software / operations), from SpaceX's flight pages. */
export const flightUpdates: FlightUpdate[] = [
  { flight: 1, hardware: "First integrated stack: Booster 7, Ship 24, 33 Raptor 2 on the booster", software: "First integrated ascent; flight termination system", source: sx(1) },
  { flight: 2, hardware: "Hot-stage ring; electric thrust-vector control on all 33 booster Raptors", software: "Hot-staging sequence; booster boostback attempt", source: sx(2) },
  { flight: 3, hardware: "Payload door; propellant-transfer demonstration plumbing", software: "First booster landing burn attempt; Starlink re-entry telemetry", source: sx(3) },
  { flight: 4, hardware: "Hot-stage ring jettisoned after boostback", software: "Controlled descent and soft splashdown logic for both stages", source: sx(4) },
  { flight: 5, hardware: "Tower chopstick catch hardware on Pad 1", software: "Return-to-launch-site and catch with manual go/no-go", source: sx(5) },
  { flight: 6, hardware: "Heat-shield experiments (tiles removed in places)", software: "First in-space Raptor relight; steeper re-entry angle", source: sx(6) },
  { flight: 7, hardware: "First Block 2 ship: new flaps, more propellant, new avionics", software: "Starlink simulator deployment planned", source: sx(7) },
  { flight: 8, hardware: "Block 2 ship, fixes from Flight 7 (aft section, propellant lines)", software: "Repeat booster catch", source: sx(8) },
  { flight: 9, hardware: "First reflown booster (B14)", software: "Higher angle-of-attack booster descent, deterministic flip", source: sx(9) },
  { flight: 10, hardware: "Tile and heat-shield experiments, catch-fitting tests", software: "8 Starlink simulators deployed; booster engine-out landing test", source: sx(10) },
  { flight: 11, hardware: "Final V2 ship; second reflight of B15", software: "V3-style booster landing burn; dynamic banking re-entry", source: sx(11) },
  { flight: 12, hardware: "First V3 stack, Raptor 3, Pad 2", software: "20 simulators + 2 heat-shield-imaging Starlinks", source: sx(12) },
  { flight: 13, hardware: "Second V3 stack; first Starlink V3 satellites (20)", software: "In-space relight, heat-shield imaging", source: sx(13) },
  { flight: 14, hardware: "26 Starlink V3 satellites", software: "First orbit insertion and first deorbit burn", source: sx(14) },
  { flight: 15, hardware: "Ship catch on the Pad 2 tower", software: "Ship return from orbit to Starbase (~22 h, 14 orbits)", source: sx(15) },
];

/** Engineering diagrams drawn for StarGlobe (blueprint style). Simplified and not to exact scale in detail. */
const G = "#0b2a4a";
function grid(w: number, h: number, step = 20) {
  let out = `<rect x="0" y="0" width="${w}" height="${h}" fill="#04162b"/>`;
  for (let x = 0; x <= w; x += step) out += `<line x1="${x}" y1="0" x2="${x}" y2="${h}" stroke="${G}" stroke-width="${x % 100 === 0 ? 1 : 0.5}"/>`;
  for (let y = 0; y <= h; y += step) out += `<line x1="0" y1="${y}" x2="${w}" y2="${y}" stroke="${G}" stroke-width="${y % 100 === 0 ? 1 : 0.5}"/>`;
  return out;
}
const C = "#5fe6ff";
const T = (x: number, y: number, s: string, size = 11, anchor = "start", color = "#bff6ff") =>
  `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" font-family="Courier" text-anchor="${anchor}">${s}</text>`;
const callout = (x1: number, y1: number, x2: number, y2: number, label: string, sub?: string) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2 - 4}" y2="${y2}" stroke="${C}" stroke-width="0.8"/><circle cx="${x1}" cy="${y1}" r="2" fill="${C}"/>` +
  T(x2, y2 + 4, label) + (sub ? T(x2, y2 + 17, sub, 9, "start", "#7fb7c9") : "");

function stackSvg() {
  const W = 380;
  const H = 800;
  const cx = 120;
  const r = 26; // 9 m
  const m = 5.6; // px per metre
  const base = 742;
  const bTop = base - 72 * m; // 338.8
  const sTop = bTop - 52 * m; // 47.6
  let s = grid(W, H);
  // Booster body
  s += `<rect x="${cx - r}" y="${bTop}" width="${2 * r}" height="${base - bTop}" fill="none" stroke="${C}" stroke-width="1.6"/>`;
  const dome = bTop + 0.42 * (base - bTop);
  s += `<path d="M${cx - r} ${dome + 8} Q${cx} ${dome - 10} ${cx + r} ${dome + 8}" fill="none" stroke="${C}" stroke-width="1"/>`;
  s += `<line x1="${cx}" y1="${bTop + 20}" x2="${cx}" y2="${base - 12}" stroke="${C}" stroke-width="0.7" stroke-dasharray="4 3"/>`;
  // Booster engines
  for (let i = -3; i <= 3; i += 1) s += `<path d="M${cx + i * 7 - 3} ${base} L${cx + i * 7 - 5} ${base + 14} L${cx + i * 7 + 5} ${base + 14} L${cx + i * 7 + 3} ${base} Z" fill="none" stroke="${C}" stroke-width="0.8"/>`;
  // Grid fins (V3: three, two visible in profile)
  const gf = bTop + 22;
  s += `<rect x="${cx - r - 16}" y="${gf - 8}" width="14" height="16" fill="none" stroke="${C}"/><rect x="${cx + r + 2}" y="${gf - 8}" width="14" height="16" fill="none" stroke="${C}"/>`;
  for (let k = 1; k < 4; k += 1) s += `<line x1="${cx - r - 16 + k * 3.5}" y1="${gf - 8}" x2="${cx - r - 16 + k * 3.5}" y2="${gf + 8}" stroke="${C}" stroke-width="0.5"/><line x1="${cx + r + 2 + k * 3.5}" y1="${gf - 8}" x2="${cx + r + 2 + k * 3.5}" y2="${gf + 8}" stroke="${C}" stroke-width="0.5"/>`;
  // Catch hardpoints (booster)
  s += `<rect x="${cx - r - 5}" y="${gf + 16}" width="5" height="6" fill="${C}"/><rect x="${cx + r}" y="${gf + 16}" width="5" height="6" fill="${C}"/>`;
  // Hot-stage ring (integrated on V3)
  s += `<rect x="${cx - r}" y="${bTop - 14}" width="${2 * r}" height="14" fill="none" stroke="#ff8a3d" stroke-width="1.4"/>`;
  for (let k = 1; k < 8; k += 1) s += `<line x1="${cx - r + k * (2 * r / 8)}" y1="${bTop - 14}" x2="${cx - r + k * (2 * r / 8)}" y2="${bTop}" stroke="#ff8a3d" stroke-width="0.6"/>`;
  // Ship body and nose
  const shipBase = bTop - 14;
  const noseBase = sTop + 70;
  s += `<path d="M${cx - r} ${shipBase} L${cx - r} ${noseBase} Q${cx - r} ${sTop + 8} ${cx} ${sTop} Q${cx + r} ${sTop + 8} ${cx + r} ${noseBase} L${cx + r} ${shipBase}" fill="none" stroke="${C}" stroke-width="1.6"/>`;
  // Heat shield (windward side)
  s += `<path d="M${cx - r} ${shipBase - 6} L${cx - r} ${noseBase} Q${cx - r} ${sTop + 8} ${cx} ${sTop}" fill="none" stroke="#ffffff" stroke-width="4" stroke-opacity="0.35"/>`;
  // Tanks
  const sDome = shipBase - 0.45 * (shipBase - noseBase);
  s += `<path d="M${cx - r} ${sDome + 8} Q${cx} ${sDome - 10} ${cx + r} ${sDome + 8}" fill="none" stroke="${C}" stroke-width="1"/>`;
  s += `<rect x="${cx - 7}" y="${sTop + 34}" width="14" height="22" rx="6" fill="none" stroke="${C}" stroke-width="0.9"/>`;
  s += `<rect x="${cx - 7}" y="${sDome + 4}" width="14" height="18" rx="6" fill="none" stroke="${C}" stroke-width="0.9"/>`;
  // Payload bay line
  s += `<line x1="${cx - r}" y1="${noseBase + 14}" x2="${cx + r}" y2="${noseBase + 14}" stroke="${C}" stroke-width="0.6" stroke-dasharray="3 3"/>`;
  // Flaps
  s += `<path d="M${cx - r} ${sTop + 58} L${cx - r - 12} ${sTop + 66} L${cx - r - 12} ${sTop + 92} L${cx - r} ${sTop + 98} Z" fill="none" stroke="${C}"/><path d="M${cx + r} ${sTop + 58} L${cx + r + 12} ${sTop + 66} L${cx + r + 12} ${sTop + 92} L${cx + r} ${sTop + 98} Z" fill="none" stroke="${C}"/>`;
  s += `<path d="M${cx - r} ${shipBase - 62} L${cx - r - 18} ${shipBase - 52} L${cx - r - 18} ${shipBase - 12} L${cx - r} ${shipBase - 6} Z" fill="none" stroke="${C}"/><path d="M${cx + r} ${shipBase - 62} L${cx + r + 18} ${shipBase - 52} L${cx + r + 18} ${shipBase - 12} L${cx + r} ${shipBase - 6} Z" fill="none" stroke="${C}"/>`;
  // Ship catch pins
  s += `<rect x="${cx + r}" y="${sTop + 102}" width="6" height="5" fill="${C}"/>`;
  // Ship engines
  for (let i = -1; i <= 1; i += 1) s += `<path d="M${cx + i * 12 - 4} ${shipBase - 12} L${cx + i * 12 - 7} ${shipBase - 1} L${cx + i * 12 + 7} ${shipBase - 1} L${cx + i * 12 + 4} ${shipBase - 12} Z" fill="none" stroke="${C}" stroke-width="0.8"/>`;
  // Dimension lines
  const dx = 40;
  s += `<line x1="${dx}" y1="${sTop}" x2="${dx}" y2="${base}" stroke="#7fb7c9" stroke-width="0.8"/><line x1="${dx - 5}" y1="${sTop}" x2="${dx + 5}" y2="${sTop}" stroke="#7fb7c9"/><line x1="${dx - 5}" y1="${base}" x2="${dx + 5}" y2="${base}" stroke="#7fb7c9"/><line x1="${dx - 5}" y1="${shipBase}" x2="${dx + 5}" y2="${shipBase}" stroke="#7fb7c9"/>`;
  s += `<text x="${dx - 8}" y="${(sTop + base) / 2}" fill="#7fb7c9" font-size="10" font-family="Courier" text-anchor="middle" transform="rotate(-90 ${dx - 8} ${(sTop + base) / 2})">124 m STACK</text>`;
  s += T(dx + 8, (sTop + shipBase) / 2, "52 m", 10, "start", "#7fb7c9") + T(dx + 8, (bTop + base) / 2, "72 m", 10, "start", "#7fb7c9");
  s += `<line x1="${cx - r}" y1="${base + 26}" x2="${cx + r}" y2="${base + 26}" stroke="#7fb7c9" stroke-width="0.8"/>` + T(cx, base + 40, "9 m", 10, "middle", "#7fb7c9");
  // Callouts: anchor on the vehicle, labels spaced evenly down the right side
  const lx = 214;
  const ship: [number, number, string, string?][] = [
    [cx + 4, sTop + 44, "HEADER TANK", "CH4 for landing (nose)"],
    [cx + r + 12, sTop + 78, "FORWARD FLAPS"],
    [cx + r + 6, sTop + 104, "CATCH PINS", "ship tower-catch points"],
    [cx + r - 2, noseBase + 14, "PAYLOAD BAY", "Starlink dispenser slot"],
    [cx - r - 2, noseBase + 70, "HEAT SHIELD", "hexagonal tiles, windward"],
    [cx + 10, sDome - 2, "MAIN TANKS", "LOX + CH4, common dome"],
    [cx + r + 18, shipBase - 34, "AFT FLAPS"],
    [cx + 12, shipBase - 6, "6 RAPTORS", "3 sea level + 3 vacuum"],
  ];
  const booster: [number, number, string, string?][] = [
    [cx + r, bTop - 7, "HOT-STAGE RING", "vents ship engine exhaust"],
    [cx + r + 16, gf, "GRID FINS", "3 on V3, steer descent"],
    [cx + r + 5, gf + 19, "CATCH HARDPOINTS", "booster rides on chopsticks"],
    [cx + 6, dome - 60, "METHANE TANK"],
    [cx + 1, dome + 30, "CH4 DOWNCOMER", "feeds engines through LOX"],
    [cx + 6, dome + 120, "LIQUID OXYGEN TANK"],
    [cx + 14, base + 8, "33 RAPTORS", "13 gimballed + 20 fixed"],
  ];
  ship.forEach(([x, y, label, sub], i) => {
    s += callout(x, y, lx, 52 + i * ((shipBase - 40 - 52) / (ship.length - 1)), label, sub);
  });
  booster.forEach(([x, y, label, sub], i) => {
    s += callout(x, y, lx, shipBase + 4 + i * ((base - 6 - shipBase - 4) / (booster.length - 1)), label, sub);
  });
  s += T(14, 22, "STARSHIP V3 / SUPER HEAVY  ·  STACK CUTAWAY", 11, "start", "#5fe6ff");
  s += T(W - 10, H - 10, "STARGLOBE · SIMPLIFIED, NOT TO EXACT SCALE", 8, "end", "#5a8aa0");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${s}</svg>`;
}

function enginesSvg() {
  const W = 380;
  const H = 300;
  let s = grid(W, H);
  const ring = (cx: number, cy: number, radius: number, count: number, size: number, color: string, offset = 0) => {
    let out = "";
    for (let i = 0; i < count; i += 1) {
      const a = offset + (i / count) * Math.PI * 2;
      const x = cx + radius * Math.cos(a);
      const y = cy + radius * Math.sin(a);
      out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${size}" fill="none" stroke="${color}" stroke-width="1.1"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(size * 0.35).toFixed(1)}" fill="${color}" fill-opacity="0.5"/>`;
    }
    return out;
  };
  const bx = 112;
  const by = 160;
  s += `<circle cx="${bx}" cy="${by}" r="92" fill="none" stroke="${C}" stroke-width="1.6"/>`;
  s += ring(bx, by, 80, 20, 8, "#7fb7c9");
  s += ring(bx, by, 46, 10, 8, "#ff8a3d", Math.PI / 10);
  s += ring(bx, by, 14, 3, 8, "#ff3348", -Math.PI / 2);
  s += T(bx, 50, "SUPER HEAVY · 33", 11, "middle", "#5fe6ff");
  const sx = 296;
  const sy = 160;
  s += `<circle cx="${sx}" cy="${sy}" r="58" fill="none" stroke="${C}" stroke-width="1.6"/>`;
  s += ring(sx, sy, 15, 3, 9, "#ff3348", -Math.PI / 2);
  s += ring(sx, sy, 38, 3, 16, "#7fb7c9", Math.PI / 2);
  s += T(sx, 82, "STARSHIP · 6", 11, "middle", "#5fe6ff");
  s += `<circle cx="20" cy="272" r="5" fill="none" stroke="#ff3348"/>` + T(30, 276, "inner, gimballed", 9);
  s += `<circle cx="132" cy="272" r="5" fill="none" stroke="#ff8a3d"/>` + T(142, 276, "middle ring, gimballed", 9);
  s += `<circle cx="20" cy="290" r="5" fill="none" stroke="#7fb7c9"/>` + T(30, 294, "outer ring fixed / ship: Raptor Vacuum", 9);
  s += T(14, 22, "ENGINE LAYOUT · VIEW FROM BELOW", 11, "start", "#5fe6ff");
  s += T(296, 250, "3 sea level (centre)", 9, "middle") + T(296, 262, "3 vacuum (outer)", 9, "middle");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${s}</svg>`;
}

export const STACK_SVG = stackSvg();
export const ENGINES_SVG = enginesSvg();
export const DIAGRAMS = [
  { id: "stack", title: "Stack cutaway", svg: STACK_SVG, width: 380, height: 800 },
  { id: "engines", title: "Engine layout", svg: ENGINES_SVG, width: 380, height: 300 },
] as const;
