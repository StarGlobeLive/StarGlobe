"use client";

import { countdownParts, pad2 } from "@starglobe/data";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

export function Countdown({ net, precision, className }: { net: string; precision: string; className?: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const id = window.setInterval(tick, media.matches ? 15000 : 1000);
    return () => window.clearInterval(id);
  }, []);

  if (now == null) return <div className={`num h-14 ${className ?? ""}`} />;
  const parts = countdownParts(net, now, precision);
  if (parts.coarse) {
    return (
      <p className={cn("num text-3xl font-medium tracking-tight", className)}>
        {parts.past ? "Window passed" : `${parts.days}d`}
        <span className="ml-2 align-middle font-mono text-xs tracking-[0.18em] text-mist">DATE ONLY</span>
      </p>
    );
  }
  const label = parts.past ? "T+" : "T-";
  return (
    <p className={cn("num text-4xl font-medium tracking-tight md:text-5xl", className)}>
      <span className="mr-2 font-mono text-sm text-cyan">{label}</span>
      {pad2(parts.days)}:{pad2(parts.hours)}:{pad2(parts.minutes)}:{pad2(parts.seconds)}
    </p>
  );
}
