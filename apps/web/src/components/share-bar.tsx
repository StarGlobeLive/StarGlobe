"use client";

import { missionShortName, type LaunchSummary } from "@starglobe/data";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function ShareBar({ launch }: { launch: LaunchSummary }) {
  const [note, setNote] = useState<string | null>(null);
  async function share() {
    const url = `${window.location.origin}/launches/${launch.slug}`;
    const text = `${missionShortName(launch.name)} from ${launch.pad.name}. Track it on StarGlobe.`;
    try {
      if (navigator.share) {
        await navigator.share({ title: launch.name, text, url });
        setNote("Share sheet opened");
        return;
      }
      await navigator.clipboard.writeText(`${text} ${url}`);
      setNote("Link copied");
    } catch {
      setNote("Share cancelled");
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="button" variant="ghost" size="sm" onClick={share}>
        Share launch
      </Button>
      {note ? <span className="font-mono text-xs text-mist">{note}</span> : null}
    </div>
  );
}
