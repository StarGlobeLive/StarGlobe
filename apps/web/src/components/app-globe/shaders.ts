/**
 * Aerial perspective, shared by the globe and the deep-zoom tiles so they fade identically: in the low, tilted
 * horizon view, distant ground dissolves into sunlit blue haze (warm along the terminator), like Cesium's fog.
 */
const AERIAL_GLSL = /* glsl */ `
  vec3 aerial(vec3 color, vec3 posW, float ndl) {
    float camAlt = length(cameraPosition) - 1.0;
    float low = 1.0 - smoothstep(0.012, 0.06, camAlt);
    if (low <= 0.0) return color;
    float d = length(cameraPosition - posW);
    float fog = (1.0 - exp(-d * 15.0)) * low;
    float lit = smoothstep(-0.2, 0.3, ndl);
    vec3 haze = mix(vec3(0.004, 0.01, 0.03), vec3(0.3, 0.52, 1.0) * 1.15, lit);
    haze = mix(haze, vec3(1.0, 0.55, 0.3) * 0.9, exp(-pow((ndl - 0.03) / 0.12, 2.0)) * 0.6);
    return mix(color, haze, fog * 0.72);
  }
`;

export const earthVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  varying vec3 vTangentW;
  varying vec3 vBitangentW;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vPosW = world.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vec3 tangent = normalize(cross(vec3(0.0, 1.0, 0.0), vNormalW));
    if (length(tangent) < 0.001) tangent = vec3(1.0, 0.0, 0.0);
    vTangentW = tangent;
    vBitangentW = normalize(cross(vNormalW, tangent));
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

