import * as THREE from 'three';
import { GLSL_SIMPLEX_2D } from './glslNoise';

export interface HonedFloorUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uFogDensity: THREE.IUniform<number>;
  uVoidColor: THREE.IUniform<THREE.Color>;
  uMistColor: THREE.IUniform<THREE.Color>;
  uStoneBase: THREE.IUniform<THREE.Color>;
  uStoneMid: THREE.IUniform<THREE.Color>;
  uWarmPoolColor: THREE.IUniform<THREE.Color>;
  uEmberPoolColor: THREE.IUniform<THREE.Color>;
  uPineAshColor: THREE.IUniform<THREE.Color>;
}

const vertexShader = /* glsl */ `
varying vec3 vWorldPos;

void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

const fragmentShader = /* glsl */ `
${GLSL_SIMPLEX_2D}

uniform float uTime;
uniform float uFogDensity;
uniform vec3 uVoidColor;
uniform vec3 uMistColor;
uniform vec3 uStoneBase;
uniform vec3 uStoneMid;
uniform vec3 uWarmPoolColor;
uniform vec3 uEmberPoolColor;
uniform vec3 uPineAshColor;

varying vec3 vWorldPos;

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

float lightPool(vec2 pos, vec2 center, float radius, float softness) {
  float d = length(pos - center);
  return exp(-pow(max(d / max(radius, 0.0001), 0.0001), softness));
}

float ringLine(float r, float targetRadius, float halfWidth, float aa) {
  float d = abs(r - targetRadius);
  return 1.0 - smoothstep(halfWidth, halfWidth + aa, d);
}

