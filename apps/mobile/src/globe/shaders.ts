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
    vec3 lightDir = normalize(vec3(-0.35, 0.72, 0.45));
    float diffuse = max(dot(bumped, lightDir), 0.0);
    float land = mix(smoothstep(0.28, 0.52, topo), smoothstep(0.02, 0.16, marble.g - marble.b * 0.45), uHasMap);

    vec3 geo = texture2D(uGeo, vUv).rgb;
    vec2 px = vec2(1.0 / 4096.0, 1.0 / 2048.0);
    float shelf = 0.0;
    shelf += texture2D(uGeo, vUv + px * vec2(9.0, 0.0)).g;
    shelf += texture2D(uGeo, vUv + px * vec2(-9.0, 0.0)).g;
    shelf += texture2D(uGeo, vUv + px * vec2(0.0, 9.0)).g;
    shelf += texture2D(uGeo, vUv + px * vec2(0.0, -9.0)).g;
    shelf += texture2D(uGeo, vUv + px * vec2(18.0, 12.0)).g;
    shelf += texture2D(uGeo, vUv + px * vec2(-18.0, 12.0)).g;
    shelf += texture2D(uGeo, vUv + px * vec2(18.0, -12.0)).g;
    shelf += texture2D(uGeo, vUv + px * vec2(-18.0, -12.0)).g;
    shelf = clamp(shelf * 0.55, 0.0, 1.0);

    float lat = abs(vUv.y - 0.5) * 2.0;
    vec3 deep = mix(vec3(0.004, 0.022, 0.056), vec3(0.006, 0.03, 0.07), lat);
    vec3 shallow = vec3(0.02, 0.2, 0.3);
    vec3 oceanColor = mix(deep, shallow, shelf * 0.85) * (0.55 + 0.7 * diffuse);
    vec3 lowland = vec3(0.025, 0.17, 0.19);
    vec3 highland = vec3(0.2, 0.42, 0.4);
    vec3 landColor = mix(lowland, highland, smoothstep(0.25, 0.85, topo)) * (0.4 + 0.85 * diffuse);
    landColor += marble * uHasMap * 0.14;
    vec3 color = mix(oceanColor, landColor, land);

    vec3 halfDir = normalize(lightDir + viewDir);
    float spec = pow(max(dot(normal, halfDir), 0.0), 70.0);
    float sheen = pow(max(dot(normal, halfDir), 0.0), 9.0);
    color += vec3(0.62, 0.88, 1.0) * (spec * 0.7 + sheen * 0.07) * (1.0 - land);

    vec3 line = vec3(0.66, 0.94, 1.0);
    float lo = mix(0.04, 0.32, uLine);
    float hi = mix(0.4, 0.8, uLine);
    color = mix(color, vec3(0.5, 0.86, 1.0), smoothstep(lo, hi, geo.r) * 0.62);
    color = mix(color, line, smoothstep(lo, hi, geo.g) * 0.92);
    color = mix(color, vec3(0.42, 0.78, 1.0), smoothstep(lo, hi, geo.b) * 0.85);

    float gridX = abs(fract(vUv.x * 24.0) - 0.5);
    float gridY = abs(fract(vUv.y * 12.0) - 0.5);
    float grid = 1.0 - smoothstep(0.0, 0.03, min(gridX, gridY));
    color += line * grid * 0.05;

    float night = smoothstep(0.12, -0.3, dot(normal, lightDir));
    float cell = hash(floor(vUv * vec2(1100.0, 550.0)));
    float cluster = hash(floor(vUv * vec2(90.0, 45.0)));
    float city = step(0.972, cell) * smoothstep(0.4, 0.85, cluster) * land;
    color += vec3(1.0, 0.72, 0.38) * city * night * 0.85;

    float rim = pow(1.0 - ndv, 3.4);
    color += vec3(0.3, 0.8, 1.0) * fresnel * 0.55 + vec3(0.5, 0.92, 1.0) * rim * 0.6;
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
  varying vec3 vNormalW;
  varying vec3 vPosW;
  void main() {
    vec3 normal = normalize(vNormalW);
    vec3 viewDir = normalize(cameraPosition - vPosW);
    float f = pow(1.0 - max(dot(normal, viewDir), 0.0), 3.0);
    vec3 glow = mix(vec3(0.1, 0.42, 1.0), vec3(0.55, 0.93, 1.0), f);
    gl_FragColor = vec4(glow, f * 1.1);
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
