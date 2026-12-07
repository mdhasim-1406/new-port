import {
  Component,
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import { useGLTF } from '@react-three/drei';
import { type ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {
  markRotundaInteracted,
  openProjectByIndex,
  registerRotundaController,
  sanctuaryStore,
  setActiveProjectIndex,
  setRotundaDragging,
  setRotundaHovered,
  subscribeInspectedProject,
} from '../lib/sanctuaryStore';
import type { ProjectIndex } from '../types/sanctuary';

const ROTUNDA_CENTER: [number, number, number] = [0, 0, -15.5];
const PLINTH_RADIUS = 3.6;
const HALF_PI = Math.PI / 2;
const TAU = Math.PI * 2;
const IDLE_DRIFT_SPEED = 0.09;
const RELIC_BASE_Y = 0.56;
const RELIC_TARGET_HEIGHT = 1.65;
const MILLED_RIB_COUNT = 24;
const PROJECT_INDICES: readonly ProjectIndex[] = [0, 1, 2, 3];

const RELIC_MODEL_URLS: Record<ProjectIndex, string> = {
  0: '/models/relic-aircast.glb',
  1: '/models/relic-fraudshield.glb',
  2: '/models/relic-helpdesk.glb',
  3: '/models/relic-aegis.glb',
};

type ExtendGLTFLoader = NonNullable<Parameters<typeof useGLTF>[3]>;
const extendMeshoptLoader: ExtendGLTFLoader = (loader) => {
  loader.setMeshoptDecoder(MeshoptDecoder);
};

// Preload secondary exhibition relics with Meshopt decoder
useGLTF.preload(RELIC_MODEL_URLS[1], true, false, extendMeshoptLoader);
useGLTF.preload(RELIC_MODEL_URLS[2], true, false, extendMeshoptLoader);
useGLTF.preload(RELIC_MODEL_URLS[3], true, false, extendMeshoptLoader);

interface DragGestureState {
  pointerId: number | null;
  pointerType: string;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  lastTime: number;
  gestureMode: 'idle' | 'pending' | 'drag' | 'scroll';
  downRelicIndex: ProjectIndex | null;
  dragVelocity: number;
  isInspectionDrag: boolean;
}

interface MorphBinding {
  mesh: THREE.Mesh;
  waveShiftIndex: number;
}

interface PreparedRelicAsset {
  scene: THREE.Group;
  morphBindings: MorphBinding[];
  childObjects: THREE.Object3D[];
}

class RelicModelBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    // Graceful fallback if a relic model fails to fetch
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

function shortestAngleDelta(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

function slotBaseAngle(index: ProjectIndex): number {
  return index * HALF_PI;
}

/**
 * Low-profile open-center basalt plinth ring so Track B's etched arena floor
 * at (0, 0, -15.5) transitions seamlessly through the rotunda center.
 */
function buildPlinthRingGeometry(): THREE.LatheGeometry {
  const profile = [
    new THREE.Vector2(2.86, 0.004),
    new THREE.Vector2(4.24, 0.004),
    new THREE.Vector2(4.24, 0.06),
    new THREE.Vector2(4.12, 0.092),
    new THREE.Vector2(2.96, 0.092),
    new THREE.Vector2(2.86, 0.055),
    new THREE.Vector2(2.86, 0.004),
  ];
  const geo = new THREE.LatheGeometry(profile, 84);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Precision machined milled basalt-titanium instrument cradle
 * (base radius ~0.68, height ~0.42, recessed top seat).
 */
function buildCradleGeometry(): THREE.LatheGeometry {
  const profile = [
    new THREE.Vector2(0.0, 0.02),
    new THREE.Vector2(0.68, 0.02),
    new THREE.Vector2(0.68, 0.068),
    new THREE.Vector2(0.635, 0.096),
    new THREE.Vector2(0.585, 0.125),
    new THREE.Vector2(0.545, 0.355),
    new THREE.Vector2(0.59, 0.395),
    new THREE.Vector2(0.59, 0.44),
    new THREE.Vector2(0.47, 0.44),
    new THREE.Vector2(0.435, 0.412),
    new THREE.Vector2(0.0, 0.412),
  ];
  const geo = new THREE.LatheGeometry(profile, 48);
  geo.computeVertexNormals();
  return geo;
}

function prepareNormalizedRelic(sourceScene: THREE.Group): PreparedRelicAsset {
  const root = new THREE.Group();
  const cloned = sourceScene.clone(true);
  root.add(cloned);

  root.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(cloned);
  const rawSize = new THREE.Vector3();
  rawBox.getSize(rawSize);

  const safeHeight = Math.max(rawSize.y, 0.001);
  let scale = RELIC_TARGET_HEIGHT / safeHeight;
  const horizontalMax = Math.max(rawSize.x, rawSize.z);
  if (horizontalMax * scale > 1.72) {
    scale = 1.72 / Math.max(horizontalMax, 0.001);
  }
  cloned.scale.setScalar(scale);

  root.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(cloned);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);

  // Center horizontally and align bottom seam cleanly to y = 0
  cloned.position.x -= scaledCenter.x;
  cloned.position.z -= scaledCenter.z;
  cloned.position.y -= scaledBox.min.y;

  const morphBindings: MorphBinding[] = [];
  const childObjects: THREE.Object3D[] = [];

  for (const child of cloned.children) {
    childObjects.push(child);
  }

  cloned.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;

      if (obj.morphTargetDictionary && obj.morphTargetInfluences) {
        const waveShiftIndex = obj.morphTargetDictionary.WaveShift;
        if (typeof waveShiftIndex === 'number') {
          morphBindings.push({ mesh: obj, waveShiftIndex });
        }
      }
    }
  });

  return { scene: root, morphBindings, childObjects };
}

