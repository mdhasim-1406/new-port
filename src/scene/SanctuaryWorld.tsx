import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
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

/**
 * Composes Realm A (Obsidian & Pine subterranean sanctuary + Rotunda + breach particles)
 * and Realm B (Quantum Field standing wave planes + right-framed Contact Core),
 * toggling visibility cleanly across the t = 0.60 Event Horizon portal swap.
 */
export function SanctuaryWorld() {
  const realmARef = useRef<THREE.Group>(null);
  const realmBRef = useRef<THREE.Group>(null);

  useFrame(() => {
    const showRealmA =
      sanctuaryStore.easedProgress < 0.52 || sanctuaryStore.inspectedProjectId !== null;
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