export const earthFragment = /* glsl */ `
  precision highp float;
  uniform sampler2D uEarth;
  uniform sampler2D uRelief;
  uniform sampler2D uGeo;
  uniform sampler2D uLights;
  uniform sampler2D uClouds;
  uniform vec3 uSun;
  uniform float uHasMap;
  uniform float uTime;
  // Cloud drift clock (seconds at the normal rate; the app slows it for real same-day clouds).
  uniform float uDrift;
  uniform float uLine;
  uniform float uCloudAmt;
  // Globe mode weights (realistic, holographic, launch bases), eased on the CPU so modes cross-fade.
  uniform vec3 uMode;
  // 10-degree graticule visibility (0..1).
  uniform float uGrid;
  // Planetary Kp index (NOAA SWPC, 0..9): moves the auroral oval toward the equator and brightens it.
  uniform float uKp;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  varying vec3 vTangentW;
  varying vec3 vBitangentW;

  const float PI = 3.14159265;

  // Sine-free lattice hash (stable in fp32 at large lattice coordinates).
  float hash13(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  // Quintic 3D value noise; returns only its analytic gradient (non-periodic, no sine lattice).
  vec3 noiseGrad(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    vec3 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
    float a = hash13(i);
    float b = hash13(i + vec3(1.0, 0.0, 0.0));
    float c = hash13(i + vec3(0.0, 1.0, 0.0));
    float d = hash13(i + vec3(1.0, 1.0, 0.0));
    float e = hash13(i + vec3(0.0, 0.0, 1.0));
    float f1 = hash13(i + vec3(1.0, 0.0, 1.0));
    float g = hash13(i + vec3(0.0, 1.0, 1.0));
    float h = hash13(i + vec3(1.0, 1.0, 1.0));
    float k1 = b - a;
    float k2 = c - a;
    float k3 = e - a;
    float k4 = a - b - c + d;
    float k5 = a - c - e + g;
    float k6 = a - b - e + f1;
    float k7 = -a + b + c - d + e - f1 - g + h;
    return du * vec3(k1 + k4 * u.y + k6 * u.z + k7 * u.y * u.z,
                     k2 + k5 * u.z + k4 * u.x + k7 * u.z * u.x,
                     k3 + k6 * u.x + k5 * u.y + k7 * u.x * u.y);
  }

  vec3 aces(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }

  ${AERIAL_GLSL}

  float ggx(float ndh, float rough) {
    float a = rough * rough;
    float a2 = a * a;
    float d = ndh * ndh * (a2 - 1.0) + 1.0;
    return a2 / (PI * d * d);
  }

  void main() {
    vec3 N = normalize(vNormalW);
    vec3 V = normalize(cameraPosition - vPosW);
    vec3 L = normalize(uSun);
    float ndv = max(dot(N, V), 0.0);
    float ndl = dot(N, L);

    // Relief map: R/G = tangent-space terrain normal (east, north) from GEBCO topography, B = water mask.
    vec4 rel = texture2D(uRelief, vUv);
    float water = rel.b * uHasMap;
    vec2 nt = (rel.rg * 2.0 - 1.0) * uHasMap * (1.0 - water);
    // Terrain relief is exaggerated toward the terminator, where a low sun throws long shadows across mountains.
    vec2 ntL = nt * (1.25 + 0.85 * (1.0 - smoothstep(0.0, 0.45, ndl)));
    vec3 Nb = normalize(vTangentW * ntL.x + vBitangentW * ntL.y + N * sqrt(max(1.0 - dot(ntL, ntL), 0.04)));

    // Albedo (sRGB texture decoded to linear): NASA Blue Marble NG land + bathymetry-shaded ocean.
    vec3 albedo = mix(vec3(0.01, 0.04, 0.1), texture2D(uEarth, vUv).rgb, uHasMap);
    float lum = dot(albedo, vec3(0.2126, 0.7152, 0.0722));
    albedo = max(mix(vec3(lum), albedo, 1.12), 0.0);
    albedo = mix(albedo, albedo * vec3(0.82, 1.0, 1.2), water * 0.6);

    // Clouds (shared UV drift with the cloud shell) and their shadows, offset toward the sun.
    float band = 1.0 - abs(vUv.y - 0.5) * 2.0;
    vec2 cuv = vec2(vUv.x + uDrift * (0.0006 + 0.00012 * band), vUv.y);
    vec2 sunT = vec2(dot(L, vTangentW), dot(L, vBitangentW));
    float cloudHere = texture2D(uClouds, cuv).r * uCloudAmt;
    float shadow = texture2D(uClouds, cuv + sunT / max(ndl, 0.25) * vec2(0.0013, 0.0026)).r * uCloudAmt;
    float shade = 1.0 - smoothstep(0.1, 0.9, shadow) * 0.5;

    // Sun: reddened near the terminator, soft penumbra across it.
    float dayMask = smoothstep(-0.12, 0.16, ndl);
    vec3 sunCol = mix(vec3(1.0, 0.46, 0.2), vec3(1.0, 0.97, 0.93), smoothstep(-0.02, 0.32, ndl)) * 2.6;
    float lit = max(dot(Nb, L), 0.0) * smoothstep(-0.04, 0.12, ndl);
    vec3 color = albedo * sunCol * lit * shade;

    // Ocean: GGX sun glint (sharp core + wider rough sheen) with Schlick Fresnel, and a Fresnel sky reflection.
    // Wind-rippled glint: three octaves of 3D value-noise slopes on the sphere, each rotated by a different
    // matrix, at irrational frequency ratios (x2.71, x2.37) and drifting in different directions, so there is
    // no lattice, waffle or checkerboard at any zoom. Octaves fade out before they alias, and the lost
    // micro-slope is handed to the GGX roughness instead (the glint widens rather than sparkling).
    float pxN = max(length(dFdx(N)), length(dFdy(N)));
    float t = uTime;
    const mat3 R1 = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64);
    const mat3 R2 = mat3(0.54, -0.42, 0.73, 0.84, 0.32, -0.44, -0.05, 0.85, 0.53);
    const float F1 = 330.0;
    const float F2 = 894.3;
    const float F3 = 2119.5;
    float o1 = 1.0 - smoothstep(0.35, 0.9, F1 * pxN);
    float o2 = 1.0 - smoothstep(0.35, 0.9, F2 * pxN);
    float o3 = 1.0 - smoothstep(0.35, 0.9, F3 * pxN);
    vec3 gN = vec3(0.0);
    if (water > 0.01) {
      gN += noiseGrad(N * F1 + vec3(t * 0.31, -t * 0.17, t * 0.23)) * (0.5 * o1);
      gN += R1 * noiseGrad((N * F2) * R1 + vec3(-t * 0.47, t * 0.29, t * 0.11)) * (0.32 * o2);
      gN += R2 * noiseGrad((N * F3) * R2 + vec3(t * 0.21, t * 0.53, -t * 0.37)) * (0.2 * o3);
    }
    vec2 slope = vec2(dot(gN, vTangentW), dot(gN, vBitangentW));
    float lost = 0.5 * (1.0 - o1) + 0.32 * (1.0 - o2) + 0.2 * (1.0 - o3);
    vec3 Nw = normalize(N + (vTangentW * slope.x + vBitangentW * slope.y) * 0.11 * water);
    vec3 H = normalize(L + V);
    float ndh = max(dot(Nw, H), 0.0);
    float F = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
    float spec = (ggx(ndh, 0.16 + 0.1 * lost) * 0.8 + ggx(ndh, 0.42 + 0.06 * lost) * 0.2) * F / (4.0 * max(ndv, 0.1)) * max(ndl, 0.0);
    color += sunCol * spec * water * (1.0 - cloudHere * 0.85) * shade;
    float Fv = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
    color += vec3(0.12, 0.3, 0.7) * Fv * water * dayMask * 0.6;

    // Night: faint earthshine/moonlight so continents stay legible, plus NASA Black Marble city lights
    // (land only, softly dimmed under clouds).
    color += (albedo * vec3(0.13, 0.17, 0.3) + vec3(0.004, 0.009, 0.022)) * (1.0 - dayMask);
    float lights = texture2D(uLights, vUv).r * uHasMap;
    float nightAmt = 1.0 - smoothstep(-0.16, 0.06, ndl);
    vec3 cityCol = mix(vec3(1.0, 0.55, 0.22), vec3(1.0, 0.86, 0.62), lights);
    color += cityCol * pow(lights, 1.4) * 1.5 * nightAmt * (1.0 - cloudHere * 0.7);

    // Atmosphere seen from above: Rayleigh haze thickens toward the limb on the day side; warm/violet twilight;
    // a faint dark-blue scatter on the night limb.
    float path = pow(1.0 - ndv, 2.2);
    float hazeLit = smoothstep(-0.25, 0.35, ndl);
    color = mix(color, vec3(0.12, 0.32, 0.9) * 1.4 * hazeLit, clamp(path * 0.55 * hazeLit + 0.04 * hazeLit, 0.0, 1.0));
    float tw = exp(-pow(ndl / 0.1, 2.0));
    float tw2 = exp(-pow((ndl + 0.1) / 0.08, 2.0));
    color += vec3(1.0, 0.42, 0.14) * tw * 0.07 + vec3(0.2, 0.08, 0.4) * tw2 * 0.03 + vec3(0.01, 0.025, 0.08) * path * (1.0 - hazeLit);

    // Subtle polar aurora: ovals around the geomagnetic poles (80.7N 72.7W / 80.7S 107.3E), mainly on the night side.
    vec3 P = N;
    float mlN = dot(P, vec3(0.0481, 0.9869, 0.1543));
    float mlS = dot(P, vec3(-0.0481, -0.9869, -0.1543));
    float ml = max(mlN, mlS);
    vec3 pole = mlN > mlS ? vec3(0.0481, 0.9869, 0.1543) : vec3(-0.0481, -0.9869, -0.1543);
    vec3 east = normalize(cross(pole, P) + vec3(1e-4, 0.0, 0.0));
    float lonM = atan(dot(east, vec3(0.0, 0.0, 1.0)), dot(east, vec3(1.0, 0.0, 0.0)));
    float wave = sin(lonM * 7.0 + uTime * 0.21) * 0.012 + sin(lonM * 13.0 - uTime * 0.13 + 1.7) * 0.007;
    // ml is sin(magnetic latitude); the oval sits at ~69.5 deg magnetic latitude -> sin(69.5) = 0.9367.
    float mlat = degrees(asin(clamp(ml, -1.0, 1.0)));
    float kp = clamp(uKp, 0.0, 9.0);
    float ovalC = 69.5 - 1.8 * (kp - 2.7) + wave * 57.3;
    float oval = exp(-pow((mlat - ovalC) / 2.6, 2.0));
    float curtain = 0.55 + 0.45 * sin(lonM * 23.0 + sin(lonM * 9.0 - uTime * 0.3) * 2.0 + uTime * 0.45);
    curtain *= 0.7 + 0.3 * sin(lonM * 41.0 - uTime * 0.6 + mlat * 0.5);
    float upper = smoothstep(ovalC, ovalC + 3.5, mlat) * exp(-pow((mlat - ovalC - 2.0) / 3.0, 2.0));
    // Hard cut a few degrees equatorward of the oval (clear of mid-latitudes unless a big storm pushes it down).
    float polarOnly = smoothstep(ovalC - 5.5, ovalC - 2.5, mlat);
    float auroraVis = oval * polarOnly * clamp(curtain, 0.0, 1.0) * (1.0 - smoothstep(-0.2, 0.12, ndl)) * (1.0 - cloudHere * 0.6);
    color += (vec3(0.12, 1.0, 0.42) * 0.2 + vec3(0.55, 0.2, 0.9) * upper * 0.25) * auroraVis * (0.55 + 0.17 * kp);

    color = aerial(color, vPosW, ndl);

    // Filmic tone map, then encode to display sRGB (realistic mode).
    vec3 colR = pow(aces(color * 1.05), vec3(1.0 / 2.2));

    // Holographic and launch-bases looks, built in display space from the same masks.
    float landM = (1.0 - water) * uHasMap;
    float hill = clamp(0.5 + 1.6 * dot(nt, vec2(-0.7071, 0.7071)), 0.0, 1.0);
    float rim = pow(1.0 - ndv, 2.6);
    vec3 holo = mix(vec3(0.004, 0.014, 0.032), vec3(0.02, 0.16, 0.2) * (0.45 + 1.1 * hill), landM);
    holo *= 0.65 + 0.35 * dayMask;
    holo += vec3(0.08, 0.7, 0.95) * rim * 0.55;
    float scan = 0.5 + 0.5 * sin(gl_FragCoord.y * 1.6 - uTime * 3.0);
    float sweep = exp(-pow((fract(vUv.y - uTime * 0.035) - 0.5) * 22.0, 2.0));
    holo *= 0.88 + 0.12 * scan;
    holo += vec3(0.05, 0.45, 0.6) * sweep * 0.1;
    holo += vec3(0.25, 0.9, 1.0) * pow(lights, 1.5) * 0.6 * nightAmt;
    vec3 slate = mix(vec3(0.028, 0.04, 0.062), vec3(0.115, 0.13, 0.155) * (0.75 + 0.5 * hill), landM) * (0.82 + 0.18 * dayMask);
    slate += vec3(0.1, 0.16, 0.24) * rim * 0.35;
    color = colR * uMode.x + holo * uMode.y + slate * uMode.z;

    // Overlays (borders R, coastlines G, rivers B) drawn crisply on top in display space, styled per mode.
    vec3 geo = texture2D(uGeo, vUv).rgb;
    vec3 line = vec3(0.66, 0.94, 1.0);
    float lo = mix(0.04, 0.32, uLine);
    float hi = mix(0.4, 0.8, uLine);
    float vis = 0.5 + 0.12 * dayMask;
    float bS = 0.55 * vis * uMode.x + 0.8 * uMode.y + 0.85 * uMode.z;
    vec3 bC = vec3(0.5, 0.86, 1.0) * uMode.x + vec3(0.3, 0.95, 1.0) * uMode.y + vec3(0.86, 0.9, 0.96) * uMode.z;
    float cS = 0.85 * vis * uMode.x + uMode.y + 0.75 * uMode.z;
    vec3 cC = line * uMode.x + vec3(0.55, 1.0, 1.0) * uMode.y + vec3(0.62, 0.74, 0.86) * uMode.z;
    float rS = 0.75 * vis * uMode.x + 0.35 * uMode.y;
    color = mix(color, bC, smoothstep(lo, hi, geo.r) * bS);
    color = mix(color, cC, smoothstep(lo, hi, geo.g) * cS);
    color = mix(color, vec3(0.42, 0.78, 1.0), smoothstep(lo, hi, geo.b) * rS);
    color += vec3(0.1, 0.6, 0.8) * smoothstep(lo * 0.5, hi, max(geo.g, geo.r)) * 0.22 * uMode.y;
    // Graticule every 10 degrees: latitude parallels and longitude meridians, ~1 px wide via screen-space fwidth.
    float latDeg = (vUv.y - 0.5) * 180.0;
    float lonDeg = (vUv.x - 0.5) * 360.0;
    float latStep = latDeg / 10.0;
    float dLat = max(fwidth(latStep), 1e-5);
    float latDist = abs(fract(latStep + 0.5) - 0.5) / dLat;  // distance to nearest parallel, in pixels
    float par = (1.0 - smoothstep(0.4, 1.1, latDist)) * (1.0 - smoothstep(0.3, 0.9, dLat));
    float lonStep = lonDeg / 10.0;
    // Derivatives wrap at the +/-180 seam; clamp them so no artifact line appears there.
    float dLon = min(max(fwidth(lonStep), 1e-5), 1.0);
    float lonDist = abs(fract(lonStep + 0.5) - 0.5) / dLon;
    float polar = 1.0 - smoothstep(72.0, 84.0, abs(latDeg));  // meridians fade out near the poles (and the aurora)
    float mer = (1.0 - smoothstep(0.4, 1.1, lonDist)) * (1.0 - smoothstep(0.3, 0.9, dLon)) * polar;
    float latMajor = 1.0 - step(0.5, abs(mod(latDeg + 15.0, 30.0) - 15.0));
    float lonMajor = 1.0 - step(0.5, abs(mod(lonDeg + 15.0, 30.0) - 15.0));
    float gridA = max(par * mix(1.0, 1.45, latMajor), mer * mix(1.0, 1.45, lonMajor)) * 0.2;
    // Equator and Prime Meridian slightly clearer.
    float eq = (1.0 - smoothstep(0.5, 1.5, abs(latDeg) / max(fwidth(latDeg), 1e-5))) * 0.16;
    float pm = (1.0 - smoothstep(0.5, 1.5, abs(lonDeg) / min(max(fwidth(lonDeg), 1e-5), 10.0))) * polar * 0.14;
    color = mix(color, vec3(0.62, 0.92, 1.0), clamp(gridA + eq + pm, 0.0, 0.4) * uGrid * (1.0 + 0.35 * uMode.y));
    gl_FragColor = vec4(color, 1.0);
  }
`;