function applyAirCastMotion(asset: PreparedRelicAsset, wavePhase: number, rotZ: number): void {
  for (const binding of asset.morphBindings) {
    const influences = binding.mesh.morphTargetInfluences;
    if (influences) {
      influences[binding.waveShiftIndex] = wavePhase;
    }
  }
  asset.scene.rotation.z = rotZ;
}

function applyFraudShieldMotion(
  asset: PreparedRelicAsset,
  breathe: number,
  rotY: number,
  elapsed: number,
): void {
  asset.scene.scale.set(breathe, 1, 1);
  asset.scene.rotation.y = rotY;
  for (let c = 0; c < asset.childObjects.length; c++) {
    const obj = asset.childObjects[c];
    if (obj) {
      obj.rotation.z = Math.sin(elapsed * 1.05 + c * 1.4) * 0.014;
    }
  }
}

function applyHelpdeskMotion(asset: PreparedRelicAsset, rotY: number, rotX: number): void {
  asset.scene.rotation.y = rotY;
  asset.scene.rotation.x = rotX;
}

function applyAegisMotion(asset: PreparedRelicAsset, rotY: number, rotX: number): void {
  asset.scene.rotation.y = rotY;
  asset.scene.rotation.x = rotX;
}

function CradleMilledRibs({
  geometry,
  material,
}: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}) {
  const instancedRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const mesh = instancedRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < MILLED_RIB_COUNT; i++) {
      const a = (i / MILLED_RIB_COUNT) * TAU;
      const r = 0.568;
      dummy.position.set(Math.sin(a) * r, 0.245, Math.cos(a) * r);
      dummy.rotation.set(0, a, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <instancedMesh
      ref={instancedRef}
      args={[geometry, material, MILLED_RIB_COUNT]}
      castShadow
      receiveShadow
    />
  );
}

function RelicModelInstance({
  index,
  onPrepared,
}: {
  index: ProjectIndex;
  onPrepared: (index: ProjectIndex, asset: PreparedRelicAsset | null) => void;
}) {
  const gltf = useGLTF(RELIC_MODEL_URLS[index], true, false, extendMeshoptLoader);

  const prepared = useMemo(() => {
    return prepareNormalizedRelic(gltf.scene);
  }, [gltf.scene]);

  useEffect(() => {
    onPrepared(index, prepared);
    return () => {
      onPrepared(index, null);
    };
  }, [index, onPrepared, prepared]);

  return <primitive object={prepared.scene} />;
}

