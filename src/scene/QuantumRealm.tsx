import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  sanctuaryStore,
  subscribeFinaleShapeIndex,
  triggerQuantumCollapse,
} from '../lib/sanctuaryStore';
import type { FinaleShapeIndex } from '../types/sanctuary';
import { GLSL_CURL_3D } from './shaders/glslNoise';
import { useReducedMotionRef } from './shaders/motionPreference';

const PARTICLE_COUNT = 2200;

function hashUnit(index: number, salt: number): number {
  const x = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function buildOrbitalGeometry(): THREE.BufferGeometry {
  const pos0 = new Float32Array(PARTICLE_COUNT * 3);
  const pos1 = new Float32Array(PARTICLE_COUNT * 3);
  const pos2 = new Float32Array(PARTICLE_COUNT * 3);
  const seeds = new Float32Array(PARTICLE_COUNT * 3);

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const r0 = hashUnit(i, 1.13);
    const r1 = hashUnit(i, 2.71);
    const r2 = hashUnit(i, 4.19);
    const r3 = hashUnit(i, 6.83);
    const r4 = hashUnit(i, 8.57);

    seeds[i * 3] = r0;
    seeds[i * 3 + 1] = r1;
    seeds[i * 3 + 2] = r2;

    const theta = r0 * Math.PI * 2;
    const phi = Math.acos(2 * r1 - 1);
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);

    // Mode 0: Quantum orbital l=2, m=1 spherical harmonic lobes + nucleus
    {
      const harmonic = Math.abs(sinP * cosP * Math.cos(theta));
      const radius =
        i < 380
          ? 0.12 + Math.pow(r2, 0.7) * 0.42
          : 0.75 + harmonic * 1.95 + (r3 - 0.5) * 0.28;
      pos0[i * 3] = radius * sinP * Math.cos(theta);
      pos0[i * 3 + 1] = radius * cosP;
      pos0[i * 3 + 2] = radius * sinP * Math.sin(theta);
    }

    // Mode 1: Octupole l=3, m=2 harmonic probability shell
    {
      const thetaB = r3 * Math.PI * 2;
      const phiB = Math.acos(2 * r4 - 1);
      const sp = Math.sin(phiB);
      const cp = Math.cos(phiB);
      const octupole = Math.abs(sp * sp * cp * Math.cos(2 * thetaB));
      const shellR =
        i % 4 === 0
          ? 0.25 + r2 * 0.52
          : 1.05 + octupole * 1.85 + (r0 - 0.5) * 0.22;
      pos1[i * 3] = shellR * sp * Math.cos(thetaB);
      pos1[i * 3 + 1] = shellR * cp;
      pos1[i * 3 + 2] = shellR * sp * Math.sin(thetaB);
    }

    // Mode 2: Twisted Quantum Torus Manifold
    {
      const u = r0 * Math.PI * 2;
      const v = r2 * Math.PI * 2;
      const majorR = 1.65;
      const minorR = 0.46 + 0.14 * Math.sin(u * 3.0);
      const radial = majorR + minorR * Math.cos(v) * (0.65 + 0.35 * r3);
      pos2[i * 3] = radial * Math.cos(u);
      pos2[i * 3 + 1] = minorR * Math.sin(v) + 0.24 * Math.sin(u * 2.0);
      pos2[i * 3 + 2] = radial * Math.sin(u);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos0, 3));
  geometry.setAttribute('aPos1', new THREE.BufferAttribute(pos1, 3));
  geometry.setAttribute('aPos2', new THREE.BufferAttribute(pos2, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
  return geometry;
}

const waveVertexShader = /* glsl */ `
uniform float uTime;
uniform float uSignY;
uniform vec2 uCoreXZ;
uniform float uCollapseAge;

varying vec3 vWorldPos;
varying float vWaveHeight;
varying float vRadialDist;

void main() {
  vec4 baseWorld = modelMatrix * vec4(position, 1.0);
  vec2 delta = baseWorld.xz - uCoreXZ;
  float dist = length(delta);
  float angle = atan(delta.y, delta.x);

  float standing = sin(dist * 1.4 - uTime * 1.15) * cos(angle * 3.0);
  float secondary = sin(dist * 0.65 + uTime * 0.72) * 0.38;
  float env = smoothstep(0.5, 4.0, dist) * exp(-dist * 0.032);

  // Radial wave-collapse shockwave expansion
  float shock = 0.0;
  if (uCollapseAge >= 0.0 && uCollapseAge < 4.5) {
    float shockRadius = uCollapseAge * 9.5;
    float band = exp(-pow((dist - shockRadius) * 0.85, 2.0));
    shock = band * exp(-uCollapseAge * 0.75) * 0.42;
  }

  float disp = (standing * 0.24 + secondary * 0.16) * env * uSignY + shock * uSignY;
  vec3 displaced = position + vec3(0.0, 0.0, disp * uSignY);

  vec4 finalWorld = modelMatrix * vec4(displaced, 1.0);
  vWorldPos = finalWorld.xyz;
  vWaveHeight = standing * env;
  vRadialDist = dist;

  gl_Position = projectionMatrix * viewMatrix * finalWorld;
}
`;

const waveFragmentShader = /* glsl */ `
uniform float uTime;
uniform vec2 uCoreXZ;
uniform float uOpacityScale;
uniform float uCollapseAge;
uniform vec3 uTealSlate;
uniform vec3 uBrass;
uniform vec3 uCyan;
uniform vec3 uVacuum;

varying vec3 vWorldPos;
varying float vWaveHeight;
varying float vRadialDist;

void main() {
  vec2 delta = vWorldPos.xz - uCoreXZ;
  float dist = length(delta);
  float angle = atan(delta.y, delta.x);

  float field = sin(dist * 1.4 - uTime * 1.15) * cos(angle * 3.0);
  float fWidth = max(fwidth(field), 0.002);
  float contour = 1.0 - smoothstep(0.0, fWidth * 1.75, abs(field));

  float fineGrid = sin(dist * 2.8 - uTime * 0.8);
  float ringWidth = max(fwidth(fineGrid), 0.002);
  float ringLine = (1.0 - smoothstep(0.0, ringWidth * 1.4, abs(fineGrid))) * 0.42;

  float crestMask = smoothstep(0.15, 0.85, abs(vWaveHeight));
  vec3 lineColor = mix(uTealSlate * 1.65, uBrass, crestMask * 0.75);
  lineColor = mix(lineColor, uCyan, clamp(ringLine * 0.55, 0.0, 0.4));

  float alpha = (contour * 0.34 + ringLine * 0.18 + crestMask * 0.06) * uOpacityScale;

  // Expanding brass-and-cyan radial wave-collapse pulse
  if (uCollapseAge >= 0.0 && uCollapseAge < 4.5) {
    float shockRadius = uCollapseAge * 9.5;
    float shockRing = exp(-pow((dist - shockRadius) * 1.15, 2.0)) * exp(-uCollapseAge * 0.65);
    lineColor = mix(lineColor, mix(uBrass, uCyan, 0.48), clamp(shockRing * 1.4, 0.0, 1.0));
    alpha += shockRing * 0.58;
  }

  float distFade = exp(-pow(dist * 0.044, 2.0));
  float camDist = length(cameraPosition - vWorldPos);
  float nearFade = smoothstep(1.2, 4.5, camDist);

  vec3 col = mix(uVacuum, lineColor, clamp(distFade, 0.0, 1.0));
  gl_FragColor = vec4(col, clamp(alpha * distFade * nearFade, 0.0, 0.85));
}
`;

const ringShaderVertex = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewDir;

void main() {
  vUv = uv;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vNormalView = normalize(normalMatrix * normal);
  vViewDir = normalize(-mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}
`;

const ringShaderFragment = /* glsl */ `
uniform float uTime;
uniform float uSpeed;
uniform float uPhaseOffset;
uniform float uBrassBoost;
uniform float uCollapseAge;
uniform vec3 uBrass;
uniform vec3 uCyan;
uniform vec3 uTealSlate;

varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewDir;

void main() {
  float theta = vUv.x * 6.28318530718;
  float pulseWaveA = pow(0.5 + 0.5 * cos(theta * 2.0 - uTime * uSpeed + uPhaseOffset), 7.0);
  float pulseWaveB = pow(0.5 + 0.5 * cos(theta * 3.0 + uTime * (uSpeed * 0.7) + uPhaseOffset * 1.7), 10.0);

  float ndotv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
  float edgeGlow = pow(1.0 - ndotv, 1.4);

  vec3 baseCol = mix(uTealSlate, uBrass, 0.42 + uBrassBoost * 0.45);
  vec3 pulseCol = mix(uBrass, uCyan, 0.25 + 0.35 * pulseWaveB);
  vec3 col = mix(baseCol, pulseCol, clamp(pulseWaveA * 0.85 + pulseWaveB * 0.5 + uBrassBoost * 0.35, 0.0, 1.0));

  float shockBoost = 0.0;
  if (uCollapseAge >= 0.0 && uCollapseAge < 2.2) {
    shockBoost = exp(-uCollapseAge * 1.8) * 0.8;
    col = mix(col, mix(uBrass, uCyan, 0.5), 0.5 * shockBoost);
  }

  float alpha = clamp(0.28 + pulseWaveA * 0.62 + pulseWaveB * 0.35 + edgeGlow * 0.22 + uBrassBoost * 0.25 + shockBoost * 0.35, 0.0, 0.96);
  gl_FragColor = vec4(col * (1.05 + pulseWaveA * 0.5 + uBrassBoost * 0.4), alpha);
}
`;

const cloudVertexShader = /* glsl */ `
${GLSL_CURL_3D}

uniform float uTime;
uniform float uPixelRatio;
uniform float uMorphProgress;
uniform vec3 uFromWeights;
uniform vec3 uToWeights;
uniform vec3 uPointer;
uniform float uPointerStrength;
uniform float uCollapseAge;
uniform float uHarmonicGain;

attribute vec3 aPos1;
attribute vec3 aPos2;
attribute vec3 aSeed;

varying float vColorSeed;
varying float vAlpha;
varying float vEnergy;

const float PI = 3.14159265359;

vec3 pickShape(vec3 weights) {
  return position * weights.x + aPos1 * weights.y + aPos2 * weights.z;
}

void main() {
  vColorSeed = aSeed.x;

  vec3 p0 = pickShape(uFromWeights);
  vec3 p1 = pickShape(uToWeights);
  float easedMorph = uMorphProgress * uMorphProgress * (3.0 - 2.0 * uMorphProgress);
  float transitionArc = sin(PI * clamp(uMorphProgress, 0.0, 1.0));

  vec3 localPos = mix(p0, p1, easedMorph);
  vec3 curl = curlNoise3D(localPos * 0.75 + vec3(uTime * 0.16, -uTime * 0.11, uTime * 0.14));
  localPos += curl * (0.045 + transitionArc * 0.34);

  // Expanding wave-collapse shockwave pulse across the probability cloud
  float shockBoost = 0.0;
  if (uCollapseAge >= 0.0 && uCollapseAge < 3.0) {
    float rDist = length(localPos);
    float shockRadius = uCollapseAge * 3.8;
    float shockBand = exp(-pow((rDist - shockRadius) * 2.1, 2.0)) * exp(-uCollapseAge * 1.1);
    localPos += normalize(localPos + vec3(1e-4)) * (shockBand * 0.48);
    shockBoost = shockBand;
  }

  // Real-time 3D cursor probability parting
  vec3 ptrDelta = localPos - uPointer;
  float ptrDist = length(ptrDelta);
  float influence = (1.0 - smoothstep(0.15, 1.65, ptrDist)) * uPointerStrength;
  if (influence > 0.001) {
    vec3 pushDir = normalize(ptrDelta + vec3(0.001, 0.002, 0.001));
    vec3 swirlDir = normalize(cross(pushDir, vec3(0.0, 1.0, 0.0)) + vec3(1e-4));
    localPos += pushDir * (influence * 0.65) + swirlDir * (influence * 0.35 * (0.4 + aSeed.z));
  }

  vec4 worldPos = modelMatrix * vec4(localPos, 1.0);
  vec4 mvPos = viewMatrix * worldPos;
  float camDist = max(length(cameraPosition - worldPos.xyz), 0.1);
  float nearFade = smoothstep(0.9, 2.6, camDist);

  vEnergy = clamp(influence + transitionArc * 0.55 + shockBoost + uHarmonicGain * 0.35, 0.0, 1.0);
  vAlpha = nearFade * mix(0.24, 0.52, aSeed.y);

  float pointScale = mix(0.9, 1.9, aSeed.z) + vEnergy * 0.7;
  gl_PointSize = clamp(pointScale * (uPixelRatio * 48.0 / max(-mvPos.z, 0.8)), 1.5, 11.5);
  gl_Position = projectionMatrix * mvPos;
}
`;

const cloudFragmentShader = /* glsl */ `
uniform vec3 uBrass;
uniform vec3 uCyan;
uniform vec3 uBone;
uniform vec3 uTealSlate;

varying float vColorSeed;
varying float vAlpha;
varying float vEnergy;

void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float r2 = dot(uv, uv);
  if (r2 > 0.25) discard;

  float radial = exp(-r2 * 14.0) * smoothstep(0.5, 0.06, sqrt(r2));

  vec3 baseCol;
  if (vColorSeed < 0.35) {
    baseCol = mix(uTealSlate * 1.4, uCyan, vColorSeed / 0.35 * 0.72);
  } else if (vColorSeed < 0.78) {
    baseCol = mix(uBrass, uBone, (vColorSeed - 0.35) / 0.43 * 0.42);
  } else {
    baseCol = mix(uBone, uCyan, 0.24);
  }

  vec3 hotCol = mix(uBrass, uBone, 0.55);
  vec3 col = mix(baseCol, hotCol, vEnergy * 0.72);
  float alpha = radial * vAlpha * (0.95 + vEnergy * 0.45);

  gl_FragColor = vec4(col * (0.78 + 0.38 * radial + vEnergy * 0.4), alpha);
}
`;

function weightsForShape(index: FinaleShapeIndex): THREE.Vector3 {
  if (index === 0) return new THREE.Vector3(1, 0, 0);
  if (index === 1) return new THREE.Vector3(0, 1, 0);
  return new THREE.Vector3(0, 0, 1);
}

/**
 * Realm B: The Quantum Dimension (centered at origin inside SanctuaryWorld's realmBRef,
 * strictly visible only when easedProgress >= 0.60).
 *
 * Features dual standing-wave interference planes + right-framed precessing
 * Quantum Contact Singularity (3 photon orbital wave-rings + 2,200 harmonic probability particles)
 * with live Contact hover resonance and Click / Copy-Email wave-collapse shockwaves.
 */
export function QuantumRealm() {
  const { camera, size, viewport } = useThree();
  const reducedMotionRef = useReducedMotionRef();

  const lowerPlaneMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const zenithPlaneMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const cloudMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const coreGroupRef = useRef<THREE.Group>(null);
  const ringRefs = useRef<(THREE.Mesh | null)[]>([
    null,
    null,
    null,
  ]);

  const elapsedRef = useRef(0);
  const collapseStartShaderTimeRef = useRef(-100);
  const lastCollapseTokenRef = useRef(sanctuaryStore.quantumCollapseTime);

  const fromShapeRef = useRef<FinaleShapeIndex>(0);
  const toShapeRef = useRef<FinaleShapeIndex>(sanctuaryStore.finaleShapeIndex);
  const morphProgressRef = useRef(1);
  const autoCycleTimerRef = useRef(0);

  const dampedPtrRef = useRef(new THREE.Vector3(99, 99, 99));
  const ptrStrengthRef = useRef(0);
  const brassBoostRef = useRef(0);
  const speedScaleRef = useRef(1);
  const harmonicAlignRef = useRef(0);

  const scratchRef = useRef({
    corePos: new THREE.Vector3(2.2, 0.2, -1.5),
    rayDir: new THREE.Vector3(),
    ndc: new THREE.Vector3(),
    planeNormal: new THREE.Vector3(),
    intersectPt: new THREE.Vector3(),
    ray: new THREE.Ray(),
    plane: new THREE.Plane(),
  });

  const planeGeo = useMemo(() => new THREE.PlaneGeometry(92, 92, 64, 64), []);
  const cloudGeo = useMemo(() => buildOrbitalGeometry(), []);
  const ringGeos = useMemo(
    () => [
      new THREE.TorusGeometry(1.65, 0.015, 16, 128),
      new THREE.TorusGeometry(2.25, 0.014, 16, 128),
      new THREE.TorusGeometry(2.85, 0.013, 16, 128),
    ],
    [],
  );

  const waveMaterials = useMemo(() => {
    const common = {
      uTime: 0,
      uCollapseAge: -10,
      uCoreXZ: new THREE.Vector2(2.2, -1.5),
      uTealSlate: new THREE.Color('#1E3A44'),
      uBrass: new THREE.Color('#C69B6D'),
      uCyan: new THREE.Color('#38BDF8'),
      uVacuum: new THREE.Color('#080C10'),
    };

    const lower = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: common.uTime },
        uSignY: { value: 1.0 },
        uCoreXZ: { value: common.uCoreXZ.clone() },
        uCollapseAge: { value: common.uCollapseAge },
        uOpacityScale: { value: 1.0 },
        uTealSlate: { value: common.uTealSlate.clone() },
        uBrass: { value: common.uBrass.clone() },
        uCyan: { value: common.uCyan.clone() },
        uVacuum: { value: common.uVacuum.clone() },
      },
      vertexShader: waveVertexShader,
      fragmentShader: waveFragmentShader,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });

    const zenith = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: common.uTime },
        uSignY: { value: -1.0 },
        uCoreXZ: { value: common.uCoreXZ.clone() },
        uCollapseAge: { value: common.uCollapseAge },
        uOpacityScale: { value: 0.42 },
        uTealSlate: { value: common.uTealSlate.clone() },
        uBrass: { value: common.uBrass.clone() },
        uCyan: { value: common.uCyan.clone() },
        uVacuum: { value: common.uVacuum.clone() },
      },
      vertexShader: waveVertexShader,
      fragmentShader: waveFragmentShader,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });

    return { lower, zenith };
  }, []);

  const ringMaterials = useMemo(
    () =>
      [0, 1, 2].map(
        (idx) =>
          new THREE.ShaderMaterial({
            uniforms: {
              uTime: { value: 0 },
              uSpeed: { value: 1.5 + idx * 0.45 },
              uPhaseOffset: { value: idx * 2.1 },
              uBrassBoost: { value: 0 },
              uCollapseAge: { value: -10 },
              uBrass: { value: new THREE.Color('#C69B6D') },
              uCyan: { value: new THREE.Color('#38BDF8') },
              uTealSlate: { value: new THREE.Color('#1E3A44') },
            },
            vertexShader: ringShaderVertex,
            fragmentShader: ringShaderFragment,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            toneMapped: false,
          }),
      ),
    [],
  );

  const cloudMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: 1 },
          uMorphProgress: { value: 1 },
          uFromWeights: { value: new THREE.Vector3(1, 0, 0) },
          uToWeights: { value: new THREE.Vector3(1, 0, 0) },
          uPointer: { value: new THREE.Vector3(99, 99, 99) },
          uPointerStrength: { value: 0 },
          uCollapseAge: { value: -10 },
          uHarmonicGain: { value: 0 },
          uBrass: { value: new THREE.Color('#C69B6D') },
          uCyan: { value: new THREE.Color('#38BDF8') },
          uBone: { value: new THREE.Color('#EAE6DF') },
          uTealSlate: { value: new THREE.Color('#1E3A44') },
        },
        vertexShader: cloudVertexShader,
        fragmentShader: cloudFragmentShader,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [],
  );

  useEffect(() => {
    lowerPlaneMatRef.current = waveMaterials.lower;
    zenithPlaneMatRef.current = waveMaterials.zenith;
    cloudMatRef.current = cloudMaterial;
    return () => {
      planeGeo.dispose();
      cloudGeo.dispose();
      ringGeos.forEach((g) => g.dispose());
      waveMaterials.lower.dispose();
      waveMaterials.zenith.dispose();
      ringMaterials.forEach((m) => m.dispose());
      cloudMaterial.dispose();
    };
  }, [planeGeo, cloudGeo, ringGeos, waveMaterials, ringMaterials, cloudMaterial]);

  useEffect(() => {
    return subscribeFinaleShapeIndex((nextIdx) => {
      if (nextIdx === toShapeRef.current) return;
      fromShapeRef.current = toShapeRef.current;
      toShapeRef.current = nextIdx;
      morphProgressRef.current = 0;
      autoCycleTimerRef.current = 0;
    });
  }, []);

  useFrame((_state, delta) => {
    // Strictly zero GPU uniform work while in Sanctuary Realm A
    if (sanctuaryStore.easedProgress < 0.60) return;

    const dt = Math.min(delta, 0.05);
    const reduced = reducedMotionRef.current;
    if (!reduced) {
      elapsedRef.current += dt;
    }

    // Detect collapse event triggered via UI Copy Email or Core Click
    if (sanctuaryStore.quantumCollapseTime !== lastCollapseTokenRef.current) {
      lastCollapseTokenRef.current = sanctuaryStore.quantumCollapseTime;
      collapseStartShaderTimeRef.current = elapsedRef.current;
    }
    const collapseAge =
      collapseStartShaderTimeRef.current >= 0
        ? elapsedRef.current - collapseStartShaderTimeRef.current
        : -10;

    // Responsive positioning: right 52% on desktop vs upper center on mobile
    const desktopWeight = smoothstep(768, 1024, size.width);
    const { corePos } = scratchRef.current;
    corePos.set(
      THREE.MathUtils.lerp(0.0, 2.2, desktopWeight),
      THREE.MathUtils.lerp(1.72, 0.2, desktopWeight),
      THREE.MathUtils.lerp(-2.8, -1.5, desktopWeight),
    );
    if (coreGroupRef.current) {
      coreGroupRef.current.position.copy(corePos);
      coreGroupRef.current.scale.setScalar(THREE.MathUtils.lerp(0.82, 1.0, desktopWeight));
    }

    // Gentle auto-morph every ~9s while hovered or resting in Realm B
    if (!reduced && sanctuaryStore.easedProgress >= 0.80) {
      autoCycleTimerRef.current += dt;
      if (autoCycleTimerRef.current >= 9.0) {
        autoCycleTimerRef.current = 0;
        const nextShape = ((toShapeRef.current + 1) % 3) as FinaleShapeIndex;
        fromShapeRef.current = toShapeRef.current;
        toShapeRef.current = nextShape;
        morphProgressRef.current = 0;
        sanctuaryStore.finaleShapeIndex = nextShape;
      }
    }

    if (morphProgressRef.current < 1) {
      morphProgressRef.current = Math.min(
        1,
        morphProgressRef.current + (reduced ? 1 : dt * 0.72),
      );
    }

    // Live interactive Contact hover resonance
    const hovered = sanctuaryStore.hoveredContactAction;
    const targetBrass = hovered === 'email' ? 1.0 : hovered ? 0.45 : 0.0;
    const targetSpeed =
      hovered === 'github' || hovered === 'linkedin' || hovered === 'resume' ? 2.4 : 1.0;
    const targetAlign = hovered === 'email' ? 1.0 : 0.0;

    brassBoostRef.current = THREE.MathUtils.damp(brassBoostRef.current, targetBrass, 6.0, dt);
    speedScaleRef.current = THREE.MathUtils.damp(speedScaleRef.current, targetSpeed, 5.0, dt);
    harmonicAlignRef.current = THREE.MathUtils.damp(
      harmonicAlignRef.current,
      targetAlign,
      5.2,
      dt,
    );

    // Update dual standing-wave interference planes
    for (const mat of [waveMaterials.lower, waveMaterials.zenith]) {
      mat.uniforms.uTime.value = elapsedRef.current;
      mat.uniforms.uCollapseAge.value = collapseAge;
      mat.uniforms.uCoreXZ.value.set(corePos.x, corePos.z);
    }

    // Update 3 precessing probability orbital wave-rings
    const tiltLerp = 1 - harmonicAlignRef.current * 0.84;
    const ringTilts: readonly [number, number, number][] = [
      [Math.PI / 2 + 0.34 * tiltLerp, 0.28 * tiltLerp, 0.14],
      [Math.PI / 2 - 0.52 * tiltLerp, -0.42 * tiltLerp, -0.22],
      [Math.PI / 2 + 0.18 * tiltLerp, 0.64 * tiltLerp, 0.36],
    ];

    ringRefs.current.forEach((mesh, idx) => {
      if (!mesh) return;
      const [bx, by, bz] = ringTilts[idx];
      const precess = reduced ? 0 : elapsedRef.current * (0.14 + idx * 0.06) * speedScaleRef.current;
      mesh.rotation.set(
        bx + Math.sin(precess * 0.7) * 0.09 * tiltLerp,
        by + precess * (idx % 2 === 0 ? 1 : -1) * 0.55,
        bz,
      );
      const rMat = ringMaterials[idx];
      rMat.uniforms.uTime.value = elapsedRef.current * speedScaleRef.current;
      rMat.uniforms.uBrassBoost.value = brassBoostRef.current;
      rMat.uniforms.uCollapseAge.value = collapseAge;
    });

    // Raycast 3D pointer onto core plane for cursor particle parting
    const scratch = scratchRef.current;
    const ptrActive = !reduced && sanctuaryStore.activeChamber >= 2;
    ptrStrengthRef.current = THREE.MathUtils.damp(
      ptrStrengthRef.current,
      ptrActive ? 1 : 0,
      5.5,
      dt,
    );

    if (ptrActive) {
      scratch.ndc.set(sanctuaryStore.pointer.x, sanctuaryStore.pointer.y, 0.5).unproject(camera);
      scratch.rayDir.copy(scratch.ndc).sub(camera.position).normalize();
      scratch.ray.set(camera.position, scratch.rayDir);
      scratch.planeNormal.copy(camera.position).sub(corePos).normalize();
      scratch.plane.setFromNormalAndCoplanarPoint(scratch.planeNormal, corePos);
      if (scratch.ray.intersectPlane(scratch.plane, scratch.intersectPt)) {
        scratch.intersectPt.sub(corePos);
        dampedPtrRef.current.lerp(scratch.intersectPt, 1 - Math.exp(-9.0 * dt));
      }
    }

    const cloudMat = cloudMatRef.current;
    if (cloudMat) {
      cloudMat.uniforms.uTime.value = elapsedRef.current;
      cloudMat.uniforms.uPixelRatio.value = Math.min(viewport.dpr || 1, 1.5);
      cloudMat.uniforms.uMorphProgress.value = morphProgressRef.current;
      cloudMat.uniforms.uFromWeights.value.copy(weightsForShape(fromShapeRef.current));
      cloudMat.uniforms.uToWeights.value.copy(weightsForShape(toShapeRef.current));
      cloudMat.uniforms.uPointer.value.copy(dampedPtrRef.current);
      cloudMat.uniforms.uPointerStrength.value = ptrStrengthRef.current;
      cloudMat.uniforms.uCollapseAge.value = collapseAge;
      cloudMat.uniforms.uHarmonicGain.value = brassBoostRef.current;
    }
  });

  return (
    <group name="quantum-realm">
      {/* Subtle quantum local core radiance */}
      <pointLight position={[2.2, 2.2, 1.5]} color="#C69B6D" intensity={9} distance={18} decay={2} />
      <pointLight position={[-2.5, 1.6, 4.0]} color="#1E3A44" intensity={6} distance={22} decay={2} />

      {/* Dual Standing-Wave Probability Interference Planes */}
      <mesh
        name="quantum-wave-floor"
        geometry={planeGeo}
        material={waveMaterials.lower}
        position={[0, -2.4, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        frustumCulled={false}
      />
      <mesh
        name="quantum-wave-zenith"
        geometry={planeGeo}
        material={waveMaterials.zenith}
        position={[0, 5.2, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        frustumCulled={false}
      />

      {/* Precessing Quantum Contact Singularity */}
      <group ref={coreGroupRef} position={[2.2, 0.2, -1.5]} name="quantum-contact-core">
        {ringGeos.map((geo, idx) => (
          <mesh
            key={idx}
            ref={(el) => {
              ringRefs.current[idx] = el;
            }}
            geometry={geo}
            material={ringMaterials[idx]}
          />
        ))}

        <points
          name="quantum-probability-cloud"
          geometry={cloudGeo}
          material={cloudMaterial}
          frustumCulled={false}
        />

        {/* Subtle inner vacuum-brass singularity core */}
        <mesh>
          <icosahedronGeometry args={[0.14, 1]} />
          <meshStandardMaterial
            color="#C69B6D"
            emissive="#C69B6D"
            emissiveIntensity={0.65}
            roughness={0.22}
            metalness={0.88}
          />
        </mesh>

        {/* Interactive click target for wave-collapse ripple + orbital shift */}
        <mesh
          onClick={(e) => {
            e.stopPropagation();
            if (sanctuaryStore.easedProgress < 0.64) return;
            triggerQuantumCollapse();
          }}
        >
          <sphereGeometry args={[2.9, 16, 12]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>
    </group>
  );
}