/** Elevated cloud shell: NASA Blue Marble clouds, lit by the real sun, warm at the terminator, toggleable. */
export const cloudVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vPosW = world.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

export const cloudFragment = /* glsl */ `
  precision highp float;
  uniform sampler2D uClouds;
  uniform sampler2D uLights;
  uniform vec3 uSun;
  uniform float uTime;
  uniform float uAmt;
  uniform float uDrift;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPosW;

  vec3 aces(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }

  void main() {
    float band = 1.0 - abs(vUv.y - 0.5) * 2.0;
    vec2 cuv = vec2(vUv.x + uDrift * (0.0006 + 0.00012 * band), vUv.y);
    float c = texture2D(uClouds, cuv).r;
    float cov = smoothstep(0.06, 0.85, c);
    vec3 N = normalize(vNormalW);
    vec3 V = normalize(cameraPosition - vPosW);
    vec3 L = normalize(uSun);
    float ndl = dot(N, L);
    float ndv = max(dot(N, V), 0.0);
    float lit = smoothstep(-0.12, 0.3, ndl);
    // Volumetric look: cloud density is treated as a height field, so cloud sides facing the sun brighten and
    // the far sides fall into shade (strongest at low sun, near the terminator).
    vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), N) + vec3(1e-5, 0.0, 0.0));
    vec3 B = cross(N, T);
    float gx = texture2D(uClouds, cuv + vec2(0.0005, 0.0)).r - texture2D(uClouds, cuv - vec2(0.0005, 0.0)).r;
    float gy = texture2D(uClouds, cuv + vec2(0.0, 0.001)).r - texture2D(uClouds, cuv - vec2(0.0, 0.001)).r;
    float relief = clamp(1.0 - 2.0 * (gx * dot(L, T) + gy * dot(L, B)) / max(ndl + 0.3, 0.3), 0.6, 1.35);
    vec3 sunCol = mix(vec3(1.0, 0.5, 0.25), vec3(1.0), smoothstep(0.0, 0.35, ndl));
    vec3 col = sunCol * (0.08 + 0.92 * max(ndl, 0.0)) * (0.85 + 0.25 * c) * relief;
    col += vec3(1.0, 0.95, 0.85) * pow(1.0 - ndv, 4.0) * 0.25 * lit;
    col = mix(vec3(0.012, 0.018, 0.032), col, lit);
    // At night, clouds over big cities glow faintly orange from the city lights underneath.
    float under = texture2D(uLights, vUv).r;
    col += vec3(1.0, 0.58, 0.28) * pow(under, 1.3) * (1.0 - smoothstep(-0.15, 0.05, ndl)) * 0.45;
    col = pow(aces(col), vec3(1.0 / 2.2));
    float a = cov * (0.35 + 0.6 * c) * smoothstep(0.0, 0.12, ndv) * mix(0.55, 1.0, lit);
    gl_FragColor = vec4(col, min(a, 0.85) * uAmt);
  }
`;

