import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { DEVICE_TIER } from '../lib/deviceTier';
import { sanctuaryStore } from '../lib/sanctuaryStore';
import { GLSL_CURL_3D } from './shaders/glslNoise';
import { useReducedMotionRef } from './shaders/motionPreference';

const ROTUNDA_CORE_COUNT = DEVICE_TIER.rotundaParticleCount;
const ROTUNDA_CLOUD_COUNT = Math.round(ROTUNDA_CORE_COUNT * 0.9);
const BREACH_STREAK_COUNT = 160;
const ENABLE_DESKTOP_STREAKS = DEVICE_TIER.enableDesktopStreakInstancing;

const SCRATCH_STREAK_DUMMY = new THREE.Object3D();
const STREAK_CYAN = new THREE.Color('#38BDF8');
const STREAK_BRASS = new THREE.Color('#C69B6D');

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

  // Pull Rotunda core inward cleanly & yield gracefully to the Z-axis streak tunnel during Breach
  float dive = clamp(uDiveIntensity, 0.0, 1.0);
  float warp = dive * dive * (3.0 - 2.0 * dive);
  if (warp > 0.0001) {
    vec3 focal = vec3(0.0, 1.42, -16.8);
    worldPos = mix(worldPos, focal + (worldPos - CORE_CENTER) * 0.22, warp);
    baseSize *= 1.0 - warp * 0.45;
    lifeFade *= 1.0 - warp * 0.85;
  }

  vec4 mvPosition = viewMatrix * vec4(worldPos, 1.0);
  float camDist = max(length(cameraPosition - worldPos), 0.1);
  float nearFade = smoothstep(0.55, 1.85, camDist);

  vAlpha = lifeFade * nearFade;
  vFogFactor = exp(-pow(max(camDist * 0.036, 0.0001), 2.0));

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

  float alpha = bokeh * vAlpha * vFogFactor;
  gl_FragColor = vec4(col * (0.66 + 0.28 * bokeh), alpha);
}
`;

const wormholeVertexShader = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const wormholeFragmentShader = /* glsl */ `
uniform float uTime;
uniform float uBreachIntensity;
uniform float uTravelPhase;
uniform vec3 uBrass;
uniform vec3 uCyan;

varying vec2 vUv;

const float TAU = 6.28318530718;

