import { useEffect, useState } from "react";

export interface MobileLabel {
  id: string;
  name: string;
  x: number;
  y: number;
  opacity: number;
  hot: boolean;
}

let current: MobileLabel[] = [];
const subs = new Set<(labels: MobileLabel[]) => void>();

export function publishMobileLabels(labels: MobileLabel[]) {
  current = labels;
  subs.forEach((fn) => fn(labels));
}

export function useMobileLabels() {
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
