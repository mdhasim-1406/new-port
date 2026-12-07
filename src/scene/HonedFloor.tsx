import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { createHonedFloorMaterial } from './shaders/honedFloorShader';
import { useReducedMotionRef } from './shaders/motionPreference';

/**
 * Honed basalt-pine promenade floor spanning Chambers 00 and 01 (z = +24 to -28).
 * Features Rotunda concentric calibration rings, 360-degree ticks, and a warm
 * brass alignment beam linking (0, 0, -15.5) to the front cradle at (0, 0, -11.9).
 */
export function HonedFloor() {
  const reducedMotionRef = useReducedMotionRef();
  const elapsedRef = useRef(0);
  const meshRef = useRef<THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>>(null);
  const material = useMemo(() => createHonedFloorMaterial(), []);
  const geometry = useMemo(() => new THREE.PlaneGeometry(48, 52, 1, 1), []);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((_state, delta) => {
    if (reducedMotionRef.current) return;
    const mat = meshRef.current?.material;
    if (!mat) return;
    elapsedRef.current += Math.min(delta, 0.05);
    mat.uniforms.uTime.value = elapsedRef.current;
  });

  return (
    <mesh
      ref={meshRef}
      name="honed-floor"
      position={[0, 0, -2]}
      rotation={[-Math.PI / 2, 0, 0]}
      geometry={geometry}
      material={material}
      renderOrder={0}
    />
  );
}
