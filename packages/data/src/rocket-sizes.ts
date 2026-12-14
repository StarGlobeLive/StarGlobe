import { uiLocale } from "./i18n";
import type { HubLink } from "./starship-hub";

/**
 * Rocket size comparison. Figures checked 13 Dec 2026 on each rocket's Wikipedia infobox and, for
 * Starship, SpaceX's vehicle page (V3: 124 m, 8,240 tf booster thrust, 100+ t reusable to orbit).
 * Liftoff thrust is first-stage sea-level thrust (with boosters where they light at liftoff).
 */
export interface RocketSpec {
  id: string;
  name: string;
  maker: string;
  heightM: number;
  diameterM: number;
  liftoffThrustKn: number;
  thrustNote?: string;
  leoKg: number;
  leoNote: string;
  era: string;
  shape: "starship" | "saturn" | "n1" | "sls" | "glenn" | "heavy" | "falcon" | "ariane";
  color: string;
  source: HubLink;
}

const wiki = (page: string, label: string): HubLink => ({ label: "Wikipedia: " + label, url: "https://en.wikipedia.org/wiki/" + page });

export const rockets: RocketSpec[] = [
  { id: "starship", name: "Starship V3", maker: "SpaceX", heightM: 124, diameterM: 9, liftoffThrustKn: 80800, thrustNote: "8,240 tf, 33 Raptors", leoKg: 100000, leoNote: "100+ t, fully reusable", era: "First flight 2023 (V3: 2026)", shape: "starship", color: "#ffc78a", source: { label: "SpaceX: Starship", url: "https://www.spacex.com/vehicles/starship/" } },
  { id: "saturn-v", name: "Saturn V", maker: "NASA", heightM: 111, diameterM: 10, liftoffThrustKn: 33000, leoKg: 140000, leoNote: "140 t (expendable)", era: "13 launches, 1967–1973", shape: "saturn", color: "#e9f2f7", source: wiki("Saturn_V", "Saturn V") },
  { id: "n1", name: "N1", maker: "USSR", heightM: 105.3, diameterM: 17, liftoffThrustKn: 45780, thrustNote: "30 NK-15 engines", leoKg: 95000, leoNote: "95 t (design)", era: "4 launches, 1969–1972, all failed", shape: "n1", color: "#d7dde2", source: wiki("N1_(rocket)", "N1") },
  { id: "sls", name: "SLS Block 1", maker: "NASA", heightM: 98, diameterM: 8.4, liftoffThrustKn: 39000, leoKg: 95000, leoNote: "95 t (expendable)", era: "First flight 2022 (Artemis I)", shape: "sls", color: "#ff9a4a", source: wiki("Space_Launch_System", "Space Launch System") },
  { id: "new-glenn", name: "New Glenn", maker: "Blue Origin", heightM: 98, diameterM: 7, liftoffThrustKn: 19928, thrustNote: "7 BE-4", leoKg: 45000, leoNote: "45 t", era: "First flight 2025", shape: "glenn", color: "#b9c7ff", source: wiki("New_Glenn", "New Glenn") },
  { id: "falcon-heavy", name: "Falcon Heavy", maker: "SpaceX", heightM: 70, diameterM: 3.7, liftoffThrustKn: 22820, thrustNote: "27 Merlin", leoKg: 63800, leoNote: "63.8 t expendable", era: "First flight 2018", shape: "heavy", color: "#7ef0ff", source: wiki("Falcon_Heavy", "Falcon Heavy") },
  { id: "falcon-9", name: "Falcon 9", maker: "SpaceX", heightM: 69.8, diameterM: 3.7, liftoffThrustKn: 7607, thrustNote: "9 Merlin", leoKg: 22800, leoNote: "22.8 t expendable, 17.5 t with droneship landing", era: "Block 5 since 2018", shape: "falcon", color: "#7ef0ff", source: wiki("Falcon_9", "Falcon 9") },
  { id: "ariane-6", name: "Ariane 64", maker: "ArianeGroup / ESA", heightM: 63, diameterM: 5.4, liftoffThrustKn: 19120, thrustNote: "4 P120C boosters, plus the Vulcain 2.1 core engine", leoKg: 21650, leoNote: "21.65 t", era: "Ariane 6 first flight 2024", shape: "ariane", color: "#9fe1b4", source: wiki("Ariane_6", "Ariane 6") },
];

