import jpeg from "jpeg-js";

/**
 * Same-day cloud map for the globe: yesterday's (UTC) global VIIRS mosaics from NASA GIBS (public domain), turned
 * into a grey cloud-cover map with the same layout as /textures/clouds.jpg. Uses the M11-I2-I1 band combination,
 * where water clouds are near-white, snow/ice is strongly cyan and deserts are warm, so simple colour tests separate them.
 * Gaps (polar night, swath gaps) are filled from the bundled Blue Marble cloud map. Cached for a day on the CDN.
 */
export const runtime = "nodejs";
export const maxDuration = 60;

const W = 4096;
const H = 2048;
const LAYERS = ["VIIRS_NOAA20_CorrectedReflectance_BandsM11-I2-I1", "VIIRS_NOAA21_CorrectedReflectance_BandsM11-I2-I1"];

const gibsUrl = (layer: string, day: string) =>
  "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=" +
  layer +
  "&STYLES=&CRS=EPSG:4326&BBOX=-90,-180,90,180&WIDTH=" +
  W +
  "&HEIGHT=" +
  H +
  "&FORMAT=image/jpeg&TIME=" +
  day;

async function fetchJpeg(url: string, timeoutMs: number) {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok || !(response.headers.get("content-type") ?? "").includes("jpeg")) throw new Error("fetch " + response.status);
  const bytes = new Uint8Array(await response.arrayBuffer());
  return jpeg.decode(bytes, { useTArray: true, maxMemoryUsageInMB: 1024, formatAsRGBA: true });
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export async function GET(request: Request) {
  const url = new URL(request.url);
  const today = new Date().toISOString().slice(0, 10);
  const asked = url.searchParams.get("d") ?? today;
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked <= today && Date.parse(asked) > Date.now() - 30 * 86400000;
  const day = valid ? asked : today;
  // The asked day's mosaic is still being filled in; yesterday's is complete.
  const imagery = new Date(Date.parse(day) - 86400000).toISOString().slice(0, 10);
  const [staticMap, ...layers] = await Promise.allSettled([
    fetchJpeg(new URL("/textures/clouds.jpg", url).toString(), 20000),
    ...LAYERS.map((layer) => fetchJpeg(gibsUrl(layer, imagery), 25000)),
  ]);
  const live = layers.flatMap((item) => (item.status === "fulfilled" && item.value.width === W && item.value.height === H ? [item.value.data] : []));
  if (!live.length || staticMap.status !== "fulfilled" || staticMap.value.width !== W || staticMap.value.height !== H) {
    return new Response("clouds unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const base = staticMap.value;
  const cloud = new Float32Array(W * H);
  // Coverage on a coarse grid (64 px cells), blurred, so gaps blend smoothly into the fallback map.
  const GX = W / 64;
  const GY = H / 64;
  const cover = new Float32Array(GX * GY);
  let validCount = 0;
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const i = y * W + x;
      let best = 0;
      let seen = false;
      for (const data of live) {
        const r = data[i * 4]!;
        const g = data[i * 4 + 1]!;
        const b = data[i * 4 + 2]!;
        const mx = Math.max(r, g, b);
        if (mx <= 5) continue;
        seen = true;
        // Water clouds: bright in the visible/NIR and a little darker in SWIR (slightly cyan-white, r < b).
        // Deserts are warm (r >= b); snow and sea ice are strongly cyan (very low SWIR, high saturation).
        const sat = (mx - Math.min(r, g, b)) / mx;
        const warm = (r - b) / mx;
        const c = smooth(0.4, 0.95, Math.min(g, b) / 255) * (1 - smooth(0.3, 0.5, sat)) * (1 - smooth(-0.06, 0, warm));
        if (c > best) best = c;
      }
      cloud[i] = best;
      if (seen) {
        validCount += 1;
        cover[((y / 64) | 0) * GX + ((x / 64) | 0)] += 1 / 4096;
      }
    }
  }
  if (validCount < W * H * 0.4) {
    return new Response("clouds incomplete", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  // Two box-blur passes over the coverage grid (x wraps around the date line).
  for (let pass = 0; pass < 2; pass += 1) {
    const next = new Float32Array(cover.length);
    for (let y = 0; y < GY; y += 1) {
      for (let x = 0; x < GX; x += 1) {
        let sum = 0;
        let n = 0;
        for (let dy = -1; dy <= 1; dy += 1) {
          const yy = y + dy;
          if (yy < 0 || yy >= GY) continue;
          for (let dx = -1; dx <= 1; dx += 1) {
            sum += cover[yy * GX + ((x + dx + GX) % GX)]!;
            n += 1;
          }
        }
        next[y * GX + x] = sum / n;
      }
    }
    cover.set(next);
  }
  const out = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y += 1) {
    const gy = Math.min(GY - 1.001, Math.max(0, y / 64 - 0.5));
    const y0 = Math.floor(gy);
    const fy = gy - y0;
    for (let x = 0; x < W; x += 1) {
      const gx = x / 64 - 0.5;
      const x0 = Math.floor(gx);
      const fx = gx - x0;
      const a = (xx: number, yy: number) => cover[yy * GX + ((xx + GX) % GX)]!;
      const cov = (a(x0, y0) * (1 - fx) + a(x0 + 1, y0) * fx) * (1 - fy) + (a(x0, y0 + 1) * (1 - fx) + a(x0 + 1, y0 + 1) * fx) * fy;
      const w = smooth(0.55, 0.95, cov);
      const i = y * W + x;
      const fallback = base.data[i * 4]! / 255;
      const v = Math.round(Math.min(1, Math.max(0, cloud[i]! * w + fallback * (1 - w))) * 255);
      out[i * 4] = v;
      out[i * 4 + 1] = v;
      out[i * 4 + 2] = v;
      out[i * 4 + 3] = 255;
    }
  }
  const encoded = jpeg.encode({ data: out, width: W, height: H }, 80);
  return new Response(new Uint8Array(encoded.data), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=21600, s-maxage=86400, stale-while-revalidate=86400",
      "Access-Control-Allow-Origin": "*",
      "X-Clouds-Imagery-Date": imagery,
    },
  });
}
