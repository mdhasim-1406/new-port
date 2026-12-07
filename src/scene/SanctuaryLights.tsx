import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { sanctuaryStore } from '../lib/sanctuaryStore';
import { useReducedMotionRef } from './shaders/motionPreference';

const BG_ROTUNDA = new THREE.Color('#101312');
const BG_SANCTUM = new THREE.Color('#171412');
const BG_EYE = new THREE.Color('#131211');

const FOG_ROTUNDA = new THREE.Color('#111714');
const FOG_SANCTUM = new THREE.Color('#1F1814');
const FOG_EYE = new THREE.Color('#181614');

const FOG_DENSITY_ROTUNDA = 0.04;
const FOG_DENSITY_SANCTUM = 0.032;
const FOG_DENSITY_EYE = 0.03;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Global Obsidian & Pine -> Warm Kiln-Amber Inner Sanctum -> Deep Warm Obsidian Eye
 * atmosphere, static studio IBL, and targeted architectural lighting with crisp
 * warm-tungsten Key (#F2D5B0) + cool-slate grazing Rim at (0, 1.4, -11.9).
 */
export function SanctuaryLights() {
  const reducedMotionRef = useReducedMotionRef();
  const bgColorRef = useRef<THREE.Color | null>(null);
  const fogRef = useRef<THREE.FogExp2 | null>(null);
  const scratchRef = useRef({
    targetBg: new THREE.Color('#101312'),
    targetFog: new THREE.Color('#111714'),
  });

  const thresholdTarget = useMemo(() => new THREE.Object3D(), []);
  const frontRelicTarget = useMemo(() => new THREE.Object3D(), []);
  const clearingTarget = useMemo(() => new THREE.Object3D(), []);

  useFrame((_state, delta) => {
    const p = sanctuaryStore.easedProgress;
    const sanctumIn = smoothstep(0.54, 0.7, p);
    const eyeIn = smoothstep(0.8, 0.98, p);

    const { targetBg, targetFog } = scratchRef.current;
    targetBg.copy(BG_ROTUNDA).lerp(BG_SANCTUM, sanctumIn).lerp(BG_EYE, eyeIn);
    targetFog.copy(FOG_ROTUNDA).lerp(FOG_SANCTUM, sanctumIn).lerp(FOG_EYE, eyeIn);

    const targetDensity = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(FOG_DENSITY_ROTUNDA, FOG_DENSITY_SANCTUM, sanctumIn),
      FOG_DENSITY_EYE,
      eyeIn,
    );

    const dt = Math.min(delta, 0.05);
    const alpha = reducedMotionRef.current ? 1 : 1 - Math.exp(-8.5 * dt);

    if (bgColorRef.current) {
      bgColorRef.current.lerp(targetBg, alpha);
    }
    if (fogRef.current) {
      fogRef.current.color.lerp(targetFog, alpha);
      fogRef.current.density = THREE.MathUtils.lerp(fogRef.current.density, targetDensity, alpha);
    }
  });

  return (
    <group name="sanctuary-lights">
      <color ref={bgColorRef} attach="background" args={['#101312']} />
      <fogExp2 ref={fogRef} attach="fog" args={['#111714', FOG_DENSITY_ROTUNDA]} />

      <Environment frames={1} resolution={256}>
        {/* Cool deep-pine zenith softbox */}
        <Lightformer
          form="rect"
          intensity={1.65}
          color="#283B32"
          position={[0, 12, -12]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[30, 44, 1]}
        />
        {/* Warm tungsten key strip */}
        <Lightformer
          form="rect"
          intensity={2.6}
          color="#F2D5B0"
          position={[8, 6.5, -10]}
          rotation={[0.35, -Math.PI / 2.6, 0]}
          scale={[16, 2.8, 1]}
        />
        {/* Cool-slate architectural grazing strip */}
        <Lightformer
          form="rect"
          intensity={1.9}
          color="#7C918A"
          position={[-8, 5.0, -14]}
          rotation={[0.25, Math.PI / 2.4, 0]}
          scale={[14, 2.2, 1]}
        />
        {/* Crisp brushed-brass back-rim strip */}
        <Lightformer
          form="rect"
          intensity={2.1}
          color="#C69B6D"
          position={[-6, 4.5, -24]}
          rotation={[0.25, Math.PI / 4, 0]}
          scale={[18, 2.0, 1]}
        />
      </Environment>

      {/* Low cool-pine ambient & hemisphere fill */}
      <ambientLight color="#16201B" intensity={0.44} />
      <hemisphereLight args={['#283B32', '#101312', 0.52]} />

      {/* Managed spotlight targets */}
      <primitive object={thresholdTarget} position={[0, 0.35, 5.8]} />
      <primitive object={frontRelicTarget} position={[0, 1.4, -11.9]} />
      <primitive object={clearingTarget} position={[0, 1.3, -53.5]} />

      {/* Threshold Archway warm tungsten key (z = +6) */}
      <spotLight
        position={[0, 7.2, 6.2]}
        target={thresholdTarget}
        color="#E6C49A"
        intensity={22}
        distance={20}
        angle={0.58}
        penumbra={0.88}
        decay={2}
      />

      {/* Rotunda front relic Key Light: crisp warm tungsten (#F2D5B0) targeting (0, 1.4, -11.9) */}
      <spotLight
        position={[2.1, 6.4, -9.1]}
        target={frontRelicTarget}
        color="#F2D5B0"
        intensity={46}
        distance={22}
        angle={0.39}
        penumbra={0.62}
        decay={2}
      />

      {/* Cool-slate grazing Rim Light targeting (0, 1.4, -11.9) to sculpt bevels against mist */}
      <spotLight
        position={[-2.7, 3.7, -14.7]}
        target={frontRelicTarget}
        color="#7C918A"
        intensity={24}
        distance={16}
        angle={0.44}
        penumbra={0.68}
        decay={2}
      />

      {/* Restrained brass core radiance at Rotunda center (rear relics stay in pine mist) */}
      <pointLight position={[0, 1.85, -15.5]} color="#C69B6D" intensity={4.2} distance={9.5} decay={2} />

      {/* Distant Clearing accent (z = -53.5) */}
      <spotLight
        position={[0, 6.4, -52.5]}
        target={clearingTarget}
        color="#C69B6D"
        intensity={18}
        distance={24}
        angle={0.55}
        penumbra={0.92}
        decay={2}
      />
    </group>
  );
}
