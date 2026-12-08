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
import type { ProjectId, ProjectIndex } from '../types/sanctuary';
import { RelicAttachments } from './relics/RelicAttachments';

const ROTUNDA_CENTER: [number, number, number] = [0, 0, -15.5];
const PLINTH_RADIUS = 3.6;
const HALF_PI = Math.PI / 2;
const TAU = Math.PI * 2;
const IDLE_DRIFT_SPEED = 0.09;
const RELIC_BASE_Y = 0.07;
const RELIC_SCALE = 1.2;
const PROJECT_INDICES: readonly ProjectIndex[] = [0, 1, 2, 3];

const PROJECT_IDS: Record<ProjectIndex, ProjectId> = {
  0: 'aircast',
  1: 'fraudshield',
  2: 'helpdesk',
  3: 'aegis',
};

const RELIC_ACCENT_HEX: Record<ProjectIndex, string> = {
  0: '#38BDF8',
  1: '#E11D48',
  2: '#F59E0B',
  3: '#F59E0B',
};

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

// Preload all 4 exhibition relics with Meshopt decoder
useGLTF.preload(RELIC_MODEL_URLS[0], true, false, extendMeshoptLoader);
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
  cloned: THREE.Object3D;
  clonedMaterials: THREE.Material[];
  morphBindings: MorphBinding[];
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
 * Low-profile open-center basalt plinth ring so the etched arena floor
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
 * Sleek flush recessed docking ring (height: 0.08, outer radius: 0.78)
 * so each relic's own Blender Plinth_Base (Y = 0) docks cleanly onto y ~ 0.07.
 */
function buildDockingRingGeometry(): THREE.LatheGeometry {
  const profile = [
    new THREE.Vector2(0.0, 0.004),
    new THREE.Vector2(0.78, 0.004),
    new THREE.Vector2(0.78, 0.056),
    new THREE.Vector2(0.745, 0.084),
    new THREE.Vector2(0.64, 0.084),
    new THREE.Vector2(0.605, 0.068),
    new THREE.Vector2(0.0, 0.068),
  ];
  const geo = new THREE.LatheGeometry(profile, 64);
  geo.computeVertexNormals();
  return geo;
}

function prepareNormalizedRelic(sourceScene: THREE.Group): PreparedRelicAsset {
  const root = new THREE.Group();
  const cloned = sourceScene.clone(true);
  root.add(cloned);

  const morphBindings: MorphBinding[] = [];
  const clonedMaterials: THREE.Material[] = [];

  // Isolate materials per instance so cached GLTF template state is never mutated
  cloned.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;

      if (Array.isArray(obj.material)) {
        const nextMats = obj.material.map((m) => {
          const matClone = m.clone();
          clonedMaterials.push(matClone);
          return matClone;
        });
        obj.material = nextMats;
      } else if (obj.material) {
        const matClone = obj.material.clone();
        clonedMaterials.push(matClone);
        obj.material = matClone;
      }

      if (obj.morphTargetDictionary && obj.morphTargetInfluences) {
        const waveShiftIndex = obj.morphTargetDictionary.WaveShift;
        if (typeof waveShiftIndex === 'number') {
          morphBindings.push({ mesh: obj, waveShiftIndex });
        }
      }
    }
  });

  cloned.scale.setScalar(RELIC_SCALE);
  root.updateMatrixWorld(true);

  // Align horizontal center and bottom seam using Plinth_Base when present so asymmetric
  // holographic anchors stay centered over the docking ring.
  const plinthBase = cloned.getObjectByName('Plinth_Base');
  const alignBox = new THREE.Box3().setFromObject(plinthBase ?? cloned);
  const alignCenter = new THREE.Vector3();
  alignBox.getCenter(alignCenter);

  cloned.position.x -= alignCenter.x;
  cloned.position.z -= alignCenter.z;
  cloned.position.y -= alignBox.min.y;

  return { scene: root, cloned, clonedMaterials, morphBindings };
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
      for (const mat of prepared.clonedMaterials) {
        mat.dispose();
      }
    };
  }, [index, onPrepared, prepared]);

  return (
    <>
      <primitive object={prepared.scene} />
      <RelicAttachments
        projectId={PROJECT_IDS[index]}
        clonedScene={prepared.cloned}
        isFront={index === 0}
        isHovered={false}
      />
    </>
  );
}

