import * as THREE from 'three';
import { GLSL_SIMPLEX_2D } from './glslNoise';

export interface HorizonFieldUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uVoidColor: THREE.IUniform<THREE.Color>;
  uMistColor: THREE.IUniform<THREE.Color>;
  uStoneShadow: THREE.IUniform<THREE.Color>;
  uStoneMid: THREE.IUniform<THREE.Color>;
  uBrassRim: THREE.IUniform<THREE.Color>;
  uFogDensity: THREE.IUniform<number>;
}

const vertexShader = /* glsl */ `
${GLSL_SIMPLEX_2D}

uniform float uTime;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying float vCrest;

float waveElevation(vec2 xz, float t) {
  // Smooth perimeter taper so terrain settles seamlessly into surrounding mist
  float taperX = 1.0 - smoothstep(14.0, 32.0, abs(xz.x));
  float taperFront = smoothstep(-16.0, -24.0, xz.y);
  float taperBack = 1.0 - smoothstep(-50.0, -61.0, xz.y);
  float mask = taperX * taperFront * taperBack;

  // Multi-octave sculpted canyon swells (dramatic basalt ridges)
  float swellA = sin(xz.x * 0.19 + t * 0.24 + xz.y * 0.09) * 0.56;
  float swellB = cos(xz.y * 0.21 - t * 0.18 + xz.x * 0.07) * 0.44;
  float ridgeCrest = abs(snoise2d(xz * 0.075 + vec2(t * 0.032, -t * 0.024))) * 0.88;
  float noiseOct2 = snoise2d(xz * 0.165 + vec2(-t * 0.028, t * 0.036)) * 0.34;

  return (swellA + swellB + ridgeCrest + noiseOct2 - 0.28) * mask;
}

void main() {
  vec4 baseWorld = modelMatrix * vec4(position, 1.0);
  float eps = 0.32;

  float hC = waveElevation(baseWorld.xz, uTime);
  float hX = waveElevation(baseWorld.xz + vec2(eps, 0.0), uTime);
  float hZ = waveElevation(baseWorld.xz + vec2(0.0, eps), uTime);

  vec3 displacedWorld = vec3(baseWorld.x, baseWorld.y + hC, baseWorld.z);
  vec3 tangentX = normalize(vec3(eps, hX - hC, 0.0));
  vec3 tangentZ = normalize(vec3(0.0, hZ - hC, eps));
  vec3 computedNormal = normalize(cross(tangentZ, tangentX));

  vWorldPos = displacedWorld;
  vWorldNormal = computedNormal;
  vCrest = clamp((hC + 0.55) / 1.75, 0.0, 1.0);

  gl_Position = projectionMatrix * viewMatrix * vec4(displacedWorld, 1.0);
}
`;

const fragmentShader = /* glsl */ `
${GLSL_SIMPLEX_2D}

uniform vec3 uVoidColor;
uniform vec3 uMistColor;
uniform vec3 uStoneShadow;
uniform vec3 uStoneMid;
uniform vec3 uBrassRim;
uniform float uFogDensity;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying float vCrest;

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);

  // Fine basalt weave grain for liquid-honed cloth tactility
  float grain = snoise2d(vWorldPos.xz * 2.2) * 0.5 + 0.5;
  vec3 baseStone = mix(uStoneShadow * 0.74, uStoneMid * 0.92, vCrest * 0.72 + grain * 0.18);

  // Soft zenith pine diffuse + grazing brass rim highlights along wave crests
  float zenith = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 keyDir = normalize(vec3(0.28, 0.42, -0.86));
  float keyDiff = max(dot(N, keyDir), 0.0);

  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8);
  float crestMask = smoothstep(0.32, 0.90, vCrest);
  float rimHighlight = fresnel * (0.32 + 0.78 * crestMask) + pow(keyDiff, 2.0) * crestMask * 0.52;

  vec3 surface = baseStone * (0.64 + 0.36 * zenith);
  surface += uBrassRim * rimHighlight * 0.64;

  // Clearing distance glow subtly kissing waves near z = -54
  float clearingGlow = exp(-pow(length(vWorldPos.xz - vec2(0.0, -54.0)) / 9.5, 2.0));
  surface += uBrassRim * clearingGlow * (0.14 + 0.18 * crestMask);

  // Exponential sanctuary mist & smooth perimeter fade into #101312
  float dist = length(cameraPosition - vWorldPos);
  float expFog = 1.0 - exp(-pow(dist * (uFogDensity * 0.84), 2.0));
  vec3 misted = mix(surface, uMistColor, clamp(expFog * 0.88, 0.0, 1.0));

  float edgeX = 1.0 - smoothstep(18.0, 32.5, abs(vWorldPos.x));
  float edgeFront = smoothstep(-15.5, -23.0, vWorldPos.z);
  float edgeBack = 1.0 - smoothstep(-49.0, -60.5, vWorldPos.z);
  float alpha = clamp(edgeX * edgeFront * edgeBack, 0.0, 1.0);

  vec3 finalColor = mix(uVoidColor, misted, alpha);
  gl_FragColor = vec4(finalColor, smoothstep(0.0, 0.14, alpha));
}
`;

/**
 * Returns constructor parameters for the custom GLSL liquid-basalt Horizon Field ShaderMaterial.
 */
export function createHorizonFieldMaterialParams(): THREE.ShaderMaterialParameters {
  const uniforms: HorizonFieldUniforms = {
    uTime: { value: 0 },
    uVoidColor: { value: new THREE.Color('#101312') },
    uMistColor: { value: new THREE.Color('#111714') },
    uStoneShadow: { value: new THREE.Color('#232926') },
    uStoneMid: { value: new THREE.Color('#3A423E') },
    uBrassRim: { value: new THREE.Color('#C69B6D') },
    uFogDensity: { value: 0.042 },
  };

  return {
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: true,
  };
}

/**
 * Creates the custom GLSL liquid-basalt Horizon Field ShaderMaterial.
 */
export function createHorizonFieldMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial(createHorizonFieldMaterialParams());
}