void main() {
  float theta = vUv.x * TAU;

  // Longitudinal warp filaments spiraling down the tunnel interior
  float warpPhase = vUv.y * 5.0 - uTravelPhase * 0.45;
  float filA = pow(max(0.5 + 0.5 * sin(theta * 18.0 + warpPhase), 0.0001), 6.0);
  float filB = pow(max(0.5 + 0.5 * sin(theta * 34.0 - vUv.y * 8.0 + uTravelPhase * 0.3), 0.0001), 8.0);
  float filC = pow(max(0.5 + 0.5 * cos(theta * 9.0 + sin(vUv.y * 3.14159) * 2.5 - uTime * 1.4), 0.0001), 4.0);
  float filaments = filA * 0.65 + filB * 0.55 + filC * 0.25;

  // Quantized ring-wave ripples racing radially toward the viewer
  float ringScroll = vUv.y * 14.0 - uTravelPhase * 2.2;
  float qStep = floor(fract(ringScroll * 0.25) * 4.0) / 4.0;
  float ringWave = pow(max(0.5 + 0.5 * sin(ringScroll * TAU), 0.0001), 4.0);
  float pulseRing = smoothstep(0.58, 0.96, 0.5 + 0.5 * cos(ringScroll * 0.5 * TAU));
  float rings = ringWave * (0.45 + 0.55 * qStep) + pulseRing * 0.35;

  // Brushed brass (#C69B6D) and ice-cyan (#38BDF8) harmonic blend
  float colorMix = clamp(
    0.5 + 0.35 * sin(theta * 6.0 - uTime * 0.85) + (1.0 - vUv.y) * 0.28 - qStep * 0.18,
    0.0,
    1.0
  );
  vec3 col = mix(uBrass, uCyan, colorMix);
  col += uCyan * pulseRing * 0.35 + uBrass * filB * 0.22;

  float endFade = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
  float energy = (filaments * 0.68 + rings * 0.48) * endFade * uBreachIntensity;
  float alpha = clamp(energy * 0.85, 0.0, 0.92);

  gl_FragColor = vec4(col * (0.85 + uBreachIntensity * 0.55), alpha);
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

interface StreakSeed {
  angle: number;
  radius: number;
  zOffset: number;
  speed: number;
  lengthWeight: number;
  isCyan: boolean;
}

/**
 * GPU curl-noise Rotunda Singularity Core at (0, 1.35, -15.5) + 1-draw-call GLSL
 * Quantum Wormhole Tunnel (+ desktop-gated 160-filament Z-streak tunnel) during Breach.
 */
export function ArenaParticles() {
  const { viewport } = useThree();
  const reducedMotionRef = useReducedMotionRef();
  const elapsedRef = useRef(0);
  const corePointsRef = useRef<THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>>(null);
  const coreMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const wormholeMeshRef = useRef<THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>>(null);
  const wormholeMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const streakMeshRef = useRef<THREE.InstancedMesh>(null);
  const streakMatRef = useRef<THREE.MeshBasicMaterial | null>(null);

  const coreGeometry = useMemo(() => buildRotundaCoreGeometry(), []);
  const wormholeGeometry = useMemo(() => new THREE.CylinderGeometry(2.6, 0.55, 22, 32, 1, true), []);
  const streakGeometry = useMemo(
    () => (ENABLE_DESKTOP_STREAKS ? new THREE.BoxGeometry(0.015, 0.015, 1.65) : null),
    [],
  );

  const streakSeeds = useMemo<StreakSeed[]>(() => {
    if (!ENABLE_DESKTOP_STREAKS) return [];
    const items: StreakSeed[] = [];
    for (let i = 0; i < BREACH_STREAK_COUNT; i++) {
      items.push({
        angle: hashUnit(i, 1.7) * Math.PI * 2,
        radius: 0.72 + hashUnit(i, 3.1) * 2.75,
        zOffset: hashUnit(i, 4.9),
        speed: 0.95 + hashUnit(i, 6.3) * 1.15,
        lengthWeight: 0.65 + hashUnit(i, 8.1) * 0.85,
        isCyan: hashUnit(i, 9.7) > 0.42,
      });
    }
    return items;
  }, []);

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

  const wormholeMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uBreachIntensity: { value: 0 },
          uTravelPhase: { value: 0 },
          uBrass: { value: new THREE.Color('#C69B6D') },
          uCyan: { value: new THREE.Color('#38BDF8') },
        },
        vertexShader: wormholeVertexShader,
        fragmentShader: wormholeFragmentShader,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [],
  );

  const streakMaterial = useMemo(
    () =>
      ENABLE_DESKTOP_STREAKS
        ? new THREE.MeshBasicMaterial({
            transparent: true,
            opacity: 0,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            toneMapped: false,
          })
        : null,
    [],
  );

  useEffect(() => {
    coreMatRef.current = coreMaterial;
    wormholeMatRef.current = wormholeMaterial;
    streakMatRef.current = streakMaterial;

    const mesh = streakMeshRef.current;
    if (ENABLE_DESKTOP_STREAKS && mesh) {
      for (let i = 0; i < streakSeeds.length; i++) {
        mesh.setColorAt(i, streakSeeds[i].isCyan ? STREAK_CYAN : STREAK_BRASS);
      }
      if (mesh.instanceColor) {
        mesh.instanceColor.needsUpdate = true;
      }
    }

    return () => {
      coreGeometry.dispose();
      wormholeGeometry.dispose();
      coreMaterial.dispose();
      wormholeMaterial.dispose();
      streakGeometry?.dispose();
      streakMaterial?.dispose();
    };
  }, [
    coreGeometry,
    coreMaterial,
    streakGeometry,
    streakMaterial,
    streakSeeds,
    wormholeGeometry,
    wormholeMaterial,
  ]);

  useFrame((state, delta) => {
    const visual = sanctuaryStore.visualProgress;
    const breach = sanctuaryStore.breachIntensity;
    const dt = Math.min(delta, 0.05);

    if (!reducedMotionRef.current) {
      elapsedRef.current += dt;
    }

    const corePoints = corePointsRef.current;
    const coreMat = coreMatRef.current;
    if (corePoints && coreMat) {
      const coreVisible = visual < 0.52;
      corePoints.visible = coreVisible;
      if (coreVisible) {
        coreMat.uniforms.uPixelRatio.value = Math.min(viewport.dpr || 1, 1.5);
        coreMat.uniforms.uTime.value = elapsedRef.current;
        coreMat.uniforms.uDiveIntensity.value = reducedMotionRef.current ? 0 : breach;
      }
    }

    // 1-draw-call GLSL Quantum Wormhole Tunnel (phase-locked to visualProgress)
    const wormholeMesh = wormholeMeshRef.current;
    const wormholeMat = wormholeMatRef.current;
    if (wormholeMesh && wormholeMat) {
      const wormholeActive = breach > 0.01 && visual < 0.51;
      wormholeMesh.visible = wormholeActive;
      if (wormholeActive) {
        wormholeMat.uniforms.uTime.value = elapsedRef.current;
        wormholeMat.uniforms.uBreachIntensity.value = breach;
        wormholeMat.uniforms.uTravelPhase.value =
          elapsedRef.current * (1.2 + breach * 2.4) + visual * 12.0;
      }
    }

    // Desktop-only 160-filament Z-stretched brass/cyan streak tunnel during active Breach window
    if (ENABLE_DESKTOP_STREAKS) {
      const streakMesh = streakMeshRef.current;
      const streakMat = streakMatRef.current;
      if (streakMesh && streakMat) {
        const streakActive =
          !reducedMotionRef.current && breach > 0.05 && visual < 0.52;
        streakMesh.visible = streakActive;

        if (streakActive) {
          Reflect.set(streakMat, 'opacity', THREE.MathUtils.clamp(breach * 0.72, 0, 0.72));
          const cam = state.camera.position;
          const zStretch = 0.75 + breach * 2.25;
          const span = 15.0;

          for (let i = 0; i < streakSeeds.length; i++) {
            const s = streakSeeds[i];
            const spiral = s.angle + elapsedRef.current * 0.25 + breach * 0.45;
            const r = s.radius * (1.0 - breach * 0.16);
            const travel = (s.zOffset + elapsedRef.current * s.speed * (0.8 + breach * 1.4)) % 1;
            const z = cam.z - span + travel * (span + 2.5);

            SCRATCH_STREAK_DUMMY.position.set(
              cam.x * 0.65 + Math.cos(spiral) * r,
              cam.y + Math.sin(spiral) * r * 0.78,
              z,
            );
            SCRATCH_STREAK_DUMMY.scale.set(1.0, 1.0, s.lengthWeight * zStretch);
            SCRATCH_STREAK_DUMMY.updateMatrix();
            streakMesh.setMatrixAt(i, SCRATCH_STREAK_DUMMY.matrix);
          }
          streakMesh.instanceMatrix.needsUpdate = true;
        }
      }
    }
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
      <mesh
        ref={wormholeMeshRef}
        name="quantum-wormhole-tunnel"
        geometry={wormholeGeometry}
        material={wormholeMaterial}
        position={[0, 1.48, -14.5]}
        rotation={[Math.PI / 2, 0, 0]}
        visible={false}
        frustumCulled={false}
        renderOrder={4}
      />
      {ENABLE_DESKTOP_STREAKS && streakGeometry && streakMaterial && (
        <instancedMesh
          ref={streakMeshRef}
          name="breach-streak-tunnel"
          args={[streakGeometry, streakMaterial, BREACH_STREAK_COUNT]}
          visible={false}
          frustumCulled={false}
          renderOrder={4}
        />
      )}
    </group>
  );
}
