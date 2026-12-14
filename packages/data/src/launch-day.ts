import type { LaunchSummary } from "./types";
import { t } from "./i18n";

/** All user-facing copy for launch-day alerts and the banner (one place, ready for translation). */
export const LAUNCH_DAY_TEXT = {
  get notifyMe() {
    return t("Notify me");
  },
  get notifying() {
    return t("Notifying");
  },
  get suggested() {
    return t("Suggested");
  },
  get suggestedHint() {
    return t("Starship flight: alerts suggested");
  },
  get needPrecise() {
    return t("Alerts unlock when the NET is down to the hour.");
  },
  get bannerKicker() {
    return t("LAUNCH DAY");
  },
  get offsetsLine() {
    return t("T-24h · T-1h · T-10 min · liftoff");
  },
  scrubDetail: (newNet: string) => t("Scrubbed. New NET {net}", { net: newNet }),
  get holdDetail() {
    return t("Countdown on hold");
  },
  get goDetail() {
    return t("Go for launch");
  },
  get tbcDetail() {
    return t("Time to be confirmed");
  },
  get liftoffDetail() {
    return t("Liftoff! Follow it live");
  },
  get doneDetail() {
    return t("Flight complete");
  },
  alertBody: (vehicle: string, pad: string) => t("{vehicle} from {pad}. Unofficial StarGlobe alert.", { vehicle, pad }),
  get webNotifyDenied() {
    return t("Browser notifications are blocked. The in-page banner still works.");
  },
  get webNotifyOpenOnly() {
    return t("Browser alerts fire while this page stays open.");
  },
} as const;

export type AlertOffsetId = "t24h" | "t1h" | "t10" | "t0";

/** Alert moments before NET (ms), with short labels for pills and notification titles. */
export const ALERT_OFFSETS: { id: AlertOffsetId; ms: number; label: string; title: string }[] = [
  { id: "t24h", ms: 24 * 3600_000, label: "T-24h", get title() { return t("T-24 hours"); } },
  { id: "t1h", ms: 3600_000, label: "T-1h", get title() { return t("T-1 hour"); } },
  { id: "t10", ms: 10 * 60_000, label: "T-10m", get title() { return t("T-10 minutes"); } },
  { id: "t0", ms: 0, get label() { return t("Liftoff"); }, get title() { return t("Liftoff"); } },
];

export type LaunchDayKind = "go" | "hold" | "scrub" | "tbc" | "liftoff" | "done";

export const LAUNCH_DAY_LABEL: Record<LaunchDayKind, string> = {
  go: "GO",
  hold: "HOLD",
  scrub: "SCRUB",
  get tbc() {
    return t("TBC");
  },
  get liftoff() {
    return t("LIFTOFF");
  },
  get done() {
    return t("DONE");
  },
};

/** What we remember about a launch's NET between refreshes, to spot scrubs (Launch Library has no scrub status). */
export interface NetMemory {
  net: string;
  prevNet?: string;
  changedAt?: number;
}

/** Updates the NET memory with the latest launches (keeps only the next few days). Pure; callers persist it. */
export function rememberNets(stored: Record<string, NetMemory>, launches: LaunchSummary[], now = Date.now()): Record<string, NetMemory> {
  const next: Record<string, NetMemory> = {};
  for (const launch of launches) {
    const net = Date.parse(launch.net);
    if (!Number.isFinite(net) || net < now - 6 * 3600_000 || net > now + 4 * 86400_000) continue;
    const old = stored[launch.id];
    if (old && old.net !== launch.net) next[launch.id] = { net: launch.net, prevNet: old.net, changedAt: now };
    else next[launch.id] = old ?? { net: launch.net };
  }
  return next;
}

export interface LaunchDayState {
  launch: LaunchSummary;
  kind: LaunchDayKind;
  label: string;
}

/** Launch-day state from the Launch Library status, plus scrub detection from a NET that slipped late in the count. */
export function launchDayState(launch: LaunchSummary, now = Date.now(), memory?: NetMemory): LaunchDayState | null {
  const net = Date.parse(launch.net);
  if (!Number.isFinite(net)) return null;
  const abbrev = launch.status.abbrev;
  const make = (kind: LaunchDayKind): LaunchDayState => ({ launch, kind, label: LAUNCH_DAY_LABEL[kind] });
  if (memory?.prevNet && memory.changedAt && now - memory.changedAt < 12 * 3600_000) {
    const prev = Date.parse(memory.prevNet);
    // The old NET was close (within 6 h of the change) and slipped by more than an hour: a scrub.
    if (Number.isFinite(prev) && prev - memory.changedAt < 6 * 3600_000 && net - prev > 3600_000) return make("scrub");
  }
  if (abbrev === "In Flight") return make("liftoff");
  if (["Success", "Failure", "Partial Failure"].includes(abbrev)) return now - net < 3 * 3600_000 ? make("done") : null;
  if (net < now - 2 * 3600_000 || net > now + 24 * 3600_000) return null;
  if (abbrev === "Hold") return make("hold");
  if (abbrev === "Go") return make("go");
  return make("tbc");
}

/** The launch-day banner pick: the soonest watched or Starship launch that has a launch-day state. */
export function pickLaunchDay(launches: LaunchSummary[], watched: ReadonlySet<string>, memory: Record<string, NetMemory>, now = Date.now()): LaunchDayState | null {
  const ordered = launches.slice().sort((a, b) => Date.parse(a.net) - Date.parse(b.net));
  for (const launch of ordered) {
    if (!watched.has(launch.id) && launch.vehicle.family !== "starship") continue;
    const state = launchDayState(launch, now, memory[launch.id]);
    if (state) return state;
  }
  return null;
}

/** Starship flights are pre-suggested for alerts. */
export function alertsSuggested(launch: Pick<LaunchSummary, "vehicle">) {
  return launch.vehicle.family === "starship";
}

export function preciseForAlerts(launch: Pick<LaunchSummary, "netPrecision" | "net">) {
  return (launch.netPrecision === "SEC" || launch.netPrecision === "MIN" || launch.netPrecision === "HR") && Number.isFinite(Date.parse(launch.net));
}