/**
 * Interactive 4-station exhibition rotunda centered at (0, 0, -15.5) with
 * front spotlight anchor at (0, 1.35, -11.9). Features flush recessed docking
 * rings, Meshopt GLB relics with anchored holographic rigs, hover-brake,
 * drag/swipe inertia, and close-up relic orbit spin during inspection.
 */
export function RelicRotunda() {
  const gl = useThree((state) => state.gl);
  const turntableRef = useRef<THREE.Group>(null);
  const relicGroupRefs = useRef<(THREE.Group | null)[]>([null, null, null, null]);
  const relicSpinRefs = useRef<(THREE.Group | null)[]>([null, null, null, null]);
  const dockingGrooveMatRefs = useRef<(THREE.MeshStandardMaterial | null)[]>([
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
    const dockingRing = buildDockingRingGeometry();
    return { plinthRing, dockingRing };
  }, []);

  useEffect(() => {
    return () => {
      geometries.plinthRing.dispose();
      geometries.dockingRing.dispose();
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
    const nextSnapAngle = baseAngle - delta * HALF_PI;
    snapTargetRef.current = nextSnapAngle;
    const nextSlot = Math.round(-nextSnapAngle / HALF_PI);
    const nextIdx = ((((nextSlot % 4) + 4) % 4) as ProjectIndex);
    if (lastActiveIndexRef.current !== nextIdx) {
      lastActiveIndexRef.current = nextIdx;
      setActiveProjectIndex(nextIdx);
    }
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
    let cleanMedia: (() => void) | undefined;
    try {
      if (typeof window.matchMedia === 'function') {
        const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
        const syncMotion = () => {
          prefersReducedMotionRef.current = Boolean(mq?.matches);
        };
        syncMotion();
        if (typeof mq.addEventListener === 'function') {
          mq.addEventListener('change', syncMotion);
          cleanMedia = () => mq.removeEventListener('change', syncMotion);
        } else {
          mq.addListener?.(syncMotion);
          cleanMedia = () => mq.removeListener?.(syncMotion);
        }
      }
    } catch {
      prefersReducedMotionRef.current = false;
    }
    return () => {
      cleanMedia?.();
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
            const snappedProject = ((((Math.round(-snapIdx) % 4) + 4) % 4) as ProjectIndex);
            if (lastActiveIndexRef.current !== snappedProject) {
              lastActiveIndexRef.current = snappedProject;
              setActiveProjectIndex(snappedProject);
            }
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
        const allowVerticalInInspection =
          g.isInspectionDrag || sanctuaryStore.inspectedProjectId !== null;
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

    // Active front station detection
    let bestIdx: ProjectIndex = lastActiveIndexRef.current;
    let bestCos = -2;
    for (const idx of PROJECT_INDICES) {
      const c = Math.cos(slotBaseAngle(idx) + angleRef.current);
      if (c > bestCos) {
        bestCos = c;
        bestIdx = idx;
      }
    }
    if (snapTargetRef.current === null && bestCos > 0.72 && bestIdx !== lastActiveIndexRef.current) {
      lastActiveIndexRef.current = bestIdx;
      setActiveProjectIndex(bestIdx);
    }

    const elapsed = state.clock.elapsedTime;

    for (const idx of PROJECT_INDICES) {
      const isRelicHovered = hoveredRelicRef.current === idx;
      const isFront = bestIdx === idx && bestCos > 0.72;

      hoverLiftRefs.current[idx] = THREE.MathUtils.damp(
        hoverLiftRefs.current[idx],
        isRelicHovered && !isInspecting ? 1 : 0,
        reduced ? 22 : 10,
        dt,
      );

      const targetRim = isFront && isInspecting ? 1.0 : isRelicHovered ? 0.92 : isFront ? 0.55 : 0.1;
      hoverRimRefs.current[idx] = THREE.MathUtils.damp(
        hoverRimRefs.current[idx],
        targetRim,
        reduced ? 22 : 8,
        dt,
      );

      const grooveMat = dockingGrooveMatRefs.current[idx];
      if (grooveMat) {
        grooveMat.emissiveIntensity = 0.18 + hoverRimRefs.current[idx] * 1.45;
        grooveMat.emissive.set(
          isFront || isRelicHovered ? RELIC_ACCENT_HEX[idx] : '#C69B6D',
        );
      }

      const relicGroup = relicGroupRefs.current[idx];
      if (relicGroup) {
        relicGroup.position.y = RELIC_BASE_Y + hoverLiftRefs.current[idx] * 0.035;
      }

      const spinGroup = relicSpinRefs.current[idx];
      if (spinGroup) {
        if (isFront) {
          spinGroup.rotation.y = inspectSpinYRef.current;
          spinGroup.rotation.x = inspectTiltXRef.current;
        } else {
          spinGroup.rotation.y = THREE.MathUtils.damp(spinGroup.rotation.y, 0, 7.0, dt);
          spinGroup.rotation.x = THREE.MathUtils.damp(spinGroup.rotation.x, 0, 7.0, dt);
        }
      }

      // Preserve optional WaveShift morph animation if present in template
      const asset = relicAssetsRef.current[idx];
      if (asset && idx === 0 && asset.morphBindings.length > 0) {
        const wavePhase = reduced ? 0 : 0.5 + 0.5 * Math.sin(elapsed * 1.15);
        for (const binding of asset.morphBindings) {
          binding.mesh.morphTargetInfluences?.splice(binding.waveShiftIndex, 1, wavePhase);
        }
      }
    }
  });

  return (
    <group position={ROTUNDA_CENTER}>
      {/* Open-center turntable plinth ring + 4 flush recessed docking rings */}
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

        {/* 4 Flush Recessed Docking Rings at exact 90 deg intervals */}
        {PROJECT_INDICES.map((idx) => {
          const theta = slotBaseAngle(idx);
          const x = Math.sin(theta) * PLINTH_RADIUS;
          const z = Math.cos(theta) * PLINTH_RADIUS;

          return (
            <group key={idx} position={[x, 0, z]} rotation={[0, theta, 0]}>
              {/* Sleek dark basalt-titanium recessed docking ring (height: 0.08, r: 0.78) */}
              <mesh geometry={geometries.dockingRing} castShadow receiveShadow>
                <meshStandardMaterial color="#232926" roughness={0.54} metalness={0.36} />
              </mesh>

              {/* Hairline brass / per-relic accent groove ring */}
              <mesh position={[0, 0.084, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.692, 0.007, 10, 64]} />
                <meshStandardMaterial
                  ref={(el) => {
                    dockingGrooveMatRefs.current[idx] = el;
                  }}
                  color="#C69B6D"
                  emissive="#C69B6D"
                  emissiveIntensity={0.22}
                  roughness={0.24}
                  metalness={0.88}
                />
              </mesh>

              {/* Inner brushed-titanium docking seat trim */}
              <mesh position={[0, 0.07, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.59, 0.006, 8, 48]} />
                <meshStandardMaterial color="#3A423E" roughness={0.35} metalness={0.75} />
              </mesh>

              {/* Generous invisible hit cylinder for effortless hover/click/drag */}
              <mesh
                position={[0, 1.05, 0]}
                onPointerDown={(e) => startPointerGesture(e, idx)}
                onPointerOver={(e) => handleRelicPointerOver(e, idx)}
                onPointerOut={(e) => handleRelicPointerOut(e, idx)}
              >
                <cylinderGeometry args={[0.84, 0.76, 2.05, 20]} />
                <meshBasicMaterial transparent opacity={0} depthWrite={false} />
              </mesh>

              {/* Loaded Blender GLB Relic docked cleanly into recessed ring at y = 0.07 */}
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
