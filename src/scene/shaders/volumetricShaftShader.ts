import * as THREE from 'three';
import { GLSL_SIMPLEX_2D } from './glslNoise';

export interface VolumetricShaftUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uColor: THREE.IUniform<THREE.Color>;
  uOpacity: THREE.IUniform<number>;
  uSeed: THREE.IUniform<number>;
}

const vertexShader = /* glsl */ `
varying vec3 vNormal;
varying vec3 vViewDir;
varying vec2 vUv;
varying vec3 vWorldPos;

void main() {
  vUv = uv;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;

  vec4 mvPosition = viewMatrix * worldPosition;
  vNormal = normalize(normalMatrix * normal);
  vViewDir = normalize(-mvPosition.xyz);

  gl_Position = projectionMatrix * mvPosition;
}
`;

const fragmentShader = /* glsl */ `
${GLSL_SIMPLEX_2D}

uniform float uTime;
uniform vec3 uColor;
uniform float uOpacity;
uniform float uSeed;

varying vec3 vNormal;
varying vec3 vViewDir;
varying vec2 vUv;
varying vec3 vWorldPos;

void main() {
  // Smooth view-angle Fresnel edge falloff — eliminates all hard cone silhouettes
  float ndotv = abs(dot(normalize(vNormal), normalize(vViewDir)));
  float fresnel = pow(max(ndotv, 0.0001), 2.2);

  // Smooth vertical gradient fade at both apex and floor contact
  float bottomFade = smoothstep(0.0, 0.30, vUv.y);
  float topFade = 1.0 - smoothstep(0.62, 1.0, vUv.y);
  float verticalFade = bottomFade * topFade;

  // Seamless cylindrical Simplex mist drift (continuous around vUv.x = 0..1)
  float theta = vUv.x * 6.28318530718;
  float cx = cos(theta);
  float sz = sin(theta);
  vec2 driftCoord1 = vec2(cx * 1.45 + sz * 0.65 + uSeed, vUv.y * 1.5 - uTime * 0.035);
  vec2 driftCoord2 = vec2(sz * 2.1 - cx * 0.9 + uSeed * 1.7, vUv.y * 2.4 + uTime * 0.025);
  float mist1 = snoise2d(driftCoord1) * 0.5 + 0.5;
  float mist2 = snoise2d(driftCoord2) * 0.5 + 0.5;
  float mistMask = 0.68 + 0.32 * (mist1 * 0.65 + mist2 * 0.35);

  // Soft proximity fade so gliding through the Threshold shaft never clips abruptly
  float camDist = length(cameraPosition - vWorldPos);
  float nearFade = smoothstep(0.7, 3.2, camDist);

  float alpha = fresnel * verticalFade * mistMask * nearFade * uOpacity;
  gl_FragColor = vec4(uColor, alpha);
}
`;

export interface CreateVolumetricShaftOptions {
  color: string;
  opacity: number;
  seed?: number;
}

/**
 * Returns constructor parameters for a soft additive volumetric shaft ShaderMaterial.
 */
export function createVolumetricShaftMaterialParams({
  color,
  opacity,
  seed = 0,
}: CreateVolumetricShaftOptions): THREE.ShaderMaterialParameters {
  const uniforms: VolumetricShaftUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(color) },
    uOpacity: { value: opacity },
    uSeed: { value: seed },
  };

  return {
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  };
}

/**
 * Creates a soft additive volumetric shaft ShaderMaterial with Fresnel edge falloff.
 */
export function createVolumetricShaftMaterial(
  options: CreateVolumetricShaftOptions,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial(createVolumetricShaftMaterialParams(options));
}
