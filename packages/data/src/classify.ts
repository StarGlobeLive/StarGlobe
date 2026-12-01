import type { VehicleFamily } from "./types";

export function classifyVehicle(fullName: string, name = ""): VehicleFamily {
  const s = `${fullName} ${name}`.toLowerCase();
  if (s.includes("starship") || s.includes("super heavy")) return "starship";
  if (s.includes("falcon heavy")) return "falcon-heavy";
  if (s.includes("falcon 1")) return "falcon-1";
  if (s.includes("falcon")) return "falcon-9";
  return "other";
}

export function isPrototype(fullName: string, padName: string): boolean {
  return /prototype/i.test(fullName) || /suborbital pad/i.test(padName);
}

export function isDragonMission(name: string, spacecraftName?: string | null): boolean {
  const s = `${name} ${spacecraftName ?? ""}`.toLowerCase();
  return s.includes("dragon") || /\bcrew[-\s]?\d/.test(s) || /\bcrs\b/.test(s);
}

export function vehicleHue(family: VehicleFamily): "red" | "cyan" {
  return family === "starship" ? "red" : "cyan";
}
