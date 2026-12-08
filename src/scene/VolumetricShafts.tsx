import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useReducedMotionRef } from './shaders/motionPreference';
import { createVolumetricShaftMaterial } from './shaders/volumetricShaftShader';

interface ShaftSpec {
  id: string;
  position: [number, number, number];
  topRadius: number;
  bottomRadius: number;
  height: number;
  color: string;
  opacity: number;
  seed: number;
}

const SHAFT_SPECS: readonly ShaftSpec[] = [
  {
    id: 'threshold-shaft',
    position: [0, 4.7, 6.0],
    topRadius: 1.35,
    bottomRadius: 3.35,
    height: 9.8,
    color: '#CFA172',
    opacity: 0.115,
    seed: 1.4,
  },
  {
    id: 'rotunda-spotlight-shaft',
    position: [0, 4.95, -11.9],
    topRadius: 0.72,
    bottomRadius: 2.35,
    height: 10.1,
    color: '#F2D5B0',
    opacity: 0.14,
    seed: 4.7,
  },
  {
    id: 'clearing-shaft',
    position: [0, 5.1, -53.5],
    topRadius: 1.15,
    bottomRadius: 3.25,
    height: 14.6,
    color: '#C69B6D',
    opacity: 0.105,
    seed: 8.3,
  },
];

/**
 * Soft additive volumetric light cones over Threshold (z = +6),
 * Rotunda front exhibit cradle strictly at (0, y, -11.9), and Clearing (z = -53.5).
 */
export function VolumetricShafts() {
  const reducedMotionRef = useReducedMotionRef();
  const elapsedRef = useRef(0);
  const meshRefs = useRef<(THREE.Mesh | null)[]>([]);

  const shaftResources = useMemo(
    () =>
      SHAFT_SPECS.map((spec) => ({
        spec,
        geometry: new THREE.CylinderGeometry(
          spec.topRadius,
          spec.bottomRadius,
          spec.height,
          48,
          1,
          true,
        ),
        material: createVolumetricShaftMaterial({
          color: spec.color,
          opacity: spec.opacity,
          seed: spec.seed,
        }),
      })),
    [],
  );

  useEffect(() => {
    return () => {
      for (const item of shaftResources) {
        item.geometry.dispose();
        item.material.dispose();
      }
    };
  }, [shaftResources]);

  useFrame((_state, delta) => {
    if (reducedMotionRef.current) return;
    elapsedRef.current += Math.min(delta, 0.05);
    const t = elapsedRef.current;
    for (const mesh of meshRefs.current) {
      if (mesh && mesh.material instanceof THREE.ShaderMaterial) {
        mesh.material.uniforms.uTime.value = t;
      }
    }
  });

  return (
    <group name="volumetric-shafts">
      {shaftResources.map(({ spec, geometry, material }, index) => (
        <mesh
          key={spec.id}
          ref={(el) => {
            meshRefs.current[index] = el;
          }}
          name={spec.id}
          position={spec.position}
          geometry={geometry}
          material={material}
          renderOrder={2}
          frustumCulled={false}
        />
      ))}
    </group>
  );
}