/** Statue of Liberty, ground to torch (with pedestal): a familiar yardstick. */
export const SIZE_REFERENCE = { label: "Statue of Liberty", heightM: 93 };

function nose(cx: number, top: number, w: number, h: number) {
  return "M" + (cx - w / 2) + " " + (top + h) + " Q" + (cx - w / 2) + " " + top + " " + cx + " " + top + " Q" + (cx + w / 2) + " " + top + " " + (cx + w / 2) + " " + (top + h) + " Z";
}

function silhouette(rocket: RocketSpec, cx: number, ground: number, k: number): string {
  const h = rocket.heightM * k;
  const top = ground - h;
  const c = rocket.color;
  const body = (x: number, y: number, w: number, hh: number, fill = c, op = 0.9) => '<rect x="' + (x - w / 2).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + hh.toFixed(1) + '" fill="' + fill + '" fill-opacity="' + op + '"/>';
  const cone = (x: number, y: number, w: number, hh: number) => '<path d="' + nose(x, y, w, hh) + '" fill="' + c + '" fill-opacity="0.95"/>';
  const d = Math.max(4, rocket.diameterM * k);
  switch (rocket.shape) {
    case "starship": {
      const nh = d * 2.2;
      return cone(cx, top, d, nh) + body(cx, top + nh, d, h - nh, c, 0.92) + body(cx, top + h * 0.42, d + 1, 1.2, "#03060c", 1) +
        '<path d="M' + (cx - d / 2) + " " + (top + nh * 0.6) + " l-" + (d * 0.28) + " " + d * 0.6 + " l" + d * 0.28 + " " + d * 0.2 + ' Z" fill="' + c + '"/>' +
        '<path d="M' + (cx + d / 2) + " " + (top + nh * 0.6) + " l" + d * 0.28 + " " + d * 0.6 + " l-" + d * 0.28 + " " + d * 0.2 + ' Z" fill="' + c + '"/>';
    }
    case "saturn": {
      const w1 = d, w3 = d * 0.66;
      const esc = h * 0.09;
      return body(cx, top, 1.2, esc) + cone(cx, top + esc, w3 * 0.7, h * 0.06) + body(cx, top + esc + h * 0.06, w3, h * 0.25) + body(cx, top + h * 0.4, w1, h * 0.22) + body(cx, top + h * 0.62, w1, h * 0.38) +
        body(cx, top + h * 0.62, w1, 1.2, "#03060c", 1) + body(cx, top + h * 0.4, w1, 1.2, "#03060c", 1);
    }
    case "n1": {
      const wb = d;
      const parts: string[] = [cone(cx, top, wb * 0.25, h * 0.12), body(cx, top + h * 0.12, wb * 0.3, h * 0.2)];
      parts.push('<path d="M' + (cx - wb * 0.15) + " " + (top + h * 0.32) + " L" + (cx - wb / 2) + " " + ground + " L" + (cx + wb / 2) + " " + ground + " L" + (cx + wb * 0.15) + " " + (top + h * 0.32) + ' Z" fill="' + c + '" fill-opacity="0.88"/>');
      return parts.join("");
    }
    case "sls": {
      const core = d;
      const srb = d * 0.44;
      const srbH = h * 0.55;
      return cone(cx, top, core * 0.45, h * 0.12) + body(cx, top + h * 0.12, core * 0.55, h * 0.2, "#e9f2f7") + body(cx, top + h * 0.32, core, h * 0.68) +
        cone(cx - core / 2 - srb / 2, ground - srbH, srb, srb * 1.6) + body(cx - core / 2 - srb / 2, ground - srbH + srb * 1.6, srb, srbH - srb * 1.6, "#e9f2f7") +
        cone(cx + core / 2 + srb / 2, ground - srbH, srb, srb * 1.6) + body(cx + core / 2 + srb / 2, ground - srbH + srb * 1.6, srb, srbH - srb * 1.6, "#e9f2f7");
    }
    case "heavy": {
      const side = h * 0.6;
      return cone(cx, top, d, d * 2.6) + body(cx, top + d * 2.6, d, h - d * 2.6) +
        cone(cx - d, ground - side, d, d * 1.2) + body(cx - d, ground - side + d * 1.2, d, side - d * 1.2) +
        cone(cx + d, ground - side, d, d * 1.2) + body(cx + d, ground - side + d * 1.2, d, side - d * 1.2);
    }
    case "ariane": {
      const srb = d * 0.4;
      const srbH = h * 0.32;
      return cone(cx, top, d, d * 2) + body(cx, top + d * 2, d, h - d * 2) +
        [-1, 1].map((side) => cone(cx + side * (d / 2 + srb / 2), ground - srbH, srb, srb * 1.8) + body(cx + side * (d / 2 + srb / 2), ground - srbH + srb * 1.8, srb, srbH - srb * 1.8)).join("");
    }
    case "glenn":
      return cone(cx, top, d, d * 2.4) + body(cx, top + d * 2.4, d, h - d * 2.4);
    default:
      return cone(cx, top, d, d * 2.8) + body(cx, top + d * 2.8, d, h - d * 2.8);
  }
}

