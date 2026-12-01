"use client";

import { useEffect, useState } from "react";

export interface ScreenLabel {
  id: string;
  name: string;
  x: number;
  y: number;
  visible: boolean;
  hot: boolean;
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