export const skyVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vPosW;
  void main() {
    vUv = uv;
    vPosW = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const skyFragment = /* glsl */ `
  precision highp float;
  uniform sampler2D uMilky;
  uniform float uHasSky;
  uniform vec3 uSun;
  // Texel size of the backdrop and unsharp-mask strength (0 = off; on for the high-res iPad/desktop map).
  uniform vec2 uTexel;
  uniform float uSharp;
  varying vec2 vUv;
  varying vec3 vPosW;
  void main() {
    vec3 milky = texture2D(uMilky, vUv).rgb;
    if (uSharp > 0.0) {
      vec3 blur = (texture2D(uMilky, vUv + vec2(uTexel.x, 0.0)).rgb + texture2D(uMilky, vUv - vec2(uTexel.x, 0.0)).rgb
        + texture2D(uMilky, vUv + vec2(0.0, uTexel.y)).rgb + texture2D(uMilky, vUv - vec2(0.0, uTexel.y)).rgb) * 0.25;
      milky = max(milky + (milky - blur) * uSharp, 0.0);
    }
    milky = pow(max(milky, 0.0), vec3(0.85)) * 1.25;
    milky.g *= 0.82;
    // Sun glare: stars and the astrophoto backdrop dim smoothly inside a wide cone around the sun.
    float c = dot(normalize(vPosW - cameraPosition), normalize(uSun));
    float glare = smoothstep(0.55, 0.995, c);
    milky *= 1.0 - 0.82 * glare * glare;
    gl_FragColor = vec4(mix(vec3(0.0), milky, uHasSky), 1.0);
  }
`;

/** Procedural star points that fade near the sun's glare (replaces plain PointsMaterial). */
export const starVertex = /* glsl */ `
  attribute vec3 aColor;
  attribute float aPhase;
  attribute float aSize;
  uniform float uSize;
  uniform float uTime;
  uniform float uTwinkle;
  varying vec3 vPosW;
  varying vec3 vColor;
  varying float vTw;
  varying float vSize;
  void main() {
    vPosW = (modelMatrix * vec4(position, 1.0)).xyz;
    vColor = aColor;
    // Gentle scintillation: two slow, incommensurate sines per star.
    float tw = 1.0 + uTwinkle * sin(uTime * (1.3 + aPhase * 2.1) + aPhase * 40.0) * sin(uTime * 0.7 + aPhase * 13.0);
    vTw = tw;
    vSize = uSize * aSize * (0.85 + 0.15 * tw);
    gl_PointSize = vSize;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const starFragment = /* glsl */ `
  precision highp float;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform vec3 uSun;
  varying vec3 vPosW;
  varying vec3 vColor;
  varying float vTw;
  varying float vSize;
  void main() {
    float c = dot(normalize(vPosW - cameraPosition), normalize(uSun));
    float glare = smoothstep(0.55, 0.995, c);
    // Bigger stars get a soft round core; tiny ones stay a crisp pixel.
    float d = length(gl_PointCoord - 0.5);
    float disc = vSize < 2.5 ? 1.0 : smoothstep(0.5, 0.12, d);
    gl_FragColor = vec4(uColor * vColor, uOpacity * disc * clamp(vTw, 0.0, 1.4) * (1.0 - 0.9 * glare));
  }
`;

export const atmosVertex = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vPosW;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vPosW = world.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

export const atmosFragment = /* glsl */ `
  uniform vec3 uSun;
  uniform float uPow;
  uniform float uGain;
  uniform vec3 uTint;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  void main() {
    vec3 N = normalize(vNormalW);
    vec3 V = normalize(cameraPosition - vPosW);
    vec3 L = normalize(uSun);
    // abs(): the far side of the shell is drawn when the camera is inside it (sky glow along the horizon).
    float ndv = abs(dot(N, V));
    // Peak just outside Earth's limb and fade softly to zero at the shell's own edge.
    float f = pow(1.0 - ndv, uPow) * smoothstep(0.0, 0.3, ndv);
    float s = dot(N, L);
    float day = smoothstep(-0.3, 0.35, s);
    float tw = exp(-pow((s - 0.02) / 0.17, 2.0));
    // Rayleigh: deep blue at the base of the limb, paler higher up, bright only where sunlit.
    vec3 col = mix(vec3(0.16, 0.42, 1.0), vec3(0.55, 0.82, 1.0), f) * uTint * (0.08 + day);
    // Mie forward scattering: a warm-white brightening when looking toward the sun through the limb.
    float cosT = dot(-V, L);
    float g = 0.76;
    float mie = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cosT, 1.5) * 0.02 * smoothstep(-0.2, 0.2, s);
    col += vec3(1.0, 0.9, 0.75) * mie;
    // Sunset ring along the terminator and a faint blue scatter on the night limb.
    col = mix(col, vec3(1.0, 0.5, 0.2), tw * 0.55 * (1.0 - day * 0.5));
    col += vec3(0.02, 0.05, 0.16) * (1.0 - day) * 0.6;
    float a = f * (0.12 + day) + f * tw * 0.35 + f * mie * 0.3;
    gl_FragColor = vec4(col, clamp(a, 0.0, 1.0) * uGain);
  }
