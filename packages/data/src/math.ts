const DEG = Math.PI / 180;

export function wrapLon(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = (lat2 - lat1) * DEG;
  const dLon = (lon2 - lon1) * DEG;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * DEG) * Math.cos(lat2 * DEG) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Destination point given a bearing (degrees from north) and angular distance in radians. */
export function destinationPoint(
  latDeg: number,
  lonDeg: number,
  bearingDeg: number,
  distanceRad: number,
): { lat: number; lon: number } {
  const lat1 = latDeg * DEG;
  const lon1 = lonDeg * DEG;
  const brg = bearingDeg * DEG;
  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(distanceRad) +
      Math.cos(lat1) * Math.sin(distanceRad) * Math.cos(brg),
  );
  const lon2 =
    lon1 +
    Math.atan2(
      Math.sin(brg) * Math.sin(distanceRad) * Math.cos(lat1),
      Math.cos(distanceRad) - Math.sin(lat1) * Math.sin(lat2),
    );
  return { lat: lat2 / DEG, lon: wrapLon(lon2 / DEG) };
}

export function launchAzimuthDeg(latDeg: number, inclDeg: number, south: boolean): number {
  const lat = latDeg * DEG;
  const incl = inclDeg * DEG;
  const ratio = Math.cos(incl) / Math.max(0.2, Math.cos(lat));
  const clamped = Math.max(-1, Math.min(1, ratio));
  const acute = (Math.asin(clamped) / DEG + 360) % 360;
  const obtuse = (180 - Math.asin(clamped) / DEG + 360) % 360;
  const dist = (a: number, b: number) => {
    const d = Math.abs(a - b) % 360;
    return Math.min(d, 360 - d);
  };
  if (south) return dist(obtuse, 180) <= dist(acute, 180) ? obtuse : acute;
  const east = [acute, obtuse].filter((z) => z >= 15 && z <= 165);
  if (east.length) return Math.min(...east);
  return acute;
}

export function isoDurationToSeconds(value: string | null | undefined): number | null {
  if (!value) return null;
  const negative = value.trim().startsWith("-");
  const match = value
    .trim()
    .replace(/^-/, "")
    .match(/^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/);
  if (!match) return null;
  const days = Number(match[1] ?? 0);
  const hours = Number(match[2] ?? 0);
  const minutes = Number(match[3] ?? 0);
  const seconds = Number(match[4] ?? 0);
  const total = ((days * 24 + hours) * 60 + minutes) * 60 + seconds;
  return negative ? -total : total;
}
