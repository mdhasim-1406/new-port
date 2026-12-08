import { useEffect, useMemo, useRef } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { sanctuaryStore } from '../lib/sanctuaryStore';
import { useReducedMotionRef } from './shaders/motionPreference';

const THRESHOLD_GATE_URL = '/models/threshold-gate.glb';
const BLADE_NAMES = [
  'Iris_Blade_01',
  'Iris_Blade_02',
  'Iris_Blade_03',
  'Iris_Blade_04',
  'Iris_Blade_05',
  'Iris_Blade_06',
] as const;
const MAX_BLADE_OPEN_RAD = -1.42;

type ExtendGLTFLoader = NonNullable<Parameters<typeof useGLTF>[3]>;
const extendMeshoptLoader: ExtendGLTFLoader = (loader) => {
  loader.setMeshoptDecoder(MeshoptDecoder);
};

useGLTF.preload(THRESHOLD_GATE_URL, true, false, extendMeshoptLoader);

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Blender 5.2 LTS Kinetic Aperture Vault at z = +6:
 * - Center circular opening at world (0, 2.55, 6.0)
 * - 6 interlocking iris blades pivot outward around radius 2.18 clearance
 * - Warm cursor-reveal spotlight sweeps brushed-brass & basalt chamfers at rest
 */
interface ThresholdRigState {
  blades: (THREE.Object3D | null)[];
  centerSeal: THREE.Object3D | null;
  baseSealZ: number;
}

export function ThresholdArch() {
  const gltf = useGLTF(THRESHOLD_GATE_URL, true, false, extendMeshoptLoader);
  const reducedMotionRef = useReducedMotionRef();
  const cursorLightRef = useRef<THREE.PointLight>(null);
  const backSpillLightRef = useRef<THREE.PointLight>(null);
  const dampedCursorRef = useRef(new THREE.Vector2(0, 0));
  const openDampedRef = useRef(0);
  const rigRef = useRef<ThresholdRigState | null>(null);

  const sceneData = useMemo(() => {
    const cloned = gltf.scene.clone(true);
    const clonedMaterials: THREE.Material[] = [];

    cloned.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (Array.isArray(obj.material)) {
          const mats = obj.material.map((m) => {
            const copy = m.clone();
            clonedMaterials.push(copy);
            return copy;
          });
          obj.material = mats;
        } else if (obj.material) {
          const copy = obj.material.clone();
          clonedMaterials.push(copy);
          obj.material = copy;
        }
      }
    });

    return { scene: cloned, clonedMaterials };
  }, [gltf.scene]);

  useEffect(() => {
    const { scene, clonedMaterials } = sceneData;
    const blades = BLADE_NAMES.map((name) => scene.getObjectByName(name) ?? null);
    const centerSeal = scene.getObjectByName('Center_Seal') ?? null;
    const baseSealZ = centerSeal ? centerSeal.position.z : 0.14;
    rigRef.current = { blades, centerSeal, baseSealZ };

    return () => {
      rigRef.current = null;
      for (const mat of clonedMaterials) {
        mat.dispose();
      }
    };
  }, [sceneData]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const reduced = reducedMotionRef.current;

    const targetOpen = smoothstep(0.01, 0.105, sanctuaryStore.easedProgress);
    openDampedRef.current = THREE.MathUtils.damp(
      openDampedRef.current,
      targetOpen,
      reduced ? 24 : 11.0,
      dt,
    );
    const open = openDampedRef.current;

    const rig = rigRef.current;
    if (rig) {
      for (const blade of rig.blades) {
        if (blade) {
          blade.rotation.set(0, 0, MAX_BLADE_OPEN_RAD * open);
        }
      }

      if (rig.centerSeal) {
        const idleBreathe =
          reduced || open > 0.04 ? 0 : Math.sin(state.clock.elapsedTime * 1.45) * 0.025;
        const sealWithdraw = smoothstep(0.02, 0.45, open);
        rig.centerSeal.position.set(
          0,
          (rig.centerSeal.userData.baseY ?? (rig.centerSeal.userData.baseY = rig.centerSeal.position.y)) +
            sealWithdraw * 2.4,
          rig.baseSealZ + idleBreathe - sealWithdraw * 0.55,
        );
        const sealScale = Math.max(0.005, 1 - sealWithdraw * 0.995);
        rig.centerSeal.scale.setScalar(sealScale);
        Reflect.set(rig.centerSeal, 'visible', sealWithdraw < 0.92);
      }
    }

    // Frame-1 cursor-reveal grazing spotlight sweeping iris & brass bezel
    const targetPx = reduced ? 0 : THREE.MathUtils.clamp(sanctuaryStore.pointer.x, -1, 1);
    const targetPy = reduced ? 0 : THREE.MathUtils.clamp(sanctuaryStore.pointer.y, -1, 1);
    dampedCursorRef.current.x = THREE.MathUtils.damp(dampedCursorRef.current.x, targetPx, 6.0, dt);
    dampedCursorRef.current.y = THREE.MathUtils.damp(dampedCursorRef.current.y, targetPy, 6.0, dt);

    if (cursorLightRef.current) {
      cursorLightRef.current.position.set(
        dampedCursorRef.current.x * 3.8,
        2.55 + dampedCursorRef.current.y * 2.0,
        2.8,
      );
      cursorLightRef.current.intensity = THREE.MathUtils.lerp(8.5, 2.5, open);
    }

    if (backSpillLightRef.current) {
      backSpillLightRef.current.intensity = 6.0 + open * 18.0;
    }
  });

  return (
    <group name="threshold-arch" position={[0, 0, 6]}>
      <primitive object={sceneData.scene} />

      {/* Cursor-tracked warm tungsten reveal grazing front iris petals & brass bezel */}
      <pointLight
        ref={cursorLightRef}
        position={[0, 2.55, 2.6]}
        color="#E8C59B"
        intensity={18}
        distance={14}
        decay={2}
      />

      {/* Golden volumetric Rotunda spill pouring forward as the aperture parts */}
      <pointLight
        ref={backSpillLightRef}
        position={[0, 2.55, -2.5]}
        color="#E8C59B"
        intensity={6}
        distance={16}
        decay={2}
      />

      {/* Subtle architectural brushed-brass sill datum line at threshold floor */}
      <mesh position={[0, 0.005, 0.56]}>
        <boxGeometry args={[5.4, 0.01, 0.04]} />
        <meshStandardMaterial color="#C69B6D" roughness={0.38} metalness={0.82} />
      </mesh>
    </group>
  );
}