`;

export const billVertex = /* glsl */ `
  uniform vec3 uCenter;
  uniform vec2 uView;
  uniform float uSize;
  varying vec2 vP;
  void main() {
    vP = position.xy;
    vec4 clip = projectionMatrix * viewMatrix * vec4(uCenter, 1.0);
    if (clip.w <= 0.0) {
      gl_Position = vec4(3.0, 3.0, 3.0, 1.0);
      return;
    }
    vec2 ndc = clip.xy / clip.w + position.xy * uSize * 2.0 / uView;
    gl_Position = vec4(ndc * clip.w, clip.z, clip.w);
  }
`;

export const sunGlowFragment = /* glsl */ `
  precision highp float;
  uniform vec3 uColor;
  uniform float uIntensity;
  varying vec2 vP;
  void main() {
    float r2 = dot(vP, vP);
    if (r2 > 1.0) discard;
    float core = exp(-r2 * 46.0);
    float halo = exp(-r2 * 5.5) * (1.0 - sqrt(r2));
    float streak = exp(-abs(vP.y) * 55.0) * exp(-abs(vP.x) * 2.6) * 0.22 + exp(-abs(vP.x) * 55.0) * exp(-abs(vP.y) * 2.6) * 0.22;
    float a = (core * 1.3 + halo * 0.6 + streak) * uIntensity;
    gl_FragColor = vec4(uColor, a);
  }
