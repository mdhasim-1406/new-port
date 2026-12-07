import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { sanctuaryStore } from '../lib/sanctuaryStore';
import { GLSL_CURL_3D } from './shaders/glslNoise';
import { createHorizonFieldMaterial } from './shaders/horizonFieldShader';
import { useReducedMotionRef } from './shaders/motionPreference';

const RIDGE_MIST_COUNT = 260;

interface RingSpec {
  id: string;
  position: [number, number, number];
  radius: number;
  stoneTube: number;
  brassRadius: number;
  brassTube: number;
  initialTilt: [number, number, number];
  speed: [number, number, number];
}

const ARCH_RINGS: readonly RingSpec[] = [
  {
    id: 'horizon-ring-outer',
    position: [0, 1.65, -31],
    radius: 5.6,
    stoneTube: 0.13,
    brassRadius: 5.74,
    brassTube: 0.022,
    initialTilt: [0.24, 0.18, 0.1],
    speed: [0.022, -0.032, 0.014],
  },
  {
    id: 'horizon-ring-mid',
    position: [0, 1.65, -35],
    radius: 4.4,
    stoneTube: 0.11,
    brassRadius: 4.52,
    brassTube: 0.02,
    initialTilt: [-0.28, -0.16, 0.22],
    speed: [-0.028, 0.038, -0.018],
  },
  {
    id: 'horizon-ring-inner',
    position: [0, 1.65, -39],
    radius: 3.3,
    stoneTube: 0.09,
    brassRadius: 3.4,
    brassTube: 0.018,
    initialTilt: [0.18, 0.34, -0.16],
    speed: [0.035, 0.024, 0.031],
  },
];