/** All rockets side by side, to one scale, as an SVG string (shared by web and mobile). */
export function rocketCompareSvg(list: RocketSpec[] = rockets): string {
  const k = 2; // px per metre
  const slot = 64;
  const left = 34;
  const width = left + slot * (list.length + 1) + 6;
  const ground = 140 * k / 1 + 26;
  const heightPx = ground + 34;
  const out: string[] = [];
  out.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + width + " " + heightPx + '" font-family="Menlo, monospace">');
  for (let m = 0; m <= 140; m += 20) {
    const y = ground - m * k;
    out.push('<line x1="' + left + '" x2="' + width + '" y1="' + y + '" y2="' + y + '" stroke="#7ef0ff" stroke-opacity="' + (m ? 0.12 : 0.5) + '" stroke-width="1"/>');
    out.push('<text x="' + (left - 4) + '" y="' + (y + 3) + '" fill="#93b0c4" font-size="8" text-anchor="end">' + m + "m</text>");
  }
  list.forEach((rocket, index) => {
    const cx = left + slot * index + slot / 2;
    out.push(silhouette(rocket, cx, ground, k));
    out.push('<text x="' + cx + '" y="' + (ground - rocket.heightM * k - 5) + '" fill="' + rocket.color + '" font-size="8.5" text-anchor="middle">' + Math.round(rocket.heightM) + " m</text>");
    out.push('<text x="' + cx + '" y="' + (ground + 12) + '" fill="#dbeaf3" font-size="8" text-anchor="middle">' + rocket.name.replace(" Block 1", "").replace(" V3", "") + "</text>");
  });
  // Statue of Liberty yardstick.
  const sx = left + slot * list.length + slot / 2;
  const sh = SIZE_REFERENCE.heightM * k;
  out.push('<rect x="' + (sx - 9) + '" y="' + (ground - sh * 0.5) + '" width="18" height="' + sh * 0.5 + '" fill="#5d7486"/>');
  out.push('<rect x="' + (sx - 4) + '" y="' + (ground - sh * 0.92) + '" width="8" height="' + sh * 0.42 + '" fill="#6fc2a8"/>');
  out.push('<circle cx="' + sx + '" cy="' + (ground - sh * 0.94) + '" r="3" fill="#6fc2a8"/>');
  out.push('<line x1="' + (sx + 3) + '" x2="' + (sx + 5) + '" y1="' + (ground - sh * 0.9) + '" y2="' + (ground - sh) + '" stroke="#ffc65a" stroke-width="2"/>');
  out.push('<text x="' + sx + '" y="' + (ground - sh - 5) + '" fill="#93b0c4" font-size="8.5" text-anchor="middle">93 m</text>');
  out.push('<text x="' + sx + '" y="' + (ground + 12) + '" fill="#93b0c4" font-size="8" text-anchor="middle">Liberty</text>');
  out.push("</svg>");
  return out.join("");
}

export function formatThrust(kn: number): string {
  return kn >= 10000 ? (kn / 1000).toFixed(1) + " MN" : kn.toLocaleString(uiLocale()) + " kN";
}

export function formatTonnes(kg: number): string {
  return (kg / 1000).toLocaleString(uiLocale(), { maximumFractionDigits: 1 }) + " t";
}