void main() {
  vec2 xz = vWorldPos.xz;
  float camDist = length(cameraPosition - vWorldPos);
  float aa = clamp(camDist * 0.0018, 0.004, 0.026);

  // Multi-scale honed basalt mineral grain and subtle ashlar veining
  float macroGrain = snoise2d(xz * 0.24) * 0.5 + 0.5;
  float midGrain = snoise2d(xz * 1.45 + vec2(17.3, -9.1)) * 0.5 + 0.5;
  float fineGrain = snoise2d(xz * 6.8 + vec2(-31.7, 42.4)) * 0.5 + 0.5;
  float microSpeckle = fract(sin(dot(floor(xz * 42.0), vec2(12.9898, 78.233))) * 43758.5453);

  float stonePattern = macroGrain * 0.45 + midGrain * 0.35 + fineGrain * 0.14 + microSpeckle * 0.06;
  vec3 stoneColor = mix(uStoneBase, uStoneMid, smoothstep(0.22, 0.85, stonePattern));

  // Subtle architectural expansion joints along the promenade
  float jointZ = smoothstep(0.032, 0.0, abs(fract((xz.y + 2.0) * 0.1666) - 0.5));
  float jointX = smoothstep(0.025, 0.0, abs(fract(xz.x * 0.125 + 0.5) - 0.5));
  float seam = max(jointZ, jointX) * 0.22;
  stoneColor *= (1.0 - seam);

  // Rotunda mathematical calibration geometry centered at (0, -15.5)
  vec2 rotundaDelta = xz - vec2(0.0, -15.5);
  float r = length(rotundaDelta);
  float theta = atan(rotundaDelta.x, rotundaDelta.y);
  float angleNorm = mod(theta + TAU, TAU) / TAU;

  // Razor-thin concentric calibration rings inside and outside plinth footprint
  float innerRings =
    ringLine(r, 1.35, 0.008, aa) * 0.85 +
    ringLine(r, 2.15, 0.009, aa) * 0.95;
  float outerRings =
    ringLine(r, 4.45, 0.010, aa) * 1.0 +
    ringLine(r, 5.25, 0.008, aa) * 0.72 +
    ringLine(r, 6.35, 0.010, aa) * 0.88 +
    ringLine(r, 7.85, 0.007, aa) * 0.55;

  // 360-degree radial ticks (72 minor @ 5 deg, 12 major @ 30 deg)
  float minorSector = abs(fract(angleNorm * 72.0 + 0.5) - 0.5);
  float minorArcWidth = minorSector * (TAU * max(r, 0.5)) / 72.0;
  float minorTickLine = 1.0 - smoothstep(0.006, 0.006 + aa, minorArcWidth);
  float minorRadialBand = smoothstep(4.48, 4.53, r) * (1.0 - smoothstep(4.76, 4.82, r));
  float minorTicks = minorTickLine * minorRadialBand;

  float majorSector = abs(fract(angleNorm * 12.0 + 0.5) - 0.5);
  float majorArcWidth = majorSector * (TAU * max(r, 0.5)) / 12.0;
  float majorTickLine = 1.0 - smoothstep(0.009, 0.009 + aa, majorArcWidth);
  float majorInnerBand = smoothstep(4.42, 4.47, r) * (1.0 - smoothstep(5.05, 5.12, r));
  float majorOuterBand = smoothstep(6.14, 6.20, r) * (1.0 - smoothstep(6.46, 6.52, r));
  float majorTicks = majorTickLine * max(majorInnerBand, majorOuterBand * 0.85);

  // Subtle inlaid stone texture modulation so lines feel milled into basalt
  float inlayWear = mix(0.76, 1.08, fineGrain);
  float ringDistanceFade = 1.0 - smoothstep(6.2, 9.2, r);
  float ashCalibrations = (innerRings * 0.45 + outerRings + minorTicks * 0.75) * ringDistanceFade * inlayWear;
  float brassCalibrations = (ringLine(r, 4.45, 0.010, aa) * 0.7 + majorTicks + innerRings * 0.55) * ringDistanceFade * inlayWear;

  // Warm brass alignment beam from Rotunda center (0, 0, -15.5) -> active front cradle (0, 0, -11.9)
  float beamSpan = smoothstep(-15.75, -15.25, xz.y) * (1.0 - smoothstep(-11.85, -11.15, xz.y));
  float beamCore = (1.0 - smoothstep(0.010, 0.010 + aa, abs(xz.x))) * beamSpan;
  float beamHalo = exp(-pow(max(abs(xz.x) / 0.34, 0.0001), 1.85)) * beamSpan;
  float beamTravel = 0.78 + 0.22 * sin((xz.y + 15.5) * 2.6 - uTime * 1.4);
  float beamFrontFocus = smoothstep(-15.5, -11.9, xz.y);

  // Baked mathematical overhead light pools:
  // 1. Threshold Archway (z = +6.0) + subtle inner ember spill (z = +4.4)
  float thresholdPool = lightPool(xz, vec2(0.0, 6.0), 4.6, 1.85);
  float thresholdEmber = lightPool(xz, vec2(0.0, 4.3), 3.1, 1.9);

  // 2. Rotunda Center (z = -15.5)
  float rotundaPool = lightPool(xz, vec2(0.0, -15.5), 6.8, 1.75);

  // 3. Rotunda Front Spotlighted Relic (z = -11.9)
  float spotlightPool = lightPool(xz, vec2(0.0, -11.9), 2.75, 2.05);

  // Subtle honed-stone grazing sheen from camera view vector
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  float grazing = pow(max(1.0 - clamp(viewDir.y, 0.0, 1.0), 0.0001), 2.2);
  float honedSheen = mix(0.85, 1.28, fineGrain * 0.6 + macroGrain * 0.4) * (0.25 + 0.75 * grazing);

  vec3 litFloor = stoneColor;
  litFloor += uPineAshColor * ashCalibrations * 0.16;
  litFloor += uWarmPoolColor * brassCalibrations * (0.14 + 0.12 * grazing);
  litFloor += uWarmPoolColor * (beamCore * 0.42 + beamHalo * (0.12 + 0.10 * beamFrontFocus)) * beamTravel;
  litFloor += uWarmPoolColor * (thresholdPool * 0.20 + rotundaPool * 0.14 + spotlightPool * 0.36) * honedSheen;
  litFloor += uEmberPoolColor * (thresholdEmber * 0.13) * honedSheen;

  // Exponential distance fog matching sanctuary fogExp2 (#111714) -> void (#101312)
  float expFog = 1.0 - exp(-pow(max(camDist * uFogDensity, 0.0001), 2.0));
  vec3 fogged = mix(litFloor, uMistColor, clamp(expFog * 0.92, 0.0, 1.0));

  // Smooth boundary dissolve before Horizon opens (z = -28) and along flanks (|x| -> 22)
  float fadeBackZ = smoothstep(-28.0, -19.5, vWorldPos.z);
  float fadeFrontZ = 1.0 - smoothstep(18.0, 24.0, vWorldPos.z);
  float fadeSideX = 1.0 - smoothstep(10.5, 22.5, abs(vWorldPos.x));
  float edgeMask = clamp(fadeBackZ * fadeFrontZ * fadeSideX, 0.0, 1.0);

  vec3 finalColor = mix(uVoidColor, fogged, edgeMask);
  float finalAlpha = smoothstep(0.0, 0.18, edgeMask);

  gl_FragColor = vec4(finalColor, finalAlpha);
}
`;

/**
 * Creates the custom GLSL honed basalt floor ShaderMaterial with Rotunda
 * concentric calibration rings, 360-degree radial ticks, and front-cradle brass alignment beam.
 */
export function createHonedFloorMaterial(): THREE.ShaderMaterial {
  const uniforms: HonedFloorUniforms = {
    uTime: { value: 0 },
    uFogDensity: { value: 0.042 },
    uVoidColor: { value: new THREE.Color('#101312') },
    uMistColor: { value: new THREE.Color('#111714') },
    uStoneBase: { value: new THREE.Color('#161D1A') },
    uStoneMid: { value: new THREE.Color('#272F2B') },
    uWarmPoolColor: { value: new THREE.Color('#C69B6D') },
    uEmberPoolColor: { value: new THREE.Color('#B54636') },
    uPineAshColor: { value: new THREE.Color('#5B6E63') },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: true,
  });
}
