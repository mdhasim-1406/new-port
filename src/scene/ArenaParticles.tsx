import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { sanctuaryStore } from '../lib/sanctuaryStore';
import { GLSL_CURL_3D } from './shaders/glslNoise';
import { useReducedMotionRef } from './shaders/motionPreference';

const ROTUNDA_CORE_COUNT = 1800;
const ROTUNDA_CLOUD_COUNT = 1620;

function hashUnit(index: number, salt: number): number {
  const x = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

const coreVertexShader = /* glsl */ `
${GLSL_CURL_3D}

uniform float uTime;
uniform float uPixelRatio;
uniform float uDiveIntensity;

attribute vec4 aMeta;
attribute float aColorSeed;

varying float vColorSeed;
varying float vAlpha;
varying float vFogFactor;
varying float vRole;

const float PI = 3.14159265359;
const vec3 CORE_CENTER = vec3(0.0, 1.35, -15.5);
const vec3 CRADLE_TARGET = vec3(0.0, 1.30, -11.9);

void main() {
  float role = aMeta.x;
  float paramA = aMeta.y;
  float paramB = aMeta.z;
  float seed = aMeta.w;

  vColorSeed = aColorSeed;
  vRole = role;

  vec3 worldPos;
  float lifeFade = 1.0;
  float baseSize = 1.0;

  if (role < 0.5) {
    // Rotunda Center Core: swirling gravitational torus + vertical mist cloud
    vec3 localOffset = position - CORE_CENTER;
    float radialDist = length(localOffset.xz);
    float baseAngle = atan(localOffset.z, localOffset.x);
    float angularSpeed = (0.24 + 0.18 * seed) / (0.55 + radialDist * 0.65);
    float angle = baseAngle + uTime * angularSpeed;

    float breathe = 1.0 + 0.06 * sin(uTime * 0.65 + seed * 6.2831);
    vec3 orbited = vec3(
      cos(angle) * radialDist * breathe,
      localOffset.y + sin(uTime * 0.45 + seed * 12.0) * 0.08,
      sin(angle) * radialDist * breathe
    );

    vec3 curl = curlNoise3D((CORE_CENTER + orbited) * 0.72 + vec3(0.0, uTime * 0.14, uTime * 0.09));
    float curlAmp = 0.14 + 0.24 * paramA;
    worldPos = CORE_CENTER + orbited + curl * curlAmp;

    baseSize = mix(1.05, 2.05, paramB);
    lifeFade = mix(0.14, 0.34, seed) * (1.0 - smoothstep(1.55, 2.25, radialDist) * 0.45);
  } else {
    // Coherent energy filament arcing from (0, 1.35, -15.5) to front cradle (0, 1.30, -11.9)
    float t = fract(paramA + uTime * (0.14 + 0.06 * seed));
    vec3 spine = mix(CORE_CENTER, CRADLE_TARGET, t);
    spine.y += sin(PI * t) * 0.36;

    float helixAngle = t * 14.0 - uTime * 1.8 + seed * 6.2831;
    float waist = 0.035 + 0.11 * sin(PI * t);
    vec3 coil = vec3(cos(helixAngle), sin(helixAngle) * 0.72, 0.0) * waist * paramB;
    vec3 curl = curlNoise3D(spine * 1.15 + vec3(uTime * 0.22, 0.0, -uTime * 0.18));

    worldPos = spine + coil + curl * (0.045 * sin(PI * t));
    lifeFade = smoothstep(0.0, 0.14, t) * (1.0 - smoothstep(0.84, 1.0, t)) * 0.42;
    baseSize = mix(1.15, 1.95, seed);
  }

  // Cohesive Z-axis quantum light-streak rush from 0.46 -> 0.52
  float dive = clamp(uDiveIntensity, 0.0, 1.0);
  float warp = dive * dive * (3.0 - 2.0 * dive);
  if (warp > 0.0001) {
    vec3 fromCore = worldPos - CORE_CENTER;
    float xyLen = length(fromCore.xy);
    vec2 xyDir = xyLen > 0.001
      ? fromCore.xy / xyLen
      : vec2(cos(seed * 6.2831), sin(seed * 6.2831));
    vec2 xyPerp = vec2(-xyDir.y, xyDir.x);

    float spiralAngle = warp * (1.1 + 0.9 * seed) + paramA * 6.2831;
    vec2 rotatedDir = xyDir * cos(spiralAngle) + xyPerp * sin(spiralAngle);
    float radialExpand = (1.6 + 5.2 * seed) * warp;
    float streamZ = mix(
      worldPos.z,
      cameraPosition.z + mix(3.8, -11.5, fract(seed * 2.13 + uTime * 1.15)),
      warp
    );

    worldPos.xy = mix(worldPos.xy, CORE_CENTER.xy + rotatedDir * (xyLen + radialExpand), warp);
    worldPos.z = streamZ;

    baseSize *= 1.0 + warp * 1.15;
    lifeFade = mix(lifeFade, mix(0.24, 0.48, seed), warp);
  }

  vec4 mvPosition = viewMatrix * vec4(worldPos, 1.0);
  float camDist = max(length(cameraPosition - worldPos), 0.1);
  float nearFade = mix(
    smoothstep(0.55, 1.85, camDist),
    smoothstep(0.28, 1.15, camDist),
    warp
  );

  vAlpha = lifeFade * nearFade;
  vFogFactor = exp(-pow(camDist * 0.036, 2.0));

  gl_PointSize = clamp(baseSize * (uPixelRatio * 46.0 / max(-mvPosition.z, 0.8)), 1.5, 13.5);
  gl_Position = projectionMatrix * mvPosition;
}
`;

const coreFragmentShader = /* glsl */ `
uniform vec3 uPineAsh;
uniform vec3 uBrass;
uniform vec3 uEmber;
uniform vec3 uCyan;
uniform float uDiveIntensity;

varying float vColorSeed;
varying float vAlpha;
varying float vFogFactor;
varying float vRole;

void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float r2 = dot(uv, uv);
  if (r2 > 0.25) discard;

  float dist = sqrt(r2) * 2.0;
  float bokeh = smoothstep(1.0, 0.34, dist) * (0.58 + 0.42 * exp(-r2 * 10.0));

  vec3 col;
  if (vRole > 0.5) {
    col = mix(uBrass, uEmber, smoothstep(0.45, 0.92, vColorSeed) * 0.72);
  } else if (vColorSeed < 0.16) {
    col = mix(uPineAsh, uCyan, 0.62 + uDiveIntensity * 0.35);
  } else if (vColorSeed < 0.48) {
    col = mix(uPineAsh, uBrass, ((vColorSeed - 0.16) / 0.32) * 0.58);
  } else if (vColorSeed < 0.82) {
    col = mix(uBrass, uEmber, ((vColorSeed - 0.48) / 0.34) * 0.42);
  } else {
    col = mix(uEmber, uBrass, ((vColorSeed - 0.82) / 0.18) * 0.35);
  }

  // Cohesive warm-brass & ice-cyan energy streaks during Quantum Breach (zero RGB confetti)
  vec3 breachBeamCol = mix(uBrass, uCyan, smoothstep(0.35, 0.72, vColorSeed));
  col = mix(col, breachBeamCol, clamp(uDiveIntensity, 0.0, 1.0) * 0.9);

  float alpha = bokeh * vAlpha * vFogFactor;
  gl_FragColor = vec4(col * (0.66 + 0.28 * bokeh + uDiveIntensity * 0.25), alpha);
}
`;

function buildRotundaCoreGeometry(): THREE.BufferGeometry {
  const positions = new Float32Array(ROTUNDA_CORE_COUNT * 3);
  const meta = new Float32Array(ROTUNDA_CORE_COUNT * 4);
  const colorSeed = new Float32Array(ROTUNDA_CORE_COUNT);

  for (let i = 0; i < ROTUNDA_CORE_COUNT; i++) {
    const r0 = hashUnit(i, 1.1);
    const r1 = hashUnit(i, 2.3);
    const r2 = hashUnit(i, 3.7);
    const r3 = hashUnit(i, 5.1);
    const r4 = hashUnit(i, 7.9);

    if (i < ROTUNDA_CLOUD_COUNT) {
      // Gravitational torus + core halo centered at (0, 1.35, -15.5)
      const theta = r0 * Math.PI * 2;
      const phi = r1 * Math.PI * 2;
      const inInnerCloud = r2 < 0.28;
      const majorRadius = inInnerCloud ? 0.22 + r2 * 2.1 : 0.92 + r2 * 0.78;
      const tubeRadius = (inInnerCloud ? 0.26 : 0.42) * Math.sqrt(r3);

      const radial = majorRadius + Math.cos(phi) * tubeRadius;
      const x = Math.cos(theta) * radial;
      const y = 1.35 + Math.sin(phi) * tubeRadius * 0.85 + (r4 - 0.5) * 0.22;
      const z = -15.5 + Math.sin(theta) * radial;

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      meta[i * 4] = 0.0;
      meta[i * 4 + 1] = r3;
      meta[i * 4 + 2] = r4;
      meta[i * 4 + 3] = r0;
      colorSeed[i] = r1;
    } else {
      // Coherent energy filament from (0, 1.35, -15.5) -> (0, 1.30, -11.9)
      const t = r0;
      positions[i * 3] = (r1 - 0.5) * 0.12;
      positions[i * 3 + 1] = 1.35 + Math.sin(Math.PI * t) * 0.36;
      positions[i * 3 + 2] = THREE.MathUtils.lerp(-15.5, -11.9, t);

      meta[i * 4] = 1.0;
      meta[i * 4 + 1] = t;
      meta[i * 4 + 2] = 0.4 + r2 * 0.8;
      meta[i * 4 + 3] = r3;
      colorSeed[i] = 0.35 + r4 * 0.65;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aMeta', new THREE.BufferAttribute(meta, 4));
  geometry.setAttribute('aColorSeed', new THREE.BufferAttribute(colorSeed, 1));
  return geometry;
}

/**
 * GPU curl-noise Rotunda Singularity Core at (0, 1.35, -15.5):
 * 1,800 soft-bokeh particles + front-cradle filament with radial breach warp
 * driven by `sanctuaryStore.diveIntensity` and strict culling past `easedProgress > 0.70`.
 */
export function ArenaParticles() {
  const { viewport } = useThree();
  const reducedMotionRef = useReducedMotionRef();
  const elapsedRef = useRef(0);
  const corePointsRef = useRef<THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>>(null);

  const coreGeometry = useMemo(() => buildRotundaCoreGeometry(), []);

  const coreMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: 1 },
          uDiveIntensity: { value: 0 },
          uPineAsh: { value: new THREE.Color('#5B6E63') },
          uBrass: { value: new THREE.Color('#C69B6D') },
          uEmber: { value: new THREE.Color('#B54636') },
          uCyan: { value: new THREE.Color('#38BDF8') },
        },
        vertexShader: coreVertexShader,
        fragmentShader: coreFragmentShader,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      coreGeometry.dispose();
      coreMaterial.dispose();
    };
  }, [coreGeometry, coreMaterial]);

  useFrame((_state, delta) => {
    const corePoints = corePointsRef.current;
    if (!corePoints) return;

    const visible = sanctuaryStore.easedProgress < 0.52;
    corePoints.visible = visible;
    if (!visible) return;

    const coreMat = corePoints.material;
    coreMat.uniforms.uPixelRatio.value = Math.min(viewport.dpr || 1, 1.5);

    if (reducedMotionRef.current) {
      coreMat.uniforms.uDiveIntensity.value = 0;
      return;
    }

    elapsedRef.current += Math.min(delta, 0.05);
    coreMat.uniforms.uTime.value = elapsedRef.current;
    coreMat.uniforms.uDiveIntensity.value = sanctuaryStore.breachIntensity;
  });

  return (
    <group name="arena-particles">
      <points
        ref={corePointsRef}
        name="rotunda-core-particles"
        geometry={coreGeometry}
        material={coreMaterial}
        frustumCulled={false}
        renderOrder={3}
      />
    </group>
  );
}
