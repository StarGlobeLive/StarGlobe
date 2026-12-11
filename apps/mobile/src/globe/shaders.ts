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
  uniform float uLine;
  uniform float uCloudAmt;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  varying vec3 vTangentW;
  varying vec3 vBitangentW;

  const float PI = 3.14159265;

  vec3 aces(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }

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
    vec3 Nb = normalize(vTangentW * nt.x + vBitangentW * nt.y + N * sqrt(max(1.0 - dot(nt, nt), 0.04)));

    // Albedo (sRGB texture decoded to linear): NASA Blue Marble NG land + bathymetry-shaded ocean.
    vec3 albedo = mix(vec3(0.01, 0.04, 0.1), texture2D(uEarth, vUv).rgb, uHasMap);
    float lum = dot(albedo, vec3(0.2126, 0.7152, 0.0722));
    albedo = max(mix(vec3(lum), albedo, 1.12), 0.0);
    albedo = mix(albedo, albedo * vec3(0.82, 1.0, 1.2), water * 0.6);

    // Clouds (shared UV drift with the cloud shell) and their shadows, offset toward the sun.
    float band = 1.0 - abs(vUv.y - 0.5) * 2.0;
    vec2 cuv = vec2(vUv.x + uTime * (0.0006 + 0.00012 * band), vUv.y);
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
    // Wind-rippled ocean glint: three animated wave octaves tilt the surface normal before the specular term.
    // Each octave fades out as its wavelength nears pixel size, so it shimmers finely at orbital distance and
    // stays crisp (no static noise) when zoomed in.
    vec2 sph = vec2(vUv.x * 6.2831853, (vUv.y - 0.5) * 3.1415927);
    float pxf = max(length(dFdx(sph)), length(dFdy(sph)));
    float t = uTime;
    vec2 g1 = vec2(cos(dot(sph, vec2(310.0, 170.0)) + t * 0.7), sin(dot(sph, vec2(-140.0, 290.0)) - t * 0.55));
    vec2 g2 = vec2(sin(dot(sph, vec2(830.0, -520.0)) - t * 1.1), cos(dot(sph, vec2(470.0, 760.0)) + t * 0.9));
    vec2 g3 = vec2(cos(dot(sph, vec2(-1900.0, 1250.0)) + t * 1.6), sin(dot(sph, vec2(1500.0, 1750.0)) - t * 1.3));
    vec2 slope = g1 * 0.55 * (1.0 - smoothstep(0.004, 0.02, pxf)) + g2 * 0.35 * (1.0 - smoothstep(0.0016, 0.008, pxf)) + g3 * 0.22 * (1.0 - smoothstep(0.0007, 0.0033, pxf));
    vec3 Nw = normalize(N + (vTangentW * slope.x + vBitangentW * slope.y) * 0.085 * water);
    vec3 H = normalize(L + V);
    float ndh = max(dot(Nw, H), 0.0);
    float F = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
    float spec = (ggx(ndh, 0.16) * 0.8 + ggx(ndh, 0.42) * 0.2) * F / (4.0 * max(ndv, 0.1)) * max(ndl, 0.0);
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
    float ovalC = 69.5 + wave * 57.3;
    float oval = exp(-pow((mlat - ovalC) / 2.6, 2.0));
    float curtain = 0.55 + 0.45 * sin(lonM * 23.0 + sin(lonM * 9.0 - uTime * 0.3) * 2.0 + uTime * 0.45);
    curtain *= 0.7 + 0.3 * sin(lonM * 41.0 - uTime * 0.6 + mlat * 0.5);
    float upper = smoothstep(ovalC, ovalC + 3.5, mlat) * exp(-pow((mlat - ovalC - 2.0) / 3.0, 2.0));
    // Hard cut: nothing below 60 deg magnetic latitude (well clear of mid-latitudes and the tropics).
    float polarOnly = smoothstep(64.0, 67.0, mlat);
    float auroraVis = oval * polarOnly * clamp(curtain, 0.0, 1.0) * (1.0 - smoothstep(-0.2, 0.12, ndl)) * (1.0 - cloudHere * 0.6);
    color += (vec3(0.12, 1.0, 0.42) * 0.2 + vec3(0.55, 0.2, 0.9) * upper * 0.25) * auroraVis;

    // Filmic tone map, then encode to display sRGB.
    color = pow(aces(color * 1.05), vec3(1.0 / 2.2));

    // Holographic overlays (coastlines, borders, rivers) drawn crisply on top in display space.
    vec3 geo = texture2D(uGeo, vUv).rgb;
    vec3 line = vec3(0.66, 0.94, 1.0);
    float lo = mix(0.04, 0.32, uLine);
    float hi = mix(0.4, 0.8, uLine);
    float vis = 0.5 + 0.12 * dayMask;
    color = mix(color, vec3(0.5, 0.86, 1.0), smoothstep(lo, hi, geo.r) * 0.55 * vis);
    color = mix(color, line, smoothstep(lo, hi, geo.g) * 0.85 * vis);
    color = mix(color, vec3(0.42, 0.78, 1.0), smoothstep(lo, hi, geo.b) * 0.75 * vis);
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
    color = mix(color, vec3(0.62, 0.92, 1.0), clamp(gridA + eq + pm, 0.0, 0.4));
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
  uniform vec3 uSun;
  uniform float uTime;
  uniform float uAmt;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPosW;

  vec3 aces(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }

  void main() {
    float band = 1.0 - abs(vUv.y - 0.5) * 2.0;
    vec2 cuv = vec2(vUv.x + uTime * (0.0006 + 0.00012 * band), vUv.y);
    float c = texture2D(uClouds, cuv).r;
    float cov = smoothstep(0.06, 0.85, c);
    vec3 N = normalize(vNormalW);
    vec3 V = normalize(cameraPosition - vPosW);
    vec3 L = normalize(uSun);
    float ndl = dot(N, L);
    float ndv = max(dot(N, V), 0.0);
    float lit = smoothstep(-0.12, 0.3, ndl);
    vec3 sunCol = mix(vec3(1.0, 0.5, 0.25), vec3(1.0), smoothstep(0.0, 0.35, ndl));
    vec3 col = sunCol * (0.08 + 0.92 * max(ndl, 0.0)) * (0.85 + 0.25 * c);
    col += vec3(1.0, 0.95, 0.85) * pow(1.0 - ndv, 4.0) * 0.25 * lit;
    col = mix(vec3(0.012, 0.018, 0.032), col, lit);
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
  varying vec2 vUv;
  varying vec3 vPosW;
  void main() {
    vec3 milky = texture2D(uMilky, vUv).rgb;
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
  uniform float uSize;
  varying vec3 vPosW;
  void main() {
    vPosW = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_PointSize = uSize;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const starFragment = /* glsl */ `
  precision highp float;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform vec3 uSun;
  varying vec3 vPosW;
  void main() {
    float c = dot(normalize(vPosW - cameraPosition), normalize(uSun));
    float glare = smoothstep(0.55, 0.995, c);
    gl_FragColor = vec4(uColor, uOpacity * (1.0 - 0.9 * glare));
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
    float ndv = max(dot(N, V), 0.0);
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
