import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { sanctuaryStore } from '../lib/sanctuaryStore';
import { GLSL_CURL_3D } from './shaders/glslNoise';
import { createHorizonFieldMaterial } from './shaders/horizonFieldShader';
import { useReducedMotionRef } from './shaders/motionPreference';

const RIDGE_MIST_COUNT = 260;

const horizonGlowVertexShader = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const horizonGlowFragmentShader = /* glsl */ `
uniform float uTime;
uniform float uFade;
uniform vec3 uAmber;
uniform vec3 uKiln;
uniform vec3 uPineMist;

varying vec2 vUv;

void main() {
  // Centered horizon coordinate: x in [-1, 1], y in [-1, 1]
  vec2 p = vUv * 2.0 - 1.0;

  // Soft elliptical radial horizon arc rising gently behind the wave ridge
  vec2 arcCoord = vec2(p.x * 1.05, (p.y + 0.16) * 1.48);
  float r = length(arcCoord);
  float coreGlow = exp(-r * r * 2.45);

  // Subtle kiln-amber atmospheric horizon band
  float horizonBand = exp(-pow((p.y + 0.22) * 3.1, 2.0)) * (1.0 - smoothstep(0.15, 0.96, abs(p.x)));
  float breath = 0.92 + 0.08 * sin(uTime * 0.42);

  // Smooth fade to zero at all quad boundaries to prevent any visible rectangle edge
  float edgeMask =
    (1.0 - smoothstep(0.58, 0.98, abs(p.x))) *
    (1.0 - smoothstep(0.54, 0.98, abs(p.y)));

  vec3 glowColor = mix(uPineMist, uKiln, smoothstep(0.08, 0.72, coreGlow + horizonBand * 0.45));
  glowColor = mix(glowColor, uAmber, smoothstep(0.28, 0.95, coreGlow * 0.85 + horizonBand * 0.55));

  float alpha = (coreGlow * 0.22 + horizonBand * 0.14) * breath * edgeMask * uFade;
  gl_FragColor = vec4(glowColor, alpha);
}
`;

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
 * - Subtle crest-hugging mist along the low terrain surface
 * - Warm kiln-amber atmospheric horizon glow behind the ridge at z = -46
 */
export function HorizonField() {
  const { viewport } = useThree();
  const reducedMotionRef = useReducedMotionRef();
  const elapsedRef = useRef(0);
  const groupRef = useRef<THREE.Group>(null);
  const fieldMeshRef = useRef<THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>>(null);
  const mistPointsRef = useRef<THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>>(null);
  const glowMeshRef = useRef<THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>>(null);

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

  const glowGeometry = useMemo(() => new THREE.PlaneGeometry(36, 15, 1, 1), []);
  const glowMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uFade: { value: 1 },
          uAmber: { value: new THREE.Color('#C69B6D') },
          uKiln: { value: new THREE.Color('#B54636') },
          uPineMist: { value: new THREE.Color('#16201B') },
        },
        vertexShader: horizonGlowVertexShader,
        fragmentShader: horizonGlowFragmentShader,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      fieldGeometry.dispose();
      fieldMaterial.dispose();
      mistGeometry.dispose();
      mistMaterial.dispose();
      glowGeometry.dispose();
      glowMaterial.dispose();
    };
  }, [fieldGeometry, fieldMaterial, mistGeometry, mistMaterial, glowGeometry, glowMaterial]);

  useFrame((_state, delta) => {
    const group = groupRef.current;
    if (!group) return;

    const p = sanctuaryStore.easedProgress;
    const visible = p >= 0.52 && p <= 0.92;
    group.visible = visible;
    if (!visible) return;

    const mistMat = mistPointsRef.current?.material;
    const fieldMat = fieldMeshRef.current?.material;
    const glowMat = glowMeshRef.current?.material;

    if (mistMat) {
      mistMat.uniforms.uPixelRatio.value = Math.min(viewport.dpr || 1, 1.75);
    }

    if (glowMat) {
      const enterFade = THREE.MathUtils.smoothstep(p, 0.52, 0.61);
      const exitFade = 1 - THREE.MathUtils.smoothstep(p, 0.78, 0.92);
      glowMat.uniforms.uFade.value = enterFade * exitFade;
    }

    if (reducedMotionRef.current) return;

    const dt = Math.min(delta, 0.05);
    elapsedRef.current += dt;
    const t = elapsedRef.current;

    if (fieldMat) fieldMat.uniforms.uTime.value = t;
    if (mistMat) mistMat.uniforms.uTime.value = t;
    if (glowMat) glowMat.uniforms.uTime.value = t;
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

      {/* Warm kiln-amber atmospheric horizon glow far behind the wave ridge */}
      <mesh
        ref={glowMeshRef}
        name="horizon-kiln-glow"
        position={[0, 0.25, -46]}
        geometry={glowGeometry}
        material={glowMaterial}
        renderOrder={2}
      />
    </group>
  );
}
