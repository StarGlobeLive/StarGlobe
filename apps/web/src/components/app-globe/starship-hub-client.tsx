"use client";

import type { LaunchSummary } from "@starglobe/data";
import { useEffect, useState } from "react";
import { StarshipHubPanel } from "./hub-panels";

export function StarshipHubClient({ launches }: { launches: LaunchSummary[] }) {
  // Clock starts after mount so the page can be prerendered.
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return <StarshipHubPanel launches={launches} now={now} />;
}