`;

/** Soft lens-flare ghost (ring + disc) placed along the line from the sun through the screen centre. */
export const ghostFragment = /* glsl */ `
  precision highp float;
  uniform vec3 uColor;
  uniform float uIntensity;
  varying vec2 vP;
  void main() {
    float r2 = dot(vP, vP);
    if (r2 > 1.0) discard;
    float r = sqrt(r2);
    float ring = exp(-pow((r - 0.72) / 0.2, 2.0));
    float disc = exp(-r2 * 5.0) * 0.35;
    gl_FragColor = vec4(uColor, (ring * 0.5 + disc) * uIntensity);
  }
`;

export const moonFragment = /* glsl */ `
  precision highp float;
  uniform vec3 uSunView;
  uniform float uIntensity;
  varying vec2 vP;
  void main() {
    float r2 = dot(vP, vP);
    if (r2 > 1.0) discard;
    vec3 n = vec3(vP, sqrt(1.0 - r2));
    float lit = smoothstep(-0.04, 0.22, dot(n, normalize(uSunView)));
    float mare = 0.82 + 0.18 * sin(vP.x * 9.0 + 1.3) * sin(vP.y * 7.0 - 0.4);
    vec3 col = vec3(0.8, 0.81, 0.84) * mare * (0.05 + 0.95 * lit);
    float edge = smoothstep(1.0, 0.9, sqrt(r2));
    gl_FragColor = vec4(col, edge * uIntensity);
  }
`;

export const labelVertex = /* glsl */ `
  attribute vec4 aOffPx;
  attribute vec2 aUv;
  attribute vec2 aInfo;
  attribute float aAlpha;
  uniform vec2 uView;
  uniform float uScale;
  uniform vec3 uCamDir;
  uniform float uHorizon;
  varying vec2 vUv;
  varying float vAlpha;
  varying float vKind;
  void main() {
    vUv = aUv;
    vKind = aInfo.y;
    float facing = dot(normalize(position), uCamDir);
    float fade = clamp((facing - uHorizon - 0.06) / 0.2, 0.0, 1.0);
    vAlpha = aAlpha * fade;
    vec4 clip = projectionMatrix * viewMatrix * vec4(position, 1.0);
    vec2 px = aOffPx.xy * aInfo.x * uScale + aOffPx.zw;
    vec2 ndc = clip.xy / clip.w + px * 2.0 / uView;
    gl_Position = vec4(ndc * clip.w, clip.z, clip.w);
  }
