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
const HINGE_RADIUS = 2.18;
const APERTURE_CENTER_Y = 2.55;

type ExtendGLTFLoader = NonNullable<Parameters<typeof useGLTF>[3]>;
const extendMeshoptLoader: ExtendGLTFLoader = (loader) => {
  loader.setMeshoptDecoder(MeshoptDecoder);
};

useGLTF.preload(THRESHOLD_GATE_URL, true, false, extendMeshoptLoader);

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

interface ThresholdRigState {
  bladePivots: THREE.Group[];
  centerSeal: THREE.Object3D | null;
  baseSealZ: number;
  baseSealScale: number;
}

/**
 * Blender 5.2 LTS Kinetic Aperture Vault at z = +6:
 * - Phase A (0.000-0.015): Sealed vault with cursor-tracked tungsten reveal light
 * - Phase B (0.015-0.090): Center_Seal cleanly disengages (visible=false >= 0.045),
 *   6 blades swing outward cleanly (0.020-0.085), golden Rotunda light floods forward
 * - Phase C (0.090-0.165): Wide-open circular aperture tunnel for camera entry
 */
export function ThresholdArch() {
  const gltf = useGLTF(THRESHOLD_GATE_URL, true, false, extendMeshoptLoader);
  const reducedMotionRef = useReducedMotionRef();
  const cursorLightRef = useRef<THREE.PointLight>(null);
  const backSpillLightRef = useRef<THREE.PointLight>(null);
  const dampedCursorRef = useRef(new THREE.Vector2(0, 0));
  const openDampedRef = useRef(0);
  const sealDampedRef = useRef(0);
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
    const bladePivots: THREE.Group[] = [];
    const createdPivots: { pivot: THREE.Group; blade: THREE.Object3D; basePos: THREE.Vector3 }[] = [];

    // Restore outer ring hinge pivots (r = 2.18 around (0, 2.55, z)) because
    // gltf-transform optimization re-centered each blade mesh origin to its bbox centroid.
    for (let k = 0; k < BLADE_NAMES.length; k++) {
      const blade = scene.getObjectByName(BLADE_NAMES[k]);
      if (!blade) continue;
      const basePos = blade.position.clone();
      const angK = k * (Math.PI / 3);
      const hingeX = HINGE_RADIUS * Math.cos(angK);
      const hingeY = APERTURE_CENTER_Y + HINGE_RADIUS * Math.sin(angK);

      const pivot = new THREE.Group();
      pivot.name = `${BLADE_NAMES[k]}_HingePivot`;
      pivot.position.set(hingeX, hingeY, basePos.z);
      scene.add(pivot);
      pivot.add(blade);
      blade.position.set(basePos.x - hingeX, basePos.y - hingeY, 0);

      bladePivots.push(pivot);
      createdPivots.push({ pivot, blade, basePos });
    }

    const centerSeal = scene.getObjectByName('Center_Seal') ?? null;
    const baseSealZ = centerSeal ? centerSeal.position.z : 0.176;
    const baseSealScale = centerSeal ? centerSeal.scale.x : 0.58;
    rigRef.current = { bladePivots, centerSeal, baseSealZ, baseSealScale };

    return () => {
      rigRef.current = null;
      for (const { pivot, blade, basePos } of createdPivots) {
        scene.add(blade);
        blade.position.copy(basePos);
        scene.remove(pivot);
      }
      for (const mat of clonedMaterials) {
        mat.dispose();
      }
    };
  }, [sceneData]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const reduced = reducedMotionRef.current;
    const eased = sanctuaryStore.easedProgress;

    const targetSeal = smoothstep(0.012, 0.042, eased);
    sealDampedRef.current = THREE.MathUtils.damp(
      sealDampedRef.current,
      targetSeal,
      reduced ? 28 : 18.0,
      dt,
    );
    const sealFactor = eased >= 0.045 ? 1.0 : sealDampedRef.current;

    const targetOpen = smoothstep(0.02, 0.085, eased);
    openDampedRef.current = THREE.MathUtils.damp(
      openDampedRef.current,
      targetOpen,
      reduced ? 28 : 16.0,
      dt,
    );
    const open = openDampedRef.current;

    const rig = rigRef.current;
    if (rig) {
      for (const pivot of rig.bladePivots) {
        pivot.rotation.set(0, 0, MAX_BLADE_OPEN_RAD * open);
      }

      if (rig.centerSeal) {
        const idleBreathe =
          reduced || eased > 0.012 ? 0 : Math.sin(state.clock.elapsedTime * 1.45) * 0.02;
        rig.centerSeal.rotation.set(0, 0, 0.85 * sealFactor);
        rig.centerSeal.position.setZ(rig.baseSealZ + idleBreathe - 0.45 * sealFactor);
        const sealScale = Math.max(0.01, 1.0 - sealFactor * 0.99);
        rig.centerSeal.scale.setScalar(rig.baseSealScale * sealScale);
        // HARD RULE: At t >= 0.045, Center_Seal MUST BE 100% GONE (visible = false)
        Reflect.set(rig.centerSeal, 'visible', eased < 0.045 && sealFactor < 0.96);
      }
    }

    // Cursor-reveal tungsten spotlight across basalt chamfers & brushed brass trim
    const targetPx = reduced ? 0 : THREE.MathUtils.clamp(sanctuaryStore.pointer.x, -1, 1);
    const targetPy = reduced ? 0 : THREE.MathUtils.clamp(sanctuaryStore.pointer.y, -1, 1);
    dampedCursorRef.current.x = THREE.MathUtils.damp(dampedCursorRef.current.x, targetPx, 6.0, dt);
    dampedCursorRef.current.y = THREE.MathUtils.damp(dampedCursorRef.current.y, targetPy, 6.0, dt);

    if (cursorLightRef.current) {
      cursorLightRef.current.position.set(
        dampedCursorRef.current.x * 3.0,
        2.55 + dampedCursorRef.current.y * 1.6,
        2.8, // World z = +8.8
      );
      cursorLightRef.current.intensity = THREE.MathUtils.lerp(6.5, 2.2, open);
    }

    const revealFactor = smoothstep(0.025, 0.095, eased);
    if (backSpillLightRef.current) {
      backSpillLightRef.current.intensity = revealFactor * 16.0;
    }
  });

  return (
    <group name="threshold-arch" position={[0, 0, 6]}>
      <primitive object={sceneData.scene} />

      {/* Soft front architectural ambient fill so outer stepped piers & basalt blades show rich relief */}
      <pointLight position={[0, 3.8, 4.2]} color="#1C2622" intensity={6.5} distance={16} decay={1.6} />

      {/* Cursor-tracked warm tungsten reveal grazing front iris petals & brass rim */}
      <pointLight
        ref={cursorLightRef}
        position={[0, 2.55, 2.8]}
        color="#E8C59B"
        intensity={6.5}
        distance={11}
        decay={1.8}
      />

      {/* Interior golden tungsten reveal pouring through the opening circular iris (world z = +2.8) */}
      <pointLight
        ref={backSpillLightRef}
        position={[0, 2.55, -3.2]}
        color="#F0C892"
        intensity={0}
        distance={16}
        decay={1.8}
      />

      {/* Architectural brushed-brass datum sill line at threshold floor */}
      <mesh position={[0, 0.005, 0.56]}>
        <boxGeometry args={[5.4, 0.01, 0.04]} />
        <meshStandardMaterial color="#C69B6D" roughness={0.38} metalness={0.82} />
      </mesh>
    </group>
  );
}
