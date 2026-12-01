"use client";

import { assessVisibility, type TrackPoint } from "@starglobe/data";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function VisibilityPanel({ track }: { track: TrackPoint[] }) {
  const [report, setReport] = useState<ReturnType<typeof assessVisibility> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function locate() {
    if (!track.length) {
      setError("No approximate track is available for this flight.");
      return;
    }
    if (!navigator.geolocation) {
      setError("This browser does not expose location.");
      return;
    }
    setPending(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setReport(assessVisibility(position.coords.latitude, position.coords.longitude, track));
        setPending(false);
      },
      () => {
        setPending(false);
        setError("Location permission was denied. Nothing was stored.");
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    );
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <p className="font-mono text-[10px] tracking-[0.22em] text-mist">VISIBLE FROM YOUR LOCATION</p>
      <p className="mt-2 text-sm leading-relaxed text-white/75">
        Optional and on-device. StarGlobe compares your position with the approximate ground track and then forgets the coordinates.
      </p>
      <Button type="button" variant="ghost" size="sm" className="mt-3" onClick={locate} disabled={pending}>
        {pending ? "Locating…" : "Check visibility"}
      </Button>
      {error ? <p className="mt-3 text-sm text-flare">{error}</p> : null}
      {report ? (
        <div className="mt-3">
          <p className="text-lg text-cyan">{report.headline}</p>
          <p className="mt-1 text-sm leading-relaxed text-white/75">{report.detail}</p>
        </div>
      ) : null}
    </div>
  );
}