`;

export const labelFragment = /* glsl */ `
  precision highp float;
  uniform sampler2D uAtlas;
  varying vec2 vUv;
  varying float vAlpha;
  varying float vKind;
  void main() {
    if (vAlpha < 0.01) discard;
    vec4 t = texture2D(uAtlas, vUv);
    vec3 col = vec3(0.88, 0.95, 0.99);
    float mul = 0.84;
    if (vKind > 0.5 && vKind < 1.5) { col = vec3(0.56, 0.84, 1.0); mul = 0.9; }
    else if (vKind > 1.5 && vKind < 2.5) { col = vec3(0.61, 0.89, 1.0); mul = 0.9; }
    else if (vKind > 2.5 && vKind < 3.5) { col = vec3(0.75, 0.96, 1.0); mul = 1.0; }
    else if (vKind > 3.5 && vKind < 4.5) { col = vec3(1.0, 0.54, 0.61); mul = 1.0; }
    else if (vKind > 7.5) { col = vec3(0.45, 1.0, 0.72); mul = 1.0; }
    else if (vKind > 6.5) { col = vec3(1.0, 0.45, 0.5); mul = 1.0; }
    else if (vKind > 5.5) { col = vec3(0.62, 0.92, 1.0); mul = 0.66; }
    else if (vKind > 4.5) { col = vec3(1.0, 0.82, 0.45); mul = 1.0; }
    float fill = smoothstep(0.1, 0.9, t.r);
    float a = max(fill, t.g * 0.75) * vAlpha * mul;
    gl_FragColor = vec4(mix(vec3(0.0, 0.02, 0.05), col, fill), a);
  }
`;

export const trailVertex = /* glsl */ `
  attribute float aFade;
  varying float vFade;
  void main() {
    vFade = aFade;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const trailFragment = /* glsl */ `
  precision highp float;
  varying float vFade;
  uniform vec3 uColor;
  uniform float uHead;
  uniform float uSettle;
  void main() {
    float drawIn = smoothstep(uHead - 0.42, uHead, vFade) * step(vFade, uHead + 0.001);
    float settled = mix(0.08, 0.95, smoothstep(0.0, 1.0, vFade));
    float alpha = mix(drawIn, settled, uSettle);
    if (alpha < 0.03) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

/** Celebration sparks: soft round additive points; aColor.a carries the fade. */
export const sparkVertex = /* glsl */ `
  attribute vec4 aColor;
  uniform float uScale;
  varying vec4 vColor;
  void main() {
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = uScale * (0.35 + 0.65 * aColor.a);
    gl_Position = projectionMatrix * mv;
  }
`;

export const sparkFragment = /* glsl */ `
  precision highp float;
  varying vec4 vColor;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    float a = smoothstep(0.5, 0.0, d);
    a *= a;
    if (vColor.a * a < 0.01) discard;
    gl_FragColor = vec4(vColor.rgb * (a * vColor.a), 1.0);
  }
`;

/** Deep-zoom satellite tile patch, lit like the globe (same sun, twilight, night and city lights) and faded by altitude. */
export const tileVertex = /* glsl */ `
  // Optional terrain: a Terrarium-encoded elevation tile (metres = R*256 + G + B/256 - 32768) displaces the patch
  // (heights exaggerated by uHeightAmt) and tilts the lighting normal. uTexelM = ground metres per height texel.
  uniform sampler2D uHeight;
  uniform float uHeightAmt;
  uniform float uTexelM;
  varying vec2 vUv;
  varying vec3 vPosW;
  varying vec3 vTerrN;
  float heightAt(vec2 uv) {
    vec2 c = clamp(uv, 0.0, 1.0) * (255.0 / 256.0) + 0.5 / 256.0;
    vec3 t = texture2D(uHeight, c).rgb * 255.0;
    return max(0.0, t.r * 256.0 + t.g + t.b / 256.0 - 32768.0);
  }
  void main() {
    vUv = uv;
    vec3 n0 = normalize(position);
    vec3 pos = position;
    vec3 nt = n0;
    if (uHeightAmt > 0.0) {
      float e = 1.0 / 256.0;
      float hx = heightAt(uv + vec2(e, 0.0)) - heightAt(uv - vec2(e, 0.0));
      float hy = heightAt(uv + vec2(0.0, e)) - heightAt(uv - vec2(0.0, e));
      vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), n0) + vec3(1e-5, 0.0, 0.0));
      vec3 north = cross(n0, east);
      float k = uHeightAmt / (2.0 * max(uTexelM, 1.0));
      nt = normalize(n0 - (east * hx + north * hy) * k);
      pos = n0 * (length(position) + heightAt(uv) * uHeightAmt / 6371000.0);
    }
    vTerrN = nt;
    vec4 world = modelMatrix * vec4(pos, 1.0);
    vPosW = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

