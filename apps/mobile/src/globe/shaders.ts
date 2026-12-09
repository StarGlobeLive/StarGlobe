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
  uniform sampler2D uTopo;
  uniform sampler2D uGeo;
  uniform sampler2D uLights;
  uniform sampler2D uClouds;
  uniform vec3 uSun;
  uniform float uHasMap;
  uniform float uTime;
  uniform float uLine;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  varying vec3 vTangentW;
  varying vec3 vBitangentW;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  void main() {
    vec3 normal = normalize(vNormalW);
    vec3 viewDir = normalize(cameraPosition - vPosW);
    float ndv = max(dot(normal, viewDir), 0.0);
    float fresnel = pow(1.0 - ndv, 2.6);
    vec3 marble = texture2D(uEarth, vUv).rgb;
    float topo = texture2D(uTopo, vUv).r;
    vec2 texel = vec2(1.0 / 1024.0, 1.0 / 512.0);
    float topoR = texture2D(uTopo, vUv + vec2(texel.x, 0.0)).r;
    float topoU = texture2D(uTopo, vUv + vec2(0.0, texel.y)).r;
    vec3 bumped = normalize(normal + vTangentW * (topoR - topo) * 1.8 + vBitangentW * (topoU - topo) * 1.8);

    // Real sun: uSun is the subsolar point in the geo-fixed frame.
    vec3 lightDir = normalize(uSun);
    float sunN = dot(normal, lightDir);
    float diffuse = max(dot(bumped, lightDir), 0.0);
    float dayAmt = smoothstep(-0.06, 0.22, sunN);
    float land = mix(smoothstep(0.28, 0.52, topo), smoothstep(0.02, 0.16, marble.g - marble.b * 0.45), uHasMap);

    vec3 geo = texture2D(uGeo, vUv).rgb;
    vec2 px = vec2(1.0 / 4096.0, 1.0 / 2048.0);
    float shelf = 0.0;
    shelf += texture2D(uGeo, vUv + px * vec2(9.0, 0.0)).g;
    shelf += texture2D(uGeo, vUv + px * vec2(-9.0, 0.0)).g;
    shelf += texture2D(uGeo, vUv + px * vec2(0.0, 9.0)).g;
    shelf += texture2D(uGeo, vUv + px * vec2(0.0, -9.0)).g;
    shelf += texture2D(uGeo, vUv + px * vec2(18.0, 12.0)).g;
    shelf += texture2D(uGeo, vUv + px * vec2(-18.0, -12.0)).g;
    shelf = clamp(shelf * 0.8, 0.0, 1.0);

    float lat = abs(vUv.y - 0.5) * 2.0;
    vec3 deep = mix(vec3(0.004, 0.022, 0.056), vec3(0.006, 0.03, 0.07), lat);
    vec3 shallow = vec3(0.02, 0.2, 0.3);
    vec3 oceanBase = mix(deep, shallow, shelf * 0.85);
    vec3 lowland = vec3(0.025, 0.17, 0.19);
    vec3 highland = vec3(0.2, 0.42, 0.4);
    vec3 landBase = mix(lowland, highland, smoothstep(0.25, 0.85, topo)) + marble * uHasMap * 0.1;
    // Daylight: natural Blue Marble land (vegetation greens, desert tans) and saturated ocean blues.
    float lum = dot(marble, vec3(0.299, 0.587, 0.114));
    vec3 natural = max(mix(vec3(lum), marble, 1.3), 0.0) * 1.3;
    vec3 landDay = mix(landBase, natural + vec3(0.0, 0.015, 0.0), uHasMap * 0.88);
    vec3 oceanBlue = mix(vec3(0.012, 0.085, 0.25), vec3(0.03, 0.34, 0.58), shelf * 0.8);
    vec3 oceanDay = mix(oceanBase, mix(oceanBlue, natural * 1.1, 0.25), uHasMap);
    vec3 litColor = mix(oceanDay * (0.32 + 1.0 * diffuse), landDay * (0.24 + 1.1 * diffuse), land);
    // Night: a moonlit deep blue (not black) so land and coasts stay readable.
    vec3 nightColor = mix(vec3(0.014, 0.034, 0.075), landDay * 0.09 + vec3(0.02, 0.036, 0.055), land);
    vec3 color = mix(nightColor, litColor, dayAmt);

    // Drifting clouds: lit by the sun, nearly invisible at night.
    float cl = texture2D(uClouds, vec2(vUv.x + uTime * 0.0006, vUv.y)).r;
    vec3 cloudLit = vec3(0.9, 0.96, 1.0) * (0.22 + 0.78 * max(sunN, 0.0));
    vec3 cloudCol = mix(vec3(0.012, 0.02, 0.04), cloudLit, dayAmt);
    color = mix(color, cloudCol, cl * 0.5);

    // Sun glint on the ocean, only on the day side.
    vec3 halfDir = normalize(lightDir + viewDir);
    float hn = max(dot(normal, halfDir), 0.0);
    float spec = pow(hn, 90.0);
    float sheen = pow(hn, 10.0);
    color += vec3(1.0, 0.94, 0.8) * (spec * 0.95 + sheen * 0.09) * (1.0 - land) * (1.0 - cl * 0.85) * dayAmt;

    // Soft terminator twilight band.
    // Sharper, warmer sunrise/sunset band with a thin bright edge at the line itself.
    float tw = exp(-pow(sunN / 0.085, 2.0));
    float tw2 = exp(-pow((sunN + 0.09) / 0.07, 2.0));
    float edge = exp(-pow((sunN - 0.015) / 0.022, 2.0));
    color += vec3(1.0, 0.5, 0.2) * tw * 0.24 + vec3(0.22, 0.1, 0.42) * tw2 * 0.12 + vec3(1.0, 0.8, 0.52) * edge * 0.07;

    // City lights from Natural Earth populated places, night side only.
    float lights = texture2D(uLights, vUv).r;
    float nightAmt = smoothstep(0.1, -0.2, sunN) * (1.0 - cl * 0.55);
    // Softer, warmer city lights without blowing out.
    vec3 lightCol = mix(vec3(1.0, 0.6, 0.28), vec3(1.0, 0.8, 0.52), lights);
    color += lightCol * pow(lights, 1.55) * 0.62 * nightAmt;

    vec3 line = vec3(0.66, 0.94, 1.0);
    float lo = mix(0.04, 0.32, uLine);
    float hi = mix(0.4, 0.8, uLine);
    float vis = 0.62 + 0.1 * dayAmt;
    color = mix(color, vec3(0.5, 0.86, 1.0), smoothstep(lo, hi, geo.r) * 0.62 * vis);
    color = mix(color, line, smoothstep(lo, hi, geo.g) * 0.92 * vis);
    color = mix(color, vec3(0.42, 0.78, 1.0), smoothstep(lo, hi, geo.b) * 0.85 * vis);

    float gridX = abs(fract(vUv.x * 24.0) - 0.5);
    float gridY = abs(fract(vUv.y * 12.0) - 0.5);
    float grid = 1.0 - smoothstep(0.0, 0.03, min(gridX, gridY));
    color += line * grid * 0.04;

    float rim = pow(1.0 - ndv, 3.4);
    float limbDay = 0.25 + 0.75 * smoothstep(-0.35, 0.45, sunN);
    color += (vec3(0.3, 0.8, 1.0) * fresnel * 0.5 + vec3(0.5, 0.92, 1.0) * rim * 0.6) * limbDay;
    gl_FragColor = vec4(color, 1.0);
  }
