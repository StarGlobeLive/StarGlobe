import type { LaunchSummary } from "./types";
import { t, uiLocale } from "./i18n";

const COARSE_YEAR = new Set(["Y", "FY", "DEC", "H1", "H2"]);
const COARSE_MONTH = new Set(["M", "Q1", "Q2", "Q3", "Q4"]);

export function formatWhen(launch: Pick<LaunchSummary, "net" | "netPrecision">, timeZone?: string): string {
  const date = new Date(launch.net);
  if (Number.isNaN(date.getTime())) return t("Date pending");
  if (COARSE_YEAR.has(launch.netPrecision)) {
    if (launch.netPrecision === "H1") return t("First half of {y}", { y: date.getUTCFullYear() });
    if (launch.netPrecision === "H2") return t("Second half of {y}", { y: date.getUTCFullYear() });
    if (launch.netPrecision === "FY") return t("Fiscal year {y}", { y: date.getUTCFullYear() });
    if (launch.netPrecision === "DEC") return t("Around the {y}s", { y: date.getUTCFullYear() });
    return String(date.getUTCFullYear());
  }
  if (COARSE_MONTH.has(launch.netPrecision)) {
    const month = new Intl.DateTimeFormat(uiLocale(), { month: "long", year: "numeric", timeZone: "UTC" }).format(date);
    if (launch.netPrecision.startsWith("Q")) return `${launch.netPrecision.replace("Q", "Q")} ${date.getUTCFullYear()}`;
    return `NET ${month}`;
  }
  if (launch.netPrecision === "DAY") {
    return new Intl.DateTimeFormat(uiLocale(), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(date);
  }
  return new Intl.DateTimeFormat(uiLocale(), {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: timeZone ?? "UTC",
    timeZoneName: "short",
  }).format(date);
}

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  past: boolean;
  totalSec: number;
  coarse: boolean;
}

export function countdownParts(net: string, now = Date.now(), precision = "MIN"): CountdownParts {
  const target = Date.parse(net);
  const delta = Math.round((target - now) / 1000);
  const past = delta < 0;
  const abs = Math.abs(delta);
  const coarse = precision === "DAY" || COARSE_YEAR.has(precision) || COARSE_MONTH.has(precision);
  return {
    days: Math.floor(abs / 86400),
    hours: Math.floor((abs % 86400) / 3600),
    minutes: Math.floor((abs % 3600) / 60),
    seconds: abs % 60,
    past,
    totalSec: delta,
    coarse,
  };
}

export function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatRelativeTimeline(value: string): string {
  if (!value || value === "P0D") return "T-0";
  const negative = value.trim().startsWith("-");
  const match = value
    .trim()
    .replace(/^-/, "")
    .match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!match) return value;
  const days = Number(match[1] ?? 0);
  const hours = Number(match[2] ?? 0);
  const minutes = Number(match[3] ?? 0);
  const seconds = Number(match[4] ?? 0);
  const total = ((days * 24 + hours) * 60 + minutes) * 60 + seconds;
  const sign = negative || total === 0 ? "T-" : "T+";
  const mm = Math.floor(Math.abs(total) / 60);
  const ss = Math.abs(total) % 60;
  if (mm >= 60) {
    const hh = Math.floor(mm / 60);
    return `${sign}${hh}:${String(mm % 60).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
  }
  return `${sign}${mm}:${String(ss).padStart(2, "0")}`;
}

export function youtubeId(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes("youtu.be")) return parsed.pathname.split("/").filter(Boolean)[0] ?? null;
    if (parsed.hostname.includes("youtube.com")) {
      return parsed.searchParams.get("v") ?? parsed.pathname.split("/").filter((part) => part && part !== "embed" && part !== "shorts").pop() ?? null;
    }
  } catch {
    return null;
  }
  return null;
}

export function missionShortName(name: string): string {
  const parts = name.split("|").map((part) => part.trim()).filter(Boolean);
  return parts.length > 1 ? parts.slice(1).join(" · ") : name;
}