export const tileFragment = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform sampler2D uLights;
  uniform vec3 uSun;
  uniform vec3 uMode;
  uniform vec3 uCenter;
  uniform float uRadius;
  uniform float uFade;
  varying vec2 vUv;
  varying vec3 vPosW;
  varying vec3 vTerrN;
  const float PI = 3.14159265;
  vec3 aces(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }
  ${AERIAL_GLSL}
  void main() {
    vec3 N = normalize(vPosW);
    vec3 L = normalize(uSun);
    float ndl = dot(N, L);
    // Sentinel-2 mosaics are brighter than the Blue Marble globe map; tone them down so the patch blends in.
    vec3 albedo = texture2D(uMap, vUv).rgb * 0.8;
    float dayMask = smoothstep(-0.12, 0.16, ndl);
    vec3 sunCol = mix(vec3(1.0, 0.46, 0.2), vec3(1.0, 0.97, 0.93), smoothstep(-0.02, 0.32, ndl)) * 2.6;
    float lit = max(dot(normalize(vTerrN), L), 0.0) * smoothstep(-0.04, 0.12, ndl);
    vec3 color = albedo * sunCol * lit;
    color += (albedo * vec3(0.13, 0.17, 0.3) + vec3(0.004, 0.009, 0.022)) * (1.0 - dayMask);
    vec2 guv = vec2(fract(atan(N.z, -N.x) / (2.0 * PI)), asin(clamp(N.y, -1.0, 1.0)) / PI + 0.5);
    float lights = texture2D(uLights, guv).r;
    float nightAmt = 1.0 - smoothstep(-0.16, 0.06, ndl);
    color += mix(vec3(1.0, 0.55, 0.22), vec3(1.0, 0.86, 0.62), lights) * pow(lights, 1.4) * 1.5 * nightAmt;
    color += vec3(1.0, 0.42, 0.14) * exp(-pow(ndl / 0.1, 2.0)) * 0.07;
    color = aerial(color, vPosW, ndl);
    vec3 col = pow(aces(color * 1.05), vec3(1.0 / 2.2));
    // Fade with altitude (uFade), in the realistic and launch-sites looks only, and toward the patch edge.
    float edge = 1.0 - smoothstep(uRadius * 0.6, uRadius, length(N - uCenter));
    gl_FragColor = vec4(col, uFade * edge * clamp(uMode.x + uMode.z, 0.0, 1.0));
  }
`;


/** Flight-path curtain: a translucent wall from the ground track up to the trajectory, brightest along the top edge. */
export const ribbonVertex = /* glsl */ `
  attribute float aT;
  varying float vT;
  void main() {
    vT = aT;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const ribbonFragment = /* glsl */ `
  precision highp float;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vT;
  void main() {
    float a = uOpacity * (0.03 + 0.4 * pow(vT, 2.2) + 0.35 * smoothstep(0.94, 1.0, vT));
    gl_FragColor = vec4(uColor, a);
  }
`;

/** Solar-system overview planets: simple sun-lit spheres with optional latitude bands (no textures). */
export const planetVertex = /* glsl */ `
  varying vec3 vN;
  varying vec3 vW;
  varying vec3 vLocal;
  void main() {
    vLocal = normalize(position);
    vec4 world = modelMatrix * vec4(position, 1.0);
    vW = world.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

export const planetFragment = /* glsl */ `
  precision highp float;
  uniform vec3 uColor;
  uniform vec3 uColor2;
  uniform vec3 uSunPos;
  uniform float uBands;
  uniform float uAlpha;
  uniform float uSeed;
  varying vec3 vN;
  varying vec3 vW;
  varying vec3 vLocal;
  void main() {
    vec3 L = normalize(uSunPos - vW);
    float lit = max(dot(normalize(vN), L), 0.0);
    float lat = vLocal.z;
    float band = sin(lat * 18.0 + uSeed) * 0.5 + sin(lat * 41.0 + uSeed * 2.3) * 0.3;
    float speck = sin(vLocal.x * 23.0 + uSeed) * sin(vLocal.z * 19.0 - uSeed) * sin(vLocal.y * 17.0);
    float mixK = clamp(0.5 + uBands * band + (1.0 - uBands) * 0.35 * speck, 0.0, 1.0);
    vec3 base = mix(uColor, uColor2, mixK);
    vec3 col = base * (0.06 + 1.05 * lit);
    gl_FragColor = vec4(col, uAlpha);
  }
`;

/** Round, constant-size dots that keep every planet findable at the widest solar-system zoom. */
export const solarDotVertex = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  uniform float uPixel;
  varying vec3 vColor;
  void main() {
    vColor = aColor;
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uPixel;
  }
`;

export const solarDotFragment = /* glsl */ `
  precision highp float;
  uniform float uAlpha;
  varying vec3 vColor;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float r2 = dot(p, p);
    if (r2 > 1.0) discard;
    float a = ((1.0 - smoothstep(0.55, 1.0, r2)) * 0.85 + exp(-r2 * 6.0) * 0.5) * uAlpha;
    gl_FragColor = vec4(vColor, a);
  }
`;