function hashUnit(index: number, salt: number): number {
  const x = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

const ridgeMistVertexShader = /* glsl */ `
${GLSL_CURL_3D}

uniform float uTime;
uniform float uPixelRatio;

attribute vec3 aSeed;

varying float vAlpha;
varying float vColorSeed;

const float PI = 3.14159265359;

void main() {
  vColorSeed = aSeed.x;

  // Hug strictly along low wave canyon crests (no upper-sky starfield dots)
  float cycle = fract(aSeed.y + uTime * (0.032 + 0.024 * aSeed.z));
  float crestY = -1.75 + cycle * 0.52;

  vec3 basePos = vec3(position.x, crestY, position.z);
  vec3 curl = curlNoise3D(basePos * 0.22 + vec3(uTime * 0.04, -uTime * 0.02, uTime * 0.03));
  vec3 worldPos = basePos + curl * vec3(0.65, 0.12, 0.65);

  float lifeEnvelope = sin(PI * cycle);
  vec4 mvPosition = viewMatrix * vec4(worldPos, 1.0);
  float camDist = max(length(cameraPosition - worldPos), 0.1);
  float nearFade = smoothstep(1.5, 4.0, camDist);
  float fogFade = exp(-pow(camDist * 0.036, 2.0));

  vAlpha = lifeEnvelope * nearFade * fogFade * mix(0.06, 0.14, aSeed.z);
  float pointSize = mix(2.8, 5.2, aSeed.x);

  gl_PointSize = clamp(pointSize * (uPixelRatio * 82.0 / max(-mvPosition.z, 1.0)), 2.0, 26.0);
  gl_Position = projectionMatrix * mvPosition;
}
`;

const ridgeMistFragmentShader = /* glsl */ `
uniform vec3 uPineAsh;
uniform vec3 uBrass;

varying float vAlpha;
varying float vColorSeed;

void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float r2 = dot(uv, uv);
  if (r2 > 0.25) discard;

  float radial = exp(-r2 * 10.0) * smoothstep(0.5, 0.1, sqrt(r2));
  vec3 col = mix(uPineAsh, uBrass, smoothstep(0.5, 0.92, vColorSeed) * 0.65);
  gl_FragColor = vec4(col, radial * vAlpha);
}
`;

function buildRidgeMistGeometry(): THREE.BufferGeometry {
  const positions = new Float32Array(RIDGE_MIST_COUNT * 3);
  const seeds = new Float32Array(RIDGE_MIST_COUNT * 3);

  for (let i = 0; i < RIDGE_MIST_COUNT; i++) {
    const r0 = hashUnit(i, 3.1);
    const r1 = hashUnit(i, 5.7);
    const r2 = hashUnit(i, 8.9);
    const r3 = hashUnit(i, 12.3);
    const r4 = hashUnit(i, 16.7);

    positions[i * 3] = (r0 - 0.5) * 26.0;
    positions[i * 3 + 1] = -1.65;
    positions[i * 3 + 2] = THREE.MathUtils.lerp(-30.5, -43.5, r1);

    seeds[i * 3] = r2;
    seeds[i * 3 + 1] = r3;
    seeds[i * 3 + 2] = r4;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
  return geometry;
}

/**
 * Chamber 02 Inner Sanctum Architectural Chamber (`0.52 <= easedProgress <= 0.92`):
 * - Lightweight 64x64 GLSL basalt wave canyon with brass-rimmed crests
 * - Ultra-subtle crest-hugging mist along the low terrain surface
 * - 3 monumental slow-turning concentric basalt-and-brass rings framed at z = -31, -35, -39
 */
export function HorizonField() {
  const { viewport } = useThree();
  const reducedMotionRef = useReducedMotionRef();
  const elapsedRef = useRef(0);
  const groupRef = useRef<THREE.Group>(null);
  const fieldMeshRef = useRef<THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>>(null);
  const mistPointsRef = useRef<THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>>(null);
  const ringRefs = useRef<(THREE.Group | null)[]>([]);

  const fieldGeometry = useMemo(() => new THREE.PlaneGeometry(68, 46, 64, 64), []);
  const fieldMaterial = useMemo(() => createHorizonFieldMaterial(), []);

  const mistGeometry = useMemo(() => buildRidgeMistGeometry(), []);
  const mistMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: 1 },
          uPineAsh: { value: new THREE.Color('#5B6E63') },
          uBrass: { value: new THREE.Color('#C69B6D') },
        },
        vertexShader: ridgeMistVertexShader,
        fragmentShader: ridgeMistFragmentShader,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  const stoneRingMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#232926',
        roughness: 0.85,
        metalness: 0.14,
      }),
    [],
  );

  const brassRingMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#C69B6D',
        roughness: 0.36,
        metalness: 0.86,
      }),
    [],
  );

  const ringGeometries = useMemo(
    () =>
      ARCH_RINGS.map((spec) => ({
        spec,
        stoneGeo: new THREE.TorusGeometry(spec.radius, spec.stoneTube, 16, 96),
        brassGeo: new THREE.TorusGeometry(spec.brassRadius, spec.brassTube, 10, 96),
      })),
    [],
  );

  useEffect(() => {
    return () => {
      fieldGeometry.dispose();
      fieldMaterial.dispose();
      mistGeometry.dispose();
      mistMaterial.dispose();
      stoneRingMaterial.dispose();
      brassRingMaterial.dispose();
      for (const item of ringGeometries) {
        item.stoneGeo.dispose();
        item.brassGeo.dispose();
      }
    };
  }, [
    fieldGeometry,
    fieldMaterial,
    mistGeometry,
    mistMaterial,
    stoneRingMaterial,
    brassRingMaterial,
    ringGeometries,
  ]);

  useFrame((_state, delta) => {
    const group = groupRef.current;
    if (!group) return;

    const p = sanctuaryStore.easedProgress;
    const visible = p >= 0.52 && p <= 0.92;
    group.visible = visible;
    if (!visible) return;

    const mistMat = mistPointsRef.current?.material;
    const fieldMat = fieldMeshRef.current?.material;
    if (mistMat) {
      mistMat.uniforms.uPixelRatio.value = Math.min(viewport.dpr || 1, 1.75);
    }
    if (reducedMotionRef.current) return;

    const dt = Math.min(delta, 0.05);
    elapsedRef.current += dt;
    const t = elapsedRef.current;

    if (fieldMat) fieldMat.uniforms.uTime.value = t;
    if (mistMat) mistMat.uniforms.uTime.value = t;

    for (let i = 0; i < ARCH_RINGS.length; i++) {
      const ringGroup = ringRefs.current[i];
      const spec = ARCH_RINGS[i];
      if (!ringGroup) continue;
      ringGroup.rotation.x = spec.initialTilt[0] + t * spec.speed[0];
      ringGroup.rotation.y = spec.initialTilt[1] + t * spec.speed[1];
      ringGroup.rotation.z = spec.initialTilt[2] + t * spec.speed[2];
    }
  });

  return (
    <group ref={groupRef} name="horizon-field-chamber">
      {/* Elevated liquid-basalt wave canyon */}
      <mesh
        ref={fieldMeshRef}
        name="horizon-field"
        position={[0, -1.85, -38]}
        rotation={[-Math.PI / 2, 0, 0]}
        geometry={fieldGeometry}
        material={fieldMaterial}
        renderOrder={1}
      />

      {/* Subtle crest-hugging mist along low wave terrain */}
      <points
        ref={mistPointsRef}
        name="horizon-ridge-mist"
        geometry={mistGeometry}
        material={mistMaterial}
        frustumCulled={false}
        renderOrder={2}
      />

      {/* 3 monumental slow-turning concentric basalt-and-brass architectural rings */}
      <group name="horizon-architectural-rings">
        {ringGeometries.map(({ spec, stoneGeo, brassGeo }, index) => (
          <group
            key={spec.id}
            name={spec.id}
            ref={(el) => {
              ringRefs.current[index] = el;
            }}
            position={spec.position}
            rotation={spec.initialTilt}
          >
            <mesh geometry={stoneGeo} material={stoneRingMaterial} />
            <mesh geometry={brassGeo} material={brassRingMaterial} />
          </group>
        ))}
      </group>
    </group>
  );
}
