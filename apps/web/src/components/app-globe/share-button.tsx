"use client";

import { launchShareText, launchShareUrl, t, type LaunchSummary } from "@starglobe/data";
import { useState } from "react";

/** Share a launch page (its OG image is the countdown card): native share sheet, else copy the link. */
export function ShareLaunchButton({ launch, label = "Share", className = "" }: { launch: LaunchSummary; label?: string; className?: string }) {
  const [done, setDone] = useState<string | null>(null);
  async function share() {
    const url = launchShareUrl(launch, window.location.origin);
    const text = launchShareText(launch);
    try {
      if (navigator.share) {
        await navigator.share({ title: launch.name, text, url });
        return;
      }
      await navigator.clipboard.writeText(text + " " + url);
      setDone("✓");
      setTimeout(() => setDone(null), 1800);
    } catch {
      // cancelled
    }
  }
  return (
    <button type="button" onClick={share} aria-label={t(label)} className={"rounded-full border border-cyan/60 px-3 py-2 text-sm text-cyan hover:bg-cyan/10 " + className}>
      {done ?? "⤴"} {t(label)}
    </button>
  );
}
