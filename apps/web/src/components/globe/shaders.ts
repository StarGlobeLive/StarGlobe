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
  uniform sampler2D uBorders;
  uniform float uHasMap;
  uniform float uState;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  varying vec3 vTangentW;
  varying vec3 vBitangentW;

  void main() {
    vec3 normal = normalize(vNormalW);
    vec3 viewDir = normalize(cameraPosition - vPosW);
    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 3.15);
    vec3 marble = texture2D(uEarth, vUv).rgb;
    float topo = texture2D(uTopo, vUv).r;
    vec2 texel = vec2(1.0 / 2048.0, 1.0 / 1024.0);
    float topoR = texture2D(uTopo, vUv + vec2(texel.x, 0.0)).r;
    float topoU = texture2D(uTopo, vUv + vec2(0.0, texel.y)).r;
    vec3 bumped = normalize(normal + vTangentW * (topoR - topo) * 1.8 + vBitangentW * (topoU - topo) * 1.8);
    vec3 lightDir = normalize(vec3(-0.35, 0.72, 0.45));
    float day = smoothstep(-0.18, 0.45, dot(bumped, lightDir));
    float shade = mix(0.2, 1.0, day);
    float land = mix(smoothstep(0.28, 0.52, topo), smoothstep(0.02, 0.16, marble.g - marble.b * 0.45), uHasMap);
    vec3 ocean = vec3(0.01, 0.04, 0.065);
    vec3 landColor = vec3(0.018, 0.12, 0.16);
    vec3 color = mix(ocean, landColor, land) * shade;
    color += marble * uHasMap * 0.14 * shade;
    vec3 borders = texture2D(uBorders, vUv).rgb;
    float country = smoothstep(0.1, 0.92, borders.r);
    float state = smoothstep(0.18, 0.88, borders.g) * uState;
    vec3 line = vec3(0.55, 0.95, 1.0);
    color += line * country * 0.38;
    color += vec3(0.78, 0.95, 1.0) * state * 0.28;
    float gridX = abs(fract(vUv.x * 24.0) - 0.5);
    float gridY = abs(fract(vUv.y * 12.0) - 0.5);
    float grid = 1.0 - smoothstep(0.0, max(fwidth(vUv.x) * 28.0, 0.035), min(gridX, gridY));
    color += line * grid * 0.09;
    vec3 halfDir = normalize(lightDir + viewDir);
    float spec = pow(max(dot(bumped, halfDir), 0.0), 30.0) * day;
    color += vec3(0.7, 0.94, 1.0) * spec * 0.62;
    float scan = 0.5 + 0.5 * sin(vUv.y * 380.0 + uTime * 0.35);
    color += line * scan * 0.008;
    color += vec3(0.5, 0.92, 1.0) * fresnel * 1.2;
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
    milky = pow(max(milky, 0.0), vec3(0.85)) * 1.35;
    milky.g *= 0.82;
    vec3 color = mix(vec3(0.0), milky, uHasSky);
    gl_FragColor = vec4(color, 1.0);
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
    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 3.6);
    gl_FragColor = vec4(0.55, 0.92, 1.0, fresnel * 0.62);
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
    float settled = mix(0.05, 0.95, smoothstep(0.0, 1.0, vFade));
    float alpha = mix(drawIn, settled, uSettle);
    if (alpha < 0.03) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

export const ribbonVertex = /* glsl */ `
  attribute float aSide;
  attribute float aAlong;
  varying float vSide;
  varying float vAlong;
  void main() {
    vSide = aSide;
    vAlong = aAlong;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const ribbonFragment = /* glsl */ `
  precision highp float;
  varying float vSide;
  varying float vAlong;
  uniform vec3 uColor;
  uniform float uHead;
  void main() {
    float center = smoothstep(0.0, 0.7, 1.0 - abs(vSide - 0.5) * 2.0);
    float draw = smoothstep(uHead - 0.16, uHead, vAlong);
    float shown = mix(draw, 1.0, step(0.98, uHead));
    float ends = smoothstep(0.0, 0.16, vAlong) * smoothstep(1.0, 0.68, vAlong);
    float alpha = center * shown * ends;
    if (alpha < 0.03) discard;
    gl_FragColor = vec4(uColor, alpha * 0.88);
  }
`;
