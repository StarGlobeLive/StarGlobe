"use client";

import { useEffect, useState } from "react";

export interface ScreenLabel {
  id: string;
  siteId: string;
  name: string;
  x: number;
  y: number;
  anchorX: number;
  anchorY: number;
  opacity: number;
  hot: boolean;
  cluster: boolean;
  leader: boolean;
}

let current: ScreenLabel[] = [];
const subs = new Set<(labels: ScreenLabel[]) => void>();

export function publishLabels(labels: ScreenLabel[]) {
  current = labels;
  subs.forEach((fn) => fn(labels));
}

export function useScreenLabels() {
  const [labels, setLabels] = useState(current);
  useEffect(() => {
    subs.add(setLabels);
    setLabels(current);
    return () => {
      subs.delete(setLabels);
    };
  }, []);
  return labels;
}
