import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { DEVICE_TIER } from '../lib/deviceTier';
import { sanctuaryStore } from '../lib/sanctuaryStore';
import type { ProjectIndex } from '../types/sanctuary';
import { useReducedMotionRef } from './shaders/motionPreference';

const BG_SANCTUARY = new THREE.Color('#0C100F');
const FOG_SANCTUARY = new THREE.Color('#111815');
const FOG_DENSITY_SANCTUARY = 0.038;

const BG_QUANTUM = new THREE.Color('#080D12');
const FOG_QUANTUM = new THREE.Color('#0B131B');
const FOG_DENSITY_QUANTUM = 0.02;

const ENV_INTENSITY_REALM_A = 0.85;
const ENV_INTENSITY_REALM_B = 1.45;

const RELIC_ACCENT_COLORS: Record<ProjectIndex, THREE.Color> = {
  0: new THREE.Color('#38BDF8'), // AirCast: Atmospheric Cyan
  1: new THREE.Color('#E11D48'), // FraudShield AI: Crimson Ember
  2: new THREE.Color('#F59E0B'), // HelpDesk Pro: Warm Amber
  3: new THREE.Color('#F59E0B'), // AEGIS: Warm Gold Amber
};

/**
 * Dual-Realm Atmosphere, Broad Studio Softbox IBL & Isolated Architectural Rigs:
 * - Realm A (`easedProgress < 0.50`): Obsidian & Pine sanctuary (`environmentIntensity = 0.85`)
 * - Realm B (`easedProgress >= 0.50`): Abyssal Cobalt-Slate (`environmentIntensity = 1.45`) with
 *   Chiaroscuro hemisphere bounce + split warm tungsten key & cool cobalt-cyan rim directional lights
 */
