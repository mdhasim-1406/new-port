import { useLayoutEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { sanctuaryStore } from '../lib/sanctuaryStore';
import { ArenaParticles } from './ArenaParticles';
import { HonedFloor } from './HonedFloor';
import { ParallaxPilasters } from './ParallaxPilasters';
import { QuantumRealm } from './QuantumRealm';
import { RelicRotunda } from './RelicRotunda';
import { SanctuaryLights } from './SanctuaryLights';
import { ThresholdArch } from './ThresholdArch';
import { VolumetricShafts } from './VolumetricShafts';

const WARMUP_OBJECT_NAMES = [
  'quantum-realm',
  'quantum-cryostat-stage',
  'breach-streak-tunnel',
] as const;

/**
 * Composes Realm A (Obsidian & Pine sanctuary) and Realm B (Quantum Field + Cryostat),
 * pre-compiling all WebGL shader programs once before first paint so crossing t = 0.50
 * and revealing the Cryostat at t = 0.79 triggers zero shader-compilation hitching.
 */
export function SanctuaryWorld() {
  const { gl, scene, camera } = useThree();
  const realmARef = useRef<THREE.Group>(null);
  const realmBRef = useRef<THREE.Group>(null);
  const warmedRef = useRef(false);

  useLayoutEffect(() => {
    if (warmedRef.current) return;
    warmedRef.current = true;

    const realmA = realmARef.current;
    const realmB = realmBRef.current;
    const savedStates: { obj: THREE.Object3D; visible: boolean }[] = [];

    const revealTemp = (obj: THREE.Object3D | null | undefined) => {
      if (!obj) return;
      savedStates.push({ obj, visible: obj.visible });
      obj.visible = true;
    };

    revealTemp(realmA);
    revealTemp(realmB);
    for (const name of WARMUP_OBJECT_NAMES) {
      revealTemp(scene.getObjectByName(name));
    }

    gl.compile(scene, camera);

    for (let i = savedStates.length - 1; i >= 0; i--) {
      const entry = savedStates[i];
      entry.obj.visible = entry.visible;
    }
  }, [gl, scene, camera]);

  useFrame(() => {
    const showRealmA =
      sanctuaryStore.visualProgress < 0.50 || sanctuaryStore.inspectedProjectId !== null;
    if (realmARef.current) {
      realmARef.current.visible = showRealmA;
    }
    if (realmBRef.current) {
      realmBRef.current.visible = !showRealmA;
    }
  });

  return (
    <group name="sanctuary-world">
      <SanctuaryLights />
      <group ref={realmARef} name="realm-sanctuary">
        <HonedFloor />
        <ThresholdArch />
        <ParallaxPilasters />
        <VolumetricShafts />
        <RelicRotunda />
        <ArenaParticles />
      </group>
      <group ref={realmBRef} name="realm-quantum" visible={false}>
        <QuantumRealm />
      </group>
    </group>
  );
}
