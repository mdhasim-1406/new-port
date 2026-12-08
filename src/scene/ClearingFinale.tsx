import { useEffect, useMemo, useRef } from 'react';
import { type ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  cycleFinaleShape,
  sanctuaryStore,
  subscribeFinaleShapeIndex,
} from '../lib/sanctuaryStore';
import type { FinaleShapeIndex } from '../types/sanctuary';
import { GLSL_CURL_3D } from './shaders/glslNoise';
import { useReducedMotionRef } from './shaders/motionPreference';

const PARTICLE_COUNT = 2400;
const FINALE_CENTER = new THREE.Vector3(0, 0.72, -54.5);
const AUTO_CYCLE_SECONDS = 9.0;
const MORPH_DURATION_SECONDS = 1.85;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

function hashUnit(index: number, salt: number): number {
  const x = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function shapeIndexToWeights(index: FinaleShapeIndex, target: THREE.Vector3): THREE.Vector3 {
  target.set(index === 0 ? 1 : 0, index === 1 ? 1 : 0, index === 2 ? 1 : 0);
  return target;
}

function buildSculptureGeometry(): THREE.BufferGeometry {
  const pos0 = new Float32Array(PARTICLE_COUNT * 3);
  const pos1 = new Float32Array(PARTICLE_COUNT * 3);
  const pos2 = new Float32Array(PARTICLE_COUNT * 3);
  const seeds = new Float32Array(PARTICLE_COUNT * 3);

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const r0 = hashUnit(i, 1.7);
    const r1 = hashUnit(i, 3.3);
    const r2 = hashUnit(i, 5.9);
    const r3 = hashUnit(i, 7.1);
    const r4 = hashUnit(i, 11.3);

    seeds[i * 3] = r0;
    seeds[i * 3 + 1] = r1;
    seeds[i * 3 + 2] = r2;

    // Shape 0: Singularity Torus (widened orbital halo + inner singularity eye ring, radius ~4.4m)
    {
      if (i % 10 === 0) {
        const angle = r0 * Math.PI * 2;
        const innerR = 1.25 + (r1 - 0.5) * 0.28;
        pos0[i * 3] = Math.cos(angle) * innerR;
        pos0[i * 3 + 1] = (r2 - 0.5) * 0.24;
        pos0[i * 3 + 2] = Math.sin(angle) * innerR;
      } else {
        const u = (i / PARTICLE_COUNT) * Math.PI * 2 + r0 * 0.12;
        const strand = (i % 3) * ((Math.PI * 2) / 3);
        const v = u * 2.0 + strand + (r1 - 0.5) * 0.85;
        const majorR = 3.25 + Math.sin(u * 3.0) * 0.16;
        const minorR = 0.78 * (0.45 + 0.55 * Math.sqrt(r2));
        const ring = majorR + Math.cos(v) * minorR;

        pos0[i * 3] = Math.cos(u) * ring;
        pos0[i * 3 + 1] = Math.sin(v) * minorR * 0.84;
        pos0[i * 3 + 2] = Math.sin(u) * ring;
      }
    }

    // Shape 1: Concentric Latent Core (3 widened Fibonacci shells + 4.35m equatorial halo)
    {
      if (i % 8 === 0) {
        const angle = r0 * Math.PI * 2;
        const haloR = 4.35 + (r1 - 0.5) * 0.22;
        pos1[i * 3] = Math.cos(angle) * haloR;
        pos1[i * 3 + 1] = (r2 - 0.5) * 0.12;
        pos1[i * 3 + 2] = Math.sin(angle) * haloR;
      } else {
        const shellPick = i % 3;
        const shellRadius = shellPick === 0 ? 1.25 : shellPick === 1 ? 2.45 : 3.65;
        const fibIdx = Math.floor(i / 3);
        const fibCount = Math.ceil(PARTICLE_COUNT / 3);
        const y = 1 - (fibIdx / Math.max(1, fibCount - 1)) * 2;
        const radAtY = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = GOLDEN_ANGLE * fibIdx + shellPick * 1.1;
        const jitter = 1.0 + (r3 - 0.5) * 0.06;

        pos1[i * 3] = Math.cos(theta) * radAtY * shellRadius * jitter;
        pos1[i * 3 + 1] = y * shellRadius * jitter;
        pos1[i * 3 + 2] = Math.sin(theta) * radAtY * shellRadius * jitter;
      }
    }

    // Shape 2: Continuous Mobius Manifold (widened orbital sweep, outer radius ~4.4m)
    {
      const u = r0 * Math.PI * 2;
      const v = (r1 - 0.5) * 1.95;
      const halfU = u * 0.5;
      const radius = 3.45;
      const cosH = Math.cos(halfU);
      const sinH = Math.sin(halfU);

      const xBase = (radius + v * cosH) * Math.cos(u);
      const yBase = v * sinH;
      const zBase = (radius + v * cosH) * Math.sin(u);

      // Subtle volumetric shell thickness along local normal
      const thickness = (r4 - 0.5) * 0.22;
      pos2[i * 3] = xBase - sinH * Math.cos(u) * thickness;
      pos2[i * 3 + 1] = yBase + cosH * thickness;
      pos2[i * 3 + 2] = zBase - sinH * Math.sin(u) * thickness;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos0, 3));
  geometry.setAttribute('aPos1', new THREE.BufferAttribute(pos1, 3));
  geometry.setAttribute('aPos2', new THREE.BufferAttribute(pos2, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
  return geometry;
}

const finaleVertexShader = /* glsl */ `
${GLSL_CURL_3D}

uniform float uTime;
uniform float uPixelRatio;
uniform float uMorphProgress;
uniform vec3 uFromWeights;
uniform vec3 uToWeights;
uniform vec3 uPointer;
uniform float uPointerStrength;

attribute vec3 aPos1;
attribute vec3 aPos2;
attribute vec3 aSeed;

varying float vColorSeed;
varying float vMorphBurst;
varying float vRepelHeat;
varying float vAlpha;
varying float vFogFactor;
varying float vScreenMask;

const float PI = 3.14159265359;

vec3 selectShapePos(vec3 weights) {
  return position * weights.x + aPos1 * weights.y + aPos2 * weights.z;
}

void main() {
  vColorSeed = aSeed.x;

  vec3 fromPos = selectShapePos(uFromWeights);
  vec3 toPos = selectShapePos(uToWeights);

  // Smooth S-curve morphing with curl-noise transition swirl
  float easedMorph = uMorphProgress * uMorphProgress * (3.0 - 2.0 * uMorphProgress);
  float transitionArc = sin(PI * clamp(uMorphProgress, 0.0, 1.0));
  vMorphBurst = transitionArc;

  vec3 blended = mix(fromPos, toPos, easedMorph);
  vec3 curlField = curlNoise3D(blended * 0.55 + vec3(uTime * 0.18, -uTime * 0.12, uTime * 0.15));

  // Ambient micro-breathing + dramatic transition expansion swirl
  float idleBreath = 0.055 + 0.04 * aSeed.y;
  float morphSwirl = transitionArc * (0.72 + 0.45 * aSeed.z);
  vec3 localPos = blended + curlField * (idleBreath + morphSwirl);
  localPos += normalize(blended + vec3(1e-4)) * (transitionArc * 0.34 * (aSeed.y - 0.3));

  // Real-time 3D cursor repulsion & curl-swirl parting in local sculpture space
  vec3 deltaPtr = localPos - uPointer;
  float ptrDist = length(deltaPtr);
  float repelRadius = 2.15;
  float influence = (1.0 - smoothstep(0.18, repelRadius, ptrDist)) * uPointerStrength;
  vRepelHeat = influence;

  if (influence > 0.001) {
    vec3 pushDir = normalize(deltaPtr + vec3(0.001, 0.002, 0.001));
    vec3 swirlDir = normalize(cross(pushDir, vec3(0.0, 0.0, 1.0)) + vec3(1e-4));
    localPos += pushDir * (influence * 0.96);
    localPos += swirlDir * (influence * 0.58 * (0.5 + aSeed.z));
  }

  vec4 worldPosition = modelMatrix * vec4(localPos, 1.0);
  vec4 mvPosition = viewMatrix * worldPosition;
  float camDist = max(length(cameraPosition - worldPosition.xyz), 0.1);
  float nearFade = smoothstep(0.8, 2.5, camDist);

  // Central text-corridor alpha attenuator: keep Contact headline & email
  // (y in [0.9 .. 2.3], |x| < 2.2) over 100% unobstructed dark sanctuary space
  float corridorX = 1.0 - smoothstep(1.45, 2.55, abs(worldPosition.x));
  float corridorY =
    smoothstep(0.65, 1.08, worldPosition.y) *
    (1.0 - smoothstep(2.12, 2.65, worldPosition.y));
  vScreenMask = 1.0 - corridorX * corridorY;

  vAlpha = nearFade * mix(0.24, 0.46, aSeed.y);
  vFogFactor = exp(-pow(max(camDist - 11.5, 0.0) * 0.068, 2.0));
  float size = mix(1.05, 2.05, aSeed.z) + influence * 0.75 + transitionArc * 0.4;

  gl_PointSize = clamp(size * (uPixelRatio * 54.0 / max(-mvPosition.z, 0.8)), 1.5, 11.5);
  gl_Position = projectionMatrix * mvPosition;
}
`;

const finaleFragmentShader = /* glsl */ `
uniform vec3 uPineAsh;
uniform vec3 uBrass;
uniform vec3 uBone;
uniform vec3 uEmber;

varying float vColorSeed;
varying float vMorphBurst;
varying float vRepelHeat;
varying float vAlpha;
varying float vFogFactor;
varying float vScreenMask;

void main() {
  if (vScreenMask <= 0.005) discard;

  vec2 uv = gl_PointCoord - 0.5;
  float r2 = dot(uv, uv);
  if (r2 > 0.25) discard;

  float dist = sqrt(r2) * 2.0;
  float radial = smoothstep(1.0, 0.30, dist) * (0.58 + 0.42 * exp(-r2 * 10.0));

  vec3 baseCol;
  if (vColorSeed < 0.36) {
    baseCol = mix(uPineAsh, uBrass, vColorSeed / 0.36 * 0.55);
  } else if (vColorSeed < 0.78) {
    baseCol = mix(uBrass, uBone, (vColorSeed - 0.36) / 0.42 * 0.52);
  } else if (vColorSeed < 0.94) {
    baseCol = mix(uBone, uBrass, 0.22);
  } else {
    baseCol = mix(uEmber, uBrass, 0.45);
  }

  // Highlight displaced cursor & morph particles with warm brass/bone energy without white-out
  vec3 hotCol = mix(uBrass, uBone, 0.55);
  vec3 col = mix(baseCol, hotCol, clamp(vRepelHeat * 0.70 + vMorphBurst * 0.32, 0.0, 1.0));

  float intensity = 0.62 + 0.24 * radial + vRepelHeat * 0.32;
  gl_FragColor = vec4(col * intensity, radial * vAlpha * vFogFactor * vScreenMask);
}
`;

/**
 * Chamber 03 Singularity Finale at (0, 0.72, -54.5):
 * 2,400-particle GPU morphing orbital halo precomputing Singularity Torus,
 * Concentric Latent Core, and Continuous Mobius Manifold with auto-cycling,
 * central text-corridor alpha attenuation, click cycling, and 3D cursor repulsion.
 */
export function ClearingFinale() {
  const { camera, viewport } = useThree();
  const reducedMotionRef = useReducedMotionRef();

  const groupRef = useRef<THREE.Group>(null);
  const pointsRef = useRef<THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>>(null);
  const elapsedRef = useRef(0);
  const cycleTimerRef = useRef(0);

  const fromShapeRef = useRef<FinaleShapeIndex>(sanctuaryStore.finaleShapeIndex);
  const toShapeRef = useRef<FinaleShapeIndex>(sanctuaryStore.finaleShapeIndex);
  const morphProgressRef = useRef(1);
  const isHoveredRef = useRef(false);

  const scratchRef = useRef({
    ndc: new THREE.Vector2(),
    raycaster: new THREE.Raycaster(),
    camDir: new THREE.Vector3(),
    plane: new THREE.Plane(),
    worldHit: new THREE.Vector3(),
    localHit: new THREE.Vector3(),
    dampedPointer: new THREE.Vector3(0, 0, 0),
    pointerStrength: 0,
    invQuat: new THREE.Quaternion(),
    fromWeights: new THREE.Vector3(1, 0, 0),
    toWeights: new THREE.Vector3(1, 0, 0),
  });

  const geometry = useMemo(() => buildSculptureGeometry(), []);

  const material = useMemo(() => {
    const initialWeights = shapeIndexToWeights(
      sanctuaryStore.finaleShapeIndex,
      new THREE.Vector3(),
    );
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: 1 },
        uMorphProgress: { value: 1 },
        uFromWeights: { value: initialWeights.clone() },
        uToWeights: { value: initialWeights.clone() },
        uPointer: { value: new THREE.Vector3(0, 0, 0) },
        uPointerStrength: { value: 0 },
        uPineAsh: { value: new THREE.Color('#5B6E63') },
        uBrass: { value: new THREE.Color('#C69B6D') },
        uBone: { value: new THREE.Color('#EAE6DF') },
        uEmber: { value: new THREE.Color('#B54636') },
      },
      vertexShader: finaleVertexShader,
      fragmentShader: finaleFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }, []);

  const hitSphereGeometry = useMemo(() => new THREE.SphereGeometry(4.5, 24, 16), []);
  const hitSphereMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    const unsubscribe = subscribeFinaleShapeIndex((nextIndex) => {
      if (nextIndex === toShapeRef.current) return;
      fromShapeRef.current = toShapeRef.current;
      toShapeRef.current = nextIndex;
      morphProgressRef.current = reducedMotionRef.current ? 1 : 0;
      cycleTimerRef.current = 0;
    });

    return () => {
      unsubscribe();
      if (typeof document !== 'undefined' && isHoveredRef.current) {
        document.body.style.cursor = '';
      }
      geometry.dispose();
      material.dispose();
      hitSphereGeometry.dispose();
      hitSphereMaterial.dispose();
    };
  }, [geometry, material, hitSphereGeometry, hitSphereMaterial, reducedMotionRef]);

  useFrame((_state, delta) => {
    const group = groupRef.current;
    if (!group) return;

    const visible = sanctuaryStore.easedProgress >= 0.68;
    group.visible = visible;
    if (!visible) return;

    const dt = Math.min(delta, 0.05);
    const reduced = reducedMotionRef.current;
    const scratch = scratchRef.current;
    const mat = pointsRef.current?.material;

    if (mat) {
      mat.uniforms.uPixelRatio.value = Math.min(viewport.dpr || 1, 1.75);
    }

    if (!reduced) {
      elapsedRef.current += dt;
      cycleTimerRef.current += dt;

      if (cycleTimerRef.current >= AUTO_CYCLE_SECONDS) {
        cycleTimerRef.current = 0;
        cycleFinaleShape();
      }
    }

    if (morphProgressRef.current < 1) {
      morphProgressRef.current = reduced
        ? 1
        : Math.min(1, morphProgressRef.current + dt / MORPH_DURATION_SECONDS);
    }

    if (!reduced) {
      group.rotation.y = elapsedRef.current * 0.16;
      group.rotation.x = Math.sin(elapsedRef.current * 0.11) * 0.14;
    }

    // Project 2D screen pointer onto camera-facing plane through (0, 0.72, -54.5)
    scratch.ndc.set(
      THREE.MathUtils.clamp(sanctuaryStore.pointer.x, -1, 1),
      THREE.MathUtils.clamp(sanctuaryStore.pointer.y, -1, 1),
    );
    camera.getWorldDirection(scratch.camDir);
    scratch.plane.setFromNormalAndCoplanarPoint(scratch.camDir, FINALE_CENTER);
    scratch.raycaster.setFromCamera(scratch.ndc, camera);

    const hasHit =
      scratch.raycaster.ray.intersectPlane(scratch.plane, scratch.worldHit) !== null;
    const inFinaleRange =
      sanctuaryStore.activeChamber === 3 || sanctuaryStore.easedProgress > 0.78;

    if (hasHit && inFinaleRange && !reduced) {
      scratch.localHit.copy(scratch.worldHit).sub(FINALE_CENTER);
      scratch.invQuat.copy(group.quaternion).invert();
      scratch.localHit.applyQuaternion(scratch.invQuat);

      const distFromCenter = scratch.localHit.length();
      const targetStrength = distFromCenter < 5.4 ? 1.0 : 0.25;
      scratch.dampedPointer.lerp(scratch.localHit, 1 - Math.exp(-10 * dt));
      scratch.pointerStrength = THREE.MathUtils.damp(
        scratch.pointerStrength,
        targetStrength,
        6.5,
        dt,
      );
    } else {
      scratch.pointerStrength = THREE.MathUtils.damp(scratch.pointerStrength, 0, 6.0, dt);
    }

    shapeIndexToWeights(fromShapeRef.current, scratch.fromWeights);
    shapeIndexToWeights(toShapeRef.current, scratch.toWeights);

    if (mat) {
      mat.uniforms.uTime.value = elapsedRef.current;
      mat.uniforms.uMorphProgress.value = morphProgressRef.current;
      (mat.uniforms.uFromWeights.value as THREE.Vector3).copy(scratch.fromWeights);
      (mat.uniforms.uToWeights.value as THREE.Vector3).copy(scratch.toWeights);
      (mat.uniforms.uPointer.value as THREE.Vector3).copy(scratch.dampedPointer);
      mat.uniforms.uPointerStrength.value = scratch.pointerStrength;
    }
  });

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    if (sanctuaryStore.easedProgress < 0.68) return;
    event.stopPropagation();
    cycleFinaleShape();
  };

  const handlePointerOver = (event: ThreeEvent<PointerEvent>) => {
    if (sanctuaryStore.easedProgress < 0.68) return;
    event.stopPropagation();
    isHoveredRef.current = true;
    if (typeof document !== 'undefined') {
      document.body.style.cursor = 'pointer';
    }
  };

  const handlePointerOut = () => {
    isHoveredRef.current = false;
    if (typeof document !== 'undefined') {
      document.body.style.cursor = '';
    }
  };

  return (
    <group
      ref={groupRef}
      name="clearing-finale"
      position={[FINALE_CENTER.x, FINALE_CENTER.y, FINALE_CENTER.z]}
    >
      <points
        ref={pointsRef}
        name="clearing-finale-particles"
        geometry={geometry}
        material={material}
        frustumCulled={false}
        renderOrder={3}
      />
      <mesh
        name="clearing-finale-hit-volume"
        geometry={hitSphereGeometry}
        material={hitSphereMaterial}
        onClick={handleClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      />
    </group>
  );
}
