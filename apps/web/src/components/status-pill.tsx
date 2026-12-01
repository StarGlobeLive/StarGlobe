import { cn } from "@/lib/cn";

const tones: Record<string, string> = {
  Go: "border-cyan/50 text-cyan",
  Success: "border-emerald-300/40 text-emerald-200",
  Failure: "border-flare/50 text-flare",
  "Partial Failure": "border-orange-300/50 text-orange-200",
  "In Flight": "border-cyan text-white",
  TBC: "border-amber-200/40 text-amber-100",
  TBD: "border-white/15 text-mist",
  Hold: "border-amber-200/40 text-amber-100",
};

export function StatusPill({ abbrev, className }: { abbrev: string; className?: string }) {
  return (
    <span className={cn("rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.16em]", tones[abbrev] ?? tones.TBD, className)}>
      {abbrev}
    </span>
  );
}