export function SanctuaryLights() {
  const scene = useThree((s) => s.scene);
  const reducedMotionRef = useReducedMotionRef();
  const bgColorRef = useRef<THREE.Color | null>(null);
  const fogRef = useRef<THREE.FogExp2 | null>(null);
  const realmALightsRef = useRef<THREE.Group>(null);
  const realmBLightsRef = useRef<THREE.Group>(null);
  const rimLightRef = useRef<THREE.SpotLight | null>(null);
  const floorPoolLightRef = useRef<THREE.SpotLight | null>(null);
  const prevQuantumRef = useRef<boolean | null>(null);

  const thresholdTarget = useMemo(() => new THREE.Object3D(), []);
  const frontRelicTarget = useMemo(() => new THREE.Object3D(), []);
  const floorPoolTarget = useMemo(() => new THREE.Object3D(), []);

  useFrame((_state, delta) => {
    const visual = sanctuaryStore.visualProgress;
    const isQuantum =
      sanctuaryStore.inspectedProjectId === null &&
      (sanctuaryStore.activeRealm === 'quantum' || visual >= 0.5);

    if (realmALightsRef.current) {
      realmALightsRef.current.visible = !isQuantum;
    }
    if (realmBLightsRef.current) {
      realmBLightsRef.current.visible = isQuantum;
    }

    if (isQuantum !== prevQuantumRef.current) {
      prevQuantumRef.current = isQuantum;
      Reflect.set(
        scene,
        'environmentIntensity',
        isQuantum ? ENV_INTENSITY_REALM_B : ENV_INTENSITY_REALM_A,
      );
      if (bgColorRef.current && fogRef.current) {
        if (isQuantum) {
          bgColorRef.current.copy(BG_QUANTUM);
          fogRef.current.color.copy(FOG_QUANTUM);
          fogRef.current.density = FOG_DENSITY_QUANTUM;
        } else {
          bgColorRef.current.copy(BG_SANCTUARY);
          fogRef.current.color.copy(FOG_SANCTUARY);
          fogRef.current.density = FOG_DENSITY_SANCTUARY;
        }
      }
    }

    if (isQuantum) return;

    const dt = Math.min(delta, 0.05);
    const accentTarget =
      RELIC_ACCENT_COLORS[sanctuaryStore.activeProjectIndex] ?? RELIC_ACCENT_COLORS[0];
    const accentAlpha = reducedMotionRef.current ? 1 : 1 - Math.exp(-5.5 * dt);

    if (rimLightRef.current) {
      rimLightRef.current.color.lerp(accentTarget, accentAlpha);
    }
    if (floorPoolLightRef.current) {
      floorPoolLightRef.current.color.lerp(accentTarget, accentAlpha);
    }
  });

  return (
    <group name="sanctuary-lights">
      <color ref={bgColorRef} attach="background" args={['#0C100F']} />
      <fogExp2 ref={fogRef} attach="fog" args={['#111815', FOG_DENSITY_SANCTUARY]} />

      <Environment frames={1} resolution={DEVICE_TIER.envResolution}>
        {/* Realm A architectural gallery ceiling & warm tungsten side softboxes */}
        <Lightformer
          form="rect"
          intensity={1.65}
          color="#283B32"
          position={[0, 12, -12]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[30, 44, 1]}
        />
        <Lightformer
          form="rect"
          intensity={2.6}
          color="#F0E4D4"
          position={[8, 6.5, -10]}
          rotation={[0.35, -Math.PI / 2.6, 0]}
          scale={[16, 2.8, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.9}
          color="#7C918A"
          position={[-8, 5.0, -14]}
          rotation={[0.25, Math.PI / 2.4, 0]}
          scale={[14, 2.2, 1]}
        />
        <Lightformer
          form="rect"
          intensity={2.1}
          color="#C69B6D"
          position={[-6, 4.5, -24]}
          rotation={[0.25, Math.PI / 4, 0]}
          scale={[18, 2.0, 1]}
        />

        {/* Broad Studio Gradient Softboxes sculpting metallic cobalt chamfers & brass waveguides */}
        <Lightformer
          form="rect"
          intensity={2.4}
          color="#6E9FBC"
          position={[0, 10, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[22, 16, 1]}
        />
        <Lightformer
          form="rect"
          intensity={3.0}
          color="#F3CE9F"
          position={[-10, 4, 8]}
          rotation={[0, Math.PI / 3, 0]}
          scale={[8, 16, 1]}
        />
        <Lightformer
          form="rect"
          intensity={3.2}
          color="#52C7FA"
          position={[10, 3, -8]}
          rotation={[0, -Math.PI * 0.72, 0]}
          scale={[6, 18, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.4}
          color="#2B495C"
          position={[0, -8, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[20, 20, 1]}
        />
      </Environment>

      {/* Strictly isolated Realm A lights (visible = false when in Quantum Realm B) */}
      <group ref={realmALightsRef} name="realm-a-lights">
        <ambientLight color="#111815" intensity={0.44} />
        <hemisphereLight args={['#283B32', '#0C100F', 0.52]} />

        <primitive object={thresholdTarget} position={[0, 2.35, 6.0]} />
        <primitive object={frontRelicTarget} position={[0, 1.35, -11.9]} />
        <primitive object={floorPoolTarget} position={[0, 0.25, -11.9]} />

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

        <spotLight
          position={[2.1, 6.4, -9.1]}
          target={frontRelicTarget}
          color="#F0E4D4"
          intensity={46}
          distance={22}
          angle={0.39}
          penumbra={0.62}
          decay={2}
        />

        <spotLight
          ref={rimLightRef}
          position={[-2.7, 3.7, -14.7]}
          target={frontRelicTarget}
          color="#38BDF8"
          intensity={24}
          distance={16}
          angle={0.44}
          penumbra={0.68}
          decay={2}
        />

        <spotLight
          ref={floorPoolLightRef}
          position={[0, 2.25, -11.9]}
          target={floorPoolTarget}
          color="#38BDF8"
          intensity={4.5}
          distance={5.2}
          angle={0.56}
          penumbra={0.92}
          decay={2}
        />

        <pointLight position={[0, 1.85, -15.5]} color="#C69B6D" intensity={4.2} distance={9.5} decay={2} />
      </group>

      {/* Strictly isolated Realm B global Chiaroscuro lighting rig (visible = false in Realm A) */}
      <group ref={realmBLightsRef} name="realm-b-lights" visible={false}>
        <ambientLight color="#10202B" intensity={0.48} />
        <hemisphereLight args={['#5283A3', '#2F2318', 0.95]} />
        <directionalLight position={[-14, 16, 14]} color="#F2CFA0" intensity={2.1} />
        <directionalLight position={[16, 10, -18]} color="#4CBFF2" intensity={1.75} />
      </group>
    </group>
  );
}