`;

export const skyVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const skyFragment = /* glsl */ `
  precision highp float;
  uniform sampler2D uMilky;
  uniform float uHasSky;
  varying vec2 vUv;
  void main() {
    vec3 milky = texture2D(uMilky, vUv).rgb;
    milky = pow(max(milky, 0.0), vec3(0.85)) * 1.25;
    milky.g *= 0.82;
    gl_FragColor = vec4(mix(vec3(0.0), milky, uHasSky), 1.0);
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
    vec3 normal = normalize(vNormalW);
    vec3 viewDir = normalize(cameraPosition - vPosW);
    float ndv = max(dot(normal, viewDir), 0.0);
    // Peak just outside Earth's limb (shell ndv ~0.3) and fade softly to zero at the shell's own edge.
    float f = pow(1.0 - ndv, uPow) * smoothstep(0.0, 0.3, ndv);
    float s = dot(normal, normalize(uSun));
    float day = smoothstep(-0.35, 0.45, s);
    float tw = exp(-pow(s / 0.2, 2.0));
    vec3 blue = mix(vec3(0.1, 0.42, 1.0), vec3(0.55, 0.93, 1.0), f) * uTint;
    vec3 glow = mix(blue, vec3(1.0, 0.55, 0.24), tw * 0.65);
    float a = f * (0.14 + 1.05 * day) + f * tw * 0.3;
    gl_FragColor = vec4(glow, a * 1.1 * uGain);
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
