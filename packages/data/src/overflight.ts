import countries from "../geo/countries.json";

export interface CountryPoly {
  name: string;
  iso: string;
  bbox: [number, number, number, number];
  rings: number[][][];
}

export const COUNTRIES = countries as CountryPoly[];

function pointInRing(lon: number, lat: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersects = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi || 1e-12) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

export function countryAt(lon: number, lat: number): CountryPoly | null {
  for (const country of COUNTRIES) {
    const [minLon, minLat, maxLon, maxLat] = country.bbox;
    if (lon < minLon || lon > maxLon || lat < minLat || lat > maxLat) continue;
    let inside = false;
    for (const ring of country.rings) {
      if (pointInRing(lon, lat, ring)) inside = !inside;
    }
    if (inside) return country;
  }
  return null;
}

export function countriesAlong(points: { lat: number; lon: number }[]): { name: string; iso: string }[] {
  const hits: { name: string; iso: string }[] = [];
  const seen = new Set<string>();
  const step = Math.max(1, Math.floor(points.length / 160));
  for (let i = 0; i < points.length; i += step) {
    const point = points[i];
    const country = countryAt(point.lon, point.lat);
    if (!country) continue;
    const key = `${country.iso}:${country.name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    hits.push({ name: country.name, iso: country.iso });
  }
  return hits;
}