/**
 * Interactive 4-cradle exhibition rotunda centered at (0, 0, -15.5).
 * Features milled basalt-titanium instrument cradles, Meshopt GLB relics,
 * hover-brake, drag/swipe inertia, and close-up relic orbit spin during
 * spatial case-study inspection.
 */
export function RelicRotunda() {
  const gl = useThree((state) => state.gl);
  const turntableRef = useRef<THREE.Group>(null);
  const relicGroupRefs = useRef<(THREE.Group | null)[]>([null, null, null, null]);
  const relicSpinRefs = useRef<(THREE.Group | null)[]>([null, null, null, null]);
  const cradleCollarMatRefs = useRef<(THREE.MeshStandardMaterial | null)[]>([
    null,
    null,
    null,
    null,
  ]);
  const relicAssetsRef = useRef<(PreparedRelicAsset | null)[]>([null, null, null, null]);

  // Pure ref-based physics state (zero React setState in useFrame)
  const angleRef = useRef(0);
  const velRef = useRef(0);
  const snapTargetRef = useRef<number | null>(null);
  const hoveredRelicRef = useRef<ProjectIndex | null>(null);
  const isPlinthHoveredRef = useRef(false);
  const hoverCooldownRef = useRef(0);
  const hoverLiftRefs = useRef<[number, number, number, number]>([0, 0, 0, 0]);
  const hoverRimRefs = useRef<[number, number, number, number]>([0, 0, 0, 0]);
  const lastActiveIndexRef = useRef<ProjectIndex>(0);
  const prefersReducedMotionRef = useRef(false);

  // Close-up macro inspection spin state (applied to inspected relic local group)
  const inspectSpinYRef = useRef(0);
  const inspectSpinVelRef = useRef(0);
  const inspectTiltXRef = useRef(0);
  const aegisBankRef = useRef({ x: 0, y: 0 });

  const gestureRef = useRef<DragGestureState>({
    pointerId: null,
    pointerType: 'mouse',
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
    gestureMode: 'idle',
    downRelicIndex: null,
    dragVelocity: 0,
    isInspectionDrag: false,
  });

  const geometries = useMemo(() => {
    const plinthRing = buildPlinthRingGeometry();
    const cradle = buildCradleGeometry();
    const rib = new THREE.BoxGeometry(0.024, 0.22, 0.032);
    const ribMaterial = new THREE.MeshStandardMaterial({
      color: '#2F3633',
      roughness: 0.36,
      metalness: 0.7,
    });
    return { plinthRing, cradle, rib, ribMaterial };
  }, []);

  useEffect(() => {
    return () => {
      geometries.plinthRing.dispose();
      geometries.cradle.dispose();
      geometries.rib.dispose();
      geometries.ribMaterial.dispose();
    };
  }, [geometries]);

  const handleAssetPrepared = useCallback(
    (index: ProjectIndex, asset: PreparedRelicAsset | null) => {
      relicAssetsRef.current[index] = asset;
    },
    [],
  );

  const syncCursor = useCallback(() => {
    if (typeof document === 'undefined') return;
    if (gestureRef.current.gestureMode === 'drag') {
      document.body.style.cursor = 'grabbing';
    } else if (sanctuaryStore.inspectedProjectId !== null) {
      document.body.style.cursor = hoveredRelicRef.current !== null ? 'grab' : '';
    } else if (hoveredRelicRef.current !== null) {
      document.body.style.cursor = 'pointer';
    } else if (isPlinthHoveredRef.current) {
      document.body.style.cursor = 'grab';
    } else {
      document.body.style.cursor = '';
    }
  }, []);

  const focusIndex = useCallback((index: ProjectIndex) => {
    const desired = -slotBaseAngle(index);
    const current = angleRef.current;
    const delta = shortestAngleDelta(current, desired);
    snapTargetRef.current = current + delta;
    if (lastActiveIndexRef.current !== index) {
      lastActiveIndexRef.current = index;
      setActiveProjectIndex(index);
    }
  }, []);

  const stepRotundaBy = useCallback((delta: -1 | 1) => {
    const baseAngle =
      snapTargetRef.current !== null
        ? snapTargetRef.current
        : Math.round(angleRef.current / HALF_PI) * HALF_PI;
    snapTargetRef.current = baseAngle - delta * HALF_PI;
  }, []);

  useEffect(() => {
    registerRotundaController({
      step: stepRotundaBy,
      focusIndex,
    });
    return () => {
      registerRotundaController(null);
    };
  }, [focusIndex, stepRotundaBy]);

  useEffect(() => {
    return subscribeInspectedProject(() => {
      // Gently reset close-up spin angle when switching relics or exiting inspection
      inspectSpinVelRef.current = 0;
      if (sanctuaryStore.inspectedProjectId === null) {
        syncCursor();
      }
    });
  }, [syncCursor]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => {
      prefersReducedMotionRef.current = mq.matches;
    };
    syncMotion();
    mq.addEventListener('change', syncMotion);
    return () => {
      mq.removeEventListener('change', syncMotion);
      if (typeof document !== 'undefined') {
        document.body.style.cursor = '';
      }
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const domElement = gl.domElement;

    // Allow dragging anywhere on the transparent left canvas area during macro inspection
    const onCanvasPointerDown = (e: PointerEvent) => {
      if (sanctuaryStore.inspectedProjectId === null) return;
      if (e.target !== domElement) return;
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      if (gestureRef.current.pointerId !== null) return;

      gestureRef.current = {
        pointerId: e.pointerId,
        pointerType: e.pointerType || 'mouse',
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        lastTime: performance.now(),
        gestureMode: 'pending',
        downRelicIndex: null,
        dragVelocity: 0,
        isInspectionDrag: true,
      };
    };

    const finishGesture = (cancelled: boolean, clientX: number, clientY: number) => {
      const g = gestureRef.current;
      if (g.pointerId === null) return;

      const mode = g.gestureMode;
      const downIdx = g.downRelicIndex;
      const totalDx = clientX - g.startX;
      const totalDist = Math.hypot(totalDx, clientY - g.startY);
      const pointerType = g.pointerType;
      const dragVel = g.dragVelocity;
      const wasInspectionDrag = g.isInspectionDrag;

      g.pointerId = null;
      g.gestureMode = 'idle';
      g.downRelicIndex = null;
      g.isInspectionDrag = false;

      if (mode === 'drag') {
        setRotundaDragging(false);
        if (!cancelled) {
          const clampedVel = THREE.MathUtils.clamp(dragVel, -5.5, 5.5);
          if (wasInspectionDrag || sanctuaryStore.inspectedProjectId !== null) {
            inspectSpinVelRef.current = clampedVel;
          } else {
            velRef.current = clampedVel;
            const projectedAngle = angleRef.current + clampedVel * 0.18;
            let snapIdx = Math.round(projectedAngle / HALF_PI);

            if (pointerType === 'touch' && Math.abs(totalDx) > 28) {
              const currentSlot = Math.round(angleRef.current / HALF_PI);
              if (snapIdx === currentSlot) {
                snapIdx = currentSlot + (totalDx > 0 ? 1 : -1);
              }
            }
            snapTargetRef.current = snapIdx * HALF_PI;
          }
        }
      } else if (
        !cancelled &&
        !wasInspectionDrag &&
        sanctuaryStore.inspectedProjectId === null &&
        mode === 'pending' &&
        totalDist < 6 &&
        downIdx !== null
      ) {
        markRotundaInteracted();
        const frontCos = Math.cos(slotBaseAngle(downIdx) + angleRef.current);
        if (downIdx === lastActiveIndexRef.current && frontCos > 0.72) {
          openProjectByIndex(downIdx);
        } else {
          focusIndex(downIdx);
        }
      }

      syncCursor();
    };

    const onWindowPointerMove = (e: PointerEvent) => {
      const g = gestureRef.current;
      if (g.pointerId === null || e.pointerId !== g.pointerId) return;

      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;

      if (g.gestureMode === 'pending') {
        if (Math.hypot(dx, dy) < 5) return;
        const allowVerticalInInspection = g.isInspectionDrag || sanctuaryStore.inspectedProjectId !== null;
        if (!allowVerticalInInspection && Math.abs(dy) > Math.abs(dx) * 1.1) {
          g.pointerId = null;
          g.gestureMode = 'scroll';
          g.downRelicIndex = null;
          syncCursor();
          return;
        }
        g.gestureMode = 'drag';
        if (!allowVerticalInInspection) {
          snapTargetRef.current = null;
        }
        setRotundaDragging(true);
        syncCursor();
      }

      if (g.gestureMode === 'drag') {
        const now = performance.now();
        const stepDx = e.clientX - g.lastX;
        const stepDy = e.clientY - g.lastY;
        const dtMs = Math.max(4, now - g.lastTime);
        const sensitivity = g.pointerType === 'touch' ? 0.009 : 0.0072;
        const deltaAngle = stepDx * sensitivity;

        if (g.isInspectionDrag || sanctuaryStore.inspectedProjectId !== null) {
          inspectSpinYRef.current += deltaAngle * 1.35;
          inspectTiltXRef.current = THREE.MathUtils.clamp(
            inspectTiltXRef.current + stepDy * 0.0038,
            -0.36,
            0.36,
          );
          const instantVel = (deltaAngle * 1.35) / (dtMs / 1000);
          g.dragVelocity = THREE.MathUtils.lerp(g.dragVelocity, instantVel, 0.45);
          inspectSpinVelRef.current = g.dragVelocity;
        } else {
          angleRef.current += deltaAngle;
          const instantVel = deltaAngle / (dtMs / 1000);
          g.dragVelocity = THREE.MathUtils.lerp(g.dragVelocity, instantVel, 0.45);
          velRef.current = g.dragVelocity;
        }

        g.lastX = e.clientX;
        g.lastY = e.clientY;
        g.lastTime = now;
      }
    };

    const onWindowPointerUp = (e: PointerEvent) => {
      const g = gestureRef.current;
      if (g.pointerId === null || e.pointerId !== g.pointerId) return;
      finishGesture(false, e.clientX, e.clientY);
    };

    const onWindowPointerCancel = (e: PointerEvent) => {
      const g = gestureRef.current;
      if (g.pointerId === null || e.pointerId !== g.pointerId) return;
      finishGesture(true, e.clientX, e.clientY);
    };

    domElement.addEventListener('pointerdown', onCanvasPointerDown, { passive: true });
    window.addEventListener('pointermove', onWindowPointerMove, { passive: true });
    window.addEventListener('pointerup', onWindowPointerUp, { passive: true });
    window.addEventListener('pointercancel', onWindowPointerCancel, { passive: true });

    return () => {
      domElement.removeEventListener('pointerdown', onCanvasPointerDown);
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerCancel);
    };
  }, [focusIndex, gl.domElement, syncCursor]);

  const startPointerGesture = useCallback(
    (e: ThreeEvent<PointerEvent>, relicIndex: ProjectIndex | null) => {
      if (relicIndex !== null) {
        e.stopPropagation();
      }
      const ne = e.nativeEvent;
      if (ne.button !== undefined && ne.button !== 0 && ne.pointerType === 'mouse') {
        return;
      }
      gestureRef.current = {
        pointerId: ne.pointerId,
        pointerType: ne.pointerType || 'mouse',
        startX: ne.clientX,
        startY: ne.clientY,
        lastX: ne.clientX,
        lastY: ne.clientY,
        lastTime: performance.now(),
        gestureMode: 'pending',
        downRelicIndex: relicIndex,
        dragVelocity: 0,
        isInspectionDrag: sanctuaryStore.inspectedProjectId !== null,
      };
    },
    [],
  );

  const handlePlinthPointerOver = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      isPlinthHoveredRef.current = true;
      setRotundaHovered(true);
      syncCursor();
    },
    [syncCursor],
  );

  const handlePlinthPointerOut = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      isPlinthHoveredRef.current = false;
      if (hoveredRelicRef.current === null) {
        setRotundaHovered(false);
        hoverCooldownRef.current = 0.8;
      }
      syncCursor();
    },
    [syncCursor],
  );

  const handleRelicPointerOver = useCallback(
    (e: ThreeEvent<PointerEvent>, index: ProjectIndex) => {
      e.stopPropagation();
      hoveredRelicRef.current = index;
      setRotundaHovered(true);
      syncCursor();
    },
    [syncCursor],
  );

  const handleRelicPointerOut = useCallback(
    (e: ThreeEvent<PointerEvent>, index: ProjectIndex) => {
      e.stopPropagation();
      if (hoveredRelicRef.current === index) {
        hoveredRelicRef.current = null;
      }
      if (!isPlinthHoveredRef.current && hoveredRelicRef.current === null) {
        setRotundaHovered(false);
        hoverCooldownRef.current = 0.8;
      }
      syncCursor();
    },
    [syncCursor],
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const reduced = prefersReducedMotionRef.current;
    const isInspecting = sanctuaryStore.inspectedProjectId !== null;
    const isHovered = isPlinthHoveredRef.current || hoveredRelicRef.current !== null;
    const isDragging = gestureRef.current.gestureMode === 'drag';
    const isInspectionDrag = isDragging && gestureRef.current.isInspectionDrag;

    if (isHovered || isDragging) {
      hoverCooldownRef.current = 0.8;
    } else if (hoverCooldownRef.current > 0) {
      hoverCooldownRef.current = Math.max(0, hoverCooldownRef.current - dt);
    }

    // Turntable angle & snap physics
    if (isDragging && !isInspectionDrag) {
      // Turntable driven directly by pointermove
    } else if (snapTargetRef.current !== null) {
      const prevAngle = angleRef.current;
      const snapDamping = reduced ? 22 : isInspecting ? 12.5 : 8.2;
      const nextAngle = THREE.MathUtils.damp(
        prevAngle,
        snapTargetRef.current,
        snapDamping,
        dt,
      );
      angleRef.current = nextAngle;
      velRef.current = dt > 0.0001 ? (nextAngle - prevAngle) / dt : 0;

      if (Math.abs(snapTargetRef.current - nextAngle) < 0.0012) {
        angleRef.current = snapTargetRef.current;
        snapTargetRef.current = null;
        velRef.current = 0;
      }
    } else if (isHovered || isInspecting) {
      // Smooth hover brake & zero turntable drift during macro inspection
      velRef.current = THREE.MathUtils.damp(velRef.current, 0, 9.0, dt);
      angleRef.current += velRef.current * dt;
    } else {
      const canIdleDrift =
        !reduced &&
        sanctuaryStore.activeChamber === 1 &&
        sanctuaryStore.inspectedProjectId === null &&
        sanctuaryStore.selectedProjectId === null &&
        hoverCooldownRef.current <= 0;

      const targetVel = canIdleDrift ? IDLE_DRIFT_SPEED : 0;
      velRef.current = THREE.MathUtils.damp(
        velRef.current,
        targetVel,
        canIdleDrift ? 2.4 : 6.0,
        dt,
      );
      angleRef.current += velRef.current * dt;
    }

    // Close-up inspection orbit spin physics
    if (isInspecting) {
      if (!isInspectionDrag) {
        inspectSpinVelRef.current = THREE.MathUtils.damp(inspectSpinVelRef.current, 0, 3.6, dt);
        inspectSpinYRef.current += inspectSpinVelRef.current * dt;
        inspectTiltXRef.current = THREE.MathUtils.damp(inspectTiltXRef.current, 0, 4.2, dt);
      }
    } else {
      inspectSpinVelRef.current = 0;
      inspectSpinYRef.current = THREE.MathUtils.damp(inspectSpinYRef.current, 0, 7.5, dt);
      inspectTiltXRef.current = THREE.MathUtils.damp(inspectTiltXRef.current, 0, 7.5, dt);
    }

    if (!isDragging && snapTargetRef.current === null && Math.abs(angleRef.current) > TAU * 4) {
      angleRef.current = ((angleRef.current % TAU) + TAU) % TAU;
    }

    if (turntableRef.current) {
      turntableRef.current.rotation.y = angleRef.current;
    }

    sanctuaryStore.rotundaAngle = angleRef.current;
    sanctuaryStore.rotundaAngularVelocity = velRef.current;

    // Active front cradle detection
    let bestIdx: ProjectIndex = lastActiveIndexRef.current;
    let bestCos = -2;
    for (const idx of PROJECT_INDICES) {
      const c = Math.cos(slotBaseAngle(idx) + angleRef.current);
      if (c > bestCos) {
        bestCos = c;
        bestIdx = idx;
      }
    }
    if (bestCos > 0.72 && bestIdx !== lastActiveIndexRef.current) {
      lastActiveIndexRef.current = bestIdx;
      setActiveProjectIndex(bestIdx);
    }

    // Per-cradle illumination, hover lift, and per-relic sculptural motion
    const elapsed = state.clock.elapsedTime;
    const pointerX = reduced ? 0 : THREE.MathUtils.clamp(sanctuaryStore.pointer.x, -1, 1);
    const pointerY = reduced ? 0 : THREE.MathUtils.clamp(sanctuaryStore.pointer.y, -1, 1);

    aegisBankRef.current.y = THREE.MathUtils.damp(aegisBankRef.current.y, pointerX * 0.24, 4.5, dt);
    aegisBankRef.current.x = THREE.MathUtils.damp(aegisBankRef.current.x, -pointerY * 0.14, 4.5, dt);

    for (const idx of PROJECT_INDICES) {
      const isRelicHovered = hoveredRelicRef.current === idx;
      const isFront = bestIdx === idx && bestCos > 0.72;

      hoverLiftRefs.current[idx] = THREE.MathUtils.damp(
        hoverLiftRefs.current[idx],
        isRelicHovered && !isInspecting ? 1 : 0,
        reduced ? 22 : 10,
        dt,
      );

      const targetRim = isFront && isInspecting ? 1.0 : isRelicHovered ? 0.92 : isFront ? 0.48 : 0.08;
      hoverRimRefs.current[idx] = THREE.MathUtils.damp(
        hoverRimRefs.current[idx],
        targetRim,
        reduced ? 22 : 8,
        dt,
      );

      const collarMat = cradleCollarMatRefs.current[idx];
      if (collarMat) {
        collarMat.emissiveIntensity = 0.14 + hoverRimRefs.current[idx] * 1.35;
        collarMat.emissive.set(isFront && (isRelicHovered || isInspecting) ? '#B54636' : '#C69B6D');
      }

      const relicGroup = relicGroupRefs.current[idx];
      if (relicGroup) {
        const gentleBob = reduced ? 0 : Math.sin(elapsed * 1.15 + idx * 1.57) * 0.015;
        relicGroup.position.y = RELIC_BASE_Y + hoverLiftRefs.current[idx] * 0.065 + gentleBob;
      }

      const spinGroup = relicSpinRefs.current[idx];
      const asset = relicAssetsRef.current[idx];

      if (spinGroup) {
        if (isFront) {
          spinGroup.rotation.y = inspectSpinYRef.current;
          spinGroup.rotation.x = inspectTiltXRef.current;
        } else {
          spinGroup.rotation.y = THREE.MathUtils.damp(spinGroup.rotation.y, 0, 7.0, dt);
          spinGroup.rotation.x = THREE.MathUtils.damp(spinGroup.rotation.x, 0, 7.0, dt);
        }
      }

      if (!asset) continue;

      if (reduced) {
        if (idx === 0) {
          applyAirCastMotion(asset, 0, 0);
        }
        continue;
      }

      if (idx === 0) {
        // 01 AirCast: gently animate WaveShift morphTargetInfluence + subtle harmonic breathe
        applyAirCastMotion(
          asset,
          0.5 + 0.5 * Math.sin(elapsed * 1.15),
          Math.cos(elapsed * 0.95) * 0.022,
        );
      } else if (idx === 1) {
        // 02 FraudShield: subtle calm breathing tension between split monoliths / optical gleam
        applyFraudShieldMotion(
          asset,
          1 + Math.sin(elapsed * 1.3) * 0.016,
          Math.sin(elapsed * 0.52) * 0.075,
          elapsed,
        );
      } else if (idx === 2) {
        // 03 Helpdesk: slow watchmaker precision rotational micro-step / inner pulse
        applyHelpdeskMotion(
          asset,
          elapsed * 0.24 + Math.sin(elapsed * 2.4) * 0.018,
          Math.sin(elapsed * 0.65) * 0.035,
        );
      } else if (idx === 3) {
        // 04 AEGIS: calm protective lateral banking following damped pointer X/Y
        applyAegisMotion(
          asset,
          aegisBankRef.current.y + Math.sin(elapsed * 0.7) * 0.035,
          aegisBankRef.current.x,
        );
      }
    }
  });

  return (
    <group position={ROTUNDA_CENTER}>
      {/* Open-center turntable plinth ring + 4 precision milled instrument cradles */}
      <group
        ref={turntableRef}
        onPointerDown={(e) => startPointerGesture(e, null)}
        onPointerOver={handlePlinthPointerOver}
        onPointerOut={handlePlinthPointerOut}
      >
        <mesh geometry={geometries.plinthRing} receiveShadow castShadow>
          <meshStandardMaterial color="#232926" roughness={0.74} metalness={0.14} />
        </mesh>

        {/* Razor-slim outer and inner brushed-brass datum trim rings */}
        <mesh position={[0, 0.094, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[PLINTH_RADIUS, 0.012, 10, 96]} />
          <meshStandardMaterial color="#C69B6D" roughness={0.28} metalness={0.86} />
        </mesh>
        <mesh position={[0, 0.092, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[2.97, 0.009, 8, 96]} />
          <meshStandardMaterial color="#C69B6D" roughness={0.34} metalness={0.82} />
        </mesh>

        {/* 4 Milled Basalt-Titanium Instrument Cradles at exact 90 deg intervals */}
        {PROJECT_INDICES.map((idx) => {
          const theta = slotBaseAngle(idx);
          const x = Math.sin(theta) * PLINTH_RADIUS;
          const z = Math.cos(theta) * PLINTH_RADIUS;

          return (
            <group key={idx} position={[x, 0, z]} rotation={[0, theta, 0]}>
              {/* Precision machined basalt-titanium cradle body */}
              <mesh geometry={geometries.cradle} castShadow receiveShadow>
                <meshStandardMaterial color="#232926" roughness={0.56} metalness={0.34} />
              </mesh>

              {/* 24 subtle vertical milled titanium ribs */}
              <CradleMilledRibs geometry={geometries.rib} material={geometries.ribMaterial} />

              {/* Razor-thin light-slit collar brightening on active front cradle */}
              <mesh position={[0, 0.422, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.562, 0.0085, 10, 64]} />
                <meshStandardMaterial
                  ref={(el) => {
                    cradleCollarMatRefs.current[idx] = el;
                  }}
                  color="#C69B6D"
                  emissive="#C69B6D"
                  emissiveIntensity={0.22}
                  roughness={0.24}
                  metalness={0.88}
                />
              </mesh>

              {/* Inner brushed titanium rim ring */}
              <mesh position={[0, 0.441, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.47, 0.007, 8, 48]} />
                <meshStandardMaterial color="#3A423E" roughness={0.35} metalness={0.75} />
              </mesh>

              {/* Generous invisible hit cylinder for effortless hover/click/drag */}
              <mesh
                position={[0, 1.32, 0]}
                onPointerDown={(e) => startPointerGesture(e, idx)}
                onPointerOver={(e) => handleRelicPointerOver(e, idx)}
                onPointerOut={(e) => handleRelicPointerOut(e, idx)}
              >
                <cylinderGeometry args={[0.82, 0.72, 1.95, 20]} />
                <meshBasicMaterial transparent opacity={0} depthWrite={false} />
              </mesh>

              {/* Loaded Blender GLB Relic perched cleanly above cradle at y = 0.56 */}
              <group
                ref={(el) => {
                  relicGroupRefs.current[idx] = el;
                }}
                position={[0, RELIC_BASE_Y, 0]}
              >
                <group
                  ref={(el) => {
                    relicSpinRefs.current[idx] = el;
                  }}
                >
                  <RelicModelBoundary>
                    <Suspense fallback={null}>
                      <RelicModelInstance index={idx} onPrepared={handleAssetPrepared} />
                    </Suspense>
                  </RelicModelBoundary>
                </group>
              </group>
            </group>
          );
        })}
      </group>
    </group>
  );
}
