import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import * as THREE from 'three';
import {
  blueprintAnchors,
  markSculptureInteracted,
  notifyBlueprintFrame,
  scrollStore,
  setCaptionLabel,
  setDraggingSculpture,
  setHoveredPart,
  THEME_PALETTES,
  toggleViewMode,
  triggerCalibrationPulse,
  type ApparatusPartId,
  type BlueprintAnchorId,
  type StudioTheme,
  type ViewMode,
} from '../lib/scrollStore';
import {
  createEmptyApparatusPose,
  resolveCaptionLabel,
  sampleApparatusPose,
  type PartPose,
} from './choreography';

const APPARATUS_MODEL_URL = '/models/hero-apparatus.glb';

const STRATUM_NAMES: readonly ApparatusPartId[] = [
  'Stratum_01',
  'Stratum_02',
  'Stratum_03',
  'Stratum_04',
];
const COLLAR_NAMES: readonly ApparatusPartId[] = [
  'Collar_01',
  'Collar_02',
  'Collar_03',
];
const RIB_NAMES: readonly ApparatusPartId[] = [
  'Rib_01',
  'Rib_02',
  'Rib_03',
  'Rib_04',
  'Rib_05',
];

const ALL_PART_IDS = new Set<ApparatusPartId>([
  'Stratum_01',
  'Stratum_02',
  'Stratum_03',
  'Stratum_04',
  'Collar_01',
  'Collar_02',
  'Collar_03',
  'Rib_01',
  'Rib_02',
  'Rib_03',
  'Rib_04',
  'Rib_05',
  'Core_Lens',
  'Core_Ring',
]);

// Calibrated physical material colors (Milestone 3 final alabaster & +10% Basalt edge match)
const TRAVERTINE_STONE = new THREE.Color('#F0ECE4');
const BASALT_STONE = new THREE.Color('#4A453F');
const TRAVERTINE_ACCENT = new THREE.Color('#B44B32');
const BASALT_ACCENT = new THREE.Color('#C69B6D');

const SRGB_A = { r: 0, g: 0, b: 0 };
const SRGB_B = { r: 0, g: 0, b: 0 };
const SCRATCH_DIM_COLOR = new THREE.Color();

function lerpColorSrgb(
  current: THREE.Color,
  target: THREE.Color,
  alpha: number,
): void {
  current.getRGB(SRGB_A, THREE.SRGBColorSpace);
  target.getRGB(SRGB_B, THREE.SRGBColorSpace);
  current.setRGB(
    THREE.MathUtils.lerp(SRGB_A.r, SRGB_B.r, alpha),
    THREE.MathUtils.lerp(SRGB_A.g, SRGB_B.g, alpha),
    THREE.MathUtils.lerp(SRGB_A.b, SRGB_B.b, alpha),
    THREE.SRGBColorSpace,
  );
}

const FALLBACK_MODEL_SIZE_KB = 441.2;

function getModelSizeKb(): Promise<number | null> {
  if (typeof performance !== 'undefined') {
    const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    const match = entries.find((entry) => entry.name.endsWith(APPARATUS_MODEL_URL));
    const bytes = match?.encodedBodySize || match?.transferSize;
    if (bytes && bytes > 0) {
      return Promise.resolve(Math.round((bytes / 1024) * 10) / 10);
    }
  }
  return Promise.resolve(FALLBACK_MODEL_SIZE_KB);
}

interface NodeRecord {
  object: THREE.Object3D;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  localCenter: THREE.Vector3;
  outerRadius: number;
}

interface MorphRecord {
  mesh: THREE.Mesh;
  ribFlexIdx: number;
}

interface PartMaterialRecord {
  mat: THREE.MeshStandardMaterial;
  kind: 'stone' | 'accent' | 'other';
  partId: ApparatusPartId | null;
}

interface PreparedApparatus {
  clonedScene: THREE.Group;
  nodes: Map<string, NodeRecord>;
  morphs: MorphRecord[];
  materials: PartMaterialRecord[];
  totalTriangles: number;
  maxMorphTargets: number;
}

function findPartId(obj: THREE.Object3D | null): ApparatusPartId | null {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (cur.name && ALL_PART_IDS.has(cur.name as ApparatusPartId)) {
      return cur.name as ApparatusPartId;
    }
    cur = cur.parent;
  }
  return null;
}

function classifyMaterial(
  matName: string,
  ownerName: string,
): 'stone' | 'accent' | 'other' {
  if (matName === 'StoneMat') return 'stone';
  if (matName === 'CoreAccentMat') return 'accent';

  const lowerMat = matName.toLowerCase();
  if (lowerMat.includes('stone') || lowerMat.includes('clay')) return 'stone';
  if (
    lowerMat.includes('accent') ||
    lowerMat.includes('core') ||
    lowerMat.includes('brass')
  ) {
    return 'accent';
  }

  const lowerOwner = ownerName.toLowerCase();
  if (lowerOwner.includes('core_lens') || lowerOwner.includes('core_ring')) {
    return 'accent';
  }

  return matName ? 'other' : 'stone';
}

function prepareApparatusScene(sourceScene: THREE.Group): PreparedApparatus {
  const clonedScene = sourceScene.clone(true);
  const nodes = new Map<string, NodeRecord>();
  const morphs: MorphRecord[] = [];
  const materials: PartMaterialRecord[] = [];

  let totalTriangles = 0;
  let maxMorphTargets = 0;

  clonedScene.traverse((child) => {
    if (child.name) {
      nodes.set(child.name, {
        object: child,
        basePos: child.position.clone(),
        baseRot: child.rotation.clone(),
        localCenter: new THREE.Vector3(),
        outerRadius: 0.25,
      });
    }

    if (!(child instanceof THREE.Mesh)) return;

    if (child.geometry) {
      const index = child.geometry.index;
      const pos = child.geometry.attributes.position;
      if (index) {
        totalTriangles += Math.floor(index.count / 3);
      } else if (pos) {
        totalTriangles += Math.floor(pos.count / 3);
      }
    }

    if (child.morphTargetInfluences && child.morphTargetInfluences.length > 0) {
      maxMorphTargets = Math.max(maxMorphTargets, child.morphTargetInfluences.length);
      const dict = child.morphTargetDictionary ?? {};
      const ribFlexIdx = dict.RibFlex ?? dict.ribFlex ?? 0;
      morphs.push({ mesh: child, ribFlexIdx });
    }

    const partId = findPartId(child);

    // Clone material per mesh (sharing GLB textures) so hovering any piece highlights ONLY that piece
    const cloneForPart = (orig: THREE.Material): THREE.MeshStandardMaterial => {
      const stdMat =
        orig instanceof THREE.MeshStandardMaterial
          ? orig.clone()
          : new THREE.MeshStandardMaterial({
              color: new THREE.Color(THEME_PALETTES[scrollStore.theme].sculptureBase),
              roughness: 0.78,
              metalness: 0.04,
            });

      const kind = classifyMaterial(stdMat.name, child.name);
      if (kind === 'stone') {
        stdMat.color.copy(
          scrollStore.theme === 'basalt' ? BASALT_STONE : TRAVERTINE_STONE,
        );
      } else if (kind === 'accent') {
        stdMat.color.copy(
          scrollStore.theme === 'basalt' ? BASALT_ACCENT : TRAVERTINE_ACCENT,
        );
        stdMat.roughness = scrollStore.theme === 'basalt' ? 0.48 : 0.5;
        stdMat.metalness = 0.72;
      }

      materials.push({ mat: stdMat, kind, partId });
      return stdMat;
    };

    if (Array.isArray(child.material)) {
      child.material = child.material.map(cloneForPart);
    } else if (child.material) {
      child.material = cloneForPart(child.material);
    } else {
      const fallback = new THREE.MeshStandardMaterial({
        color:
          scrollStore.theme === 'basalt'
            ? BASALT_STONE.clone()
            : TRAVERTINE_STONE.clone(),
        roughness: 0.78,
        metalness: 0.02,
      });
      child.material = fallback;
      materials.push({ mat: fallback, kind: 'stone', partId });
    }
  });

  // Compute exact resting local bounding-box centroids & outer edge radii for 3D->2D projection
  clonedScene.updateMatrixWorld(true);
  const tempBox = new THREE.Box3();
  const tempCenter = new THREE.Vector3();
  const tempSize = new THREE.Vector3();

  for (const [, rec] of nodes) {
    tempBox.setFromObject(rec.object);
    if (!tempBox.isEmpty()) {
      tempBox.getCenter(tempCenter);
      rec.object.worldToLocal(tempCenter);
      rec.localCenter.copy(tempCenter);
      tempBox.getSize(tempSize);
      rec.outerRadius = Math.max(tempSize.x, tempSize.z) * 0.46;
    }
  }

  return {
    clonedScene,
    nodes,
    morphs,
    materials,
    totalTriangles,
    maxMorphTargets,
  };
}

function matchesToolboxTarget(
  partId: ApparatusPartId | null,
  target: BlueprintAnchorId | null,
): boolean {
  if (!partId || !target) return false;
  switch (target) {
    case 'stratum_04':
      return partId === 'Stratum_04';
    case 'stratum_03':
      return partId === 'Stratum_03';
    case 'core':
      return partId === 'Core_Lens' || partId === 'Core_Ring';
    case 'stratum_02':
      return (
        partId === 'Stratum_02' ||
        partId === 'Collar_01' ||
        partId === 'Collar_02' ||
        partId === 'Collar_03'
      );
    case 'stratum_01':
      return partId === 'Stratum_01';
    case 'rib':
      return (
        partId === 'Rib_01' ||
        partId === 'Rib_02' ||
        partId === 'Rib_03' ||
        partId === 'Rib_04' ||
        partId === 'Rib_05'
      );
  }
}

function mapToolboxTargetToPart(
  target: BlueprintAnchorId | null,
): ApparatusPartId | null {
  switch (target) {
    case 'stratum_04':
      return 'Stratum_04';
    case 'stratum_03':
      return 'Stratum_03';
    case 'core':
      return 'Core_Lens';
    case 'stratum_02':
      return 'Stratum_02';
    case 'stratum_01':
      return 'Stratum_01';
    case 'rib':
      return 'Rib_03';
    default:
      return null;
  }
}

function dampNodePose(
  record: NodeRecord | undefined,
  poseOffset: PartPose,
  extraDx: number,
  extraDy: number,
  extraDz: number,
  lambda: number,
  dt: number,
): void {
  if (!record) return;
  const { object, basePos, baseRot } = record;
  object.position.x = THREE.MathUtils.damp(
    object.position.x,
    basePos.x + poseOffset.dx + extraDx,
    lambda,
    dt,
  );
  object.position.y = THREE.MathUtils.damp(
    object.position.y,
    basePos.y + poseOffset.dy + extraDy,
    lambda,
    dt,
  );
  object.position.z = THREE.MathUtils.damp(
    object.position.z,
    basePos.z + poseOffset.dz + extraDz,
    lambda,
    dt,
  );
  object.rotation.x = THREE.MathUtils.damp(
    object.rotation.x,
    baseRot.x + poseOffset.rx,
    lambda,
    dt,
  );
  object.rotation.y = THREE.MathUtils.damp(
    object.rotation.y,
    baseRot.y + poseOffset.ry,
    lambda,
    dt,
  );
  object.rotation.z = THREE.MathUtils.damp(
    object.rotation.z,
    baseRot.z + poseOffset.rz,
    lambda,
    dt,
  );
}

function dampMorphTargets(
  morphs: MorphRecord[],
  targetFlex: number,
  lambda: number,
  dt: number,
): void {
  const clamped = THREE.MathUtils.clamp(targetFlex, 0, 1);
  for (const morph of morphs) {
    const influences = morph.mesh.morphTargetInfluences;
    if (!influences) continue;
    if (morph.ribFlexIdx >= 0 && morph.ribFlexIdx < influences.length) {
      influences[morph.ribFlexIdx] = THREE.MathUtils.damp(
        influences[morph.ribFlexIdx],
        clamped,
        lambda,
        dt,
      );
    }
  }
}

function dampApparatusMaterials(
  materials: PartMaterialRecord[],
  hoverWeights: Record<string, number>,
  toolboxSpotlightWeight: number,
  isBasalt: boolean,
  targetEnv: number,
  projectAccentGlow: number,
  pulseGlow: number,
  breathGlow: number,
  dt: number,
): void {
  const colorAlpha = Math.min(1, dt * 6);
  const targetStone = isBasalt ? BASALT_STONE : TRAVERTINE_STONE;
  const targetAccent = isBasalt ? BASALT_ACCENT : TRAVERTINE_ACCENT;
  const targetAccentRoughness = isBasalt ? 0.48 : 0.5;

  for (const entry of materials) {
    const { mat, kind, partId } = entry;
    const hoverW = partId ? (hoverWeights[partId] ?? 0) : 0;
    const dimFactor = toolboxSpotlightWeight * (1 - hoverW);

    if (kind === 'stone') {
      // Non-selected stone softens gently (~14%) during Beat 3 cross-spotlight
      SCRATCH_DIM_COLOR.copy(targetStone).multiplyScalar(1 - dimFactor * 0.14);
      lerpColorSrgb(mat.color, SCRATCH_DIM_COLOR, colorAlpha);
      lerpColorSrgb(mat.emissive, targetAccent, colorAlpha);
      mat.emissiveIntensity = THREE.MathUtils.damp(
        mat.emissiveIntensity,
        hoverW * (isBasalt ? 0.14 : 0.08),
        7.5,
        dt,
      );
      mat.envMapIntensity = THREE.MathUtils.damp(
        mat.envMapIntensity,
        targetEnv * (1 + hoverW * 0.28 - dimFactor * 0.16),
        4.5,
        dt,
      );
    } else if (kind === 'accent') {
      lerpColorSrgb(mat.color, targetAccent, colorAlpha);
      lerpColorSrgb(mat.emissive, targetAccent, colorAlpha);
      mat.roughness = THREE.MathUtils.damp(mat.roughness, targetAccentRoughness, 5.0, dt);
      mat.metalness = 0.72;
      const isCore = partId === 'Core_Lens' || partId === 'Core_Ring';
      const isCollar =
        partId === 'Collar_01' || partId === 'Collar_02' || partId === 'Collar_03';
      const breathCatch = isCore || isCollar ? breathGlow : 0;
      const targetEmissive =
        projectAccentGlow +
        hoverW * 0.18 +
        (isCore ? pulseGlow : pulseGlow * 0.25) +
        breathCatch;
      mat.emissiveIntensity = THREE.MathUtils.damp(
        mat.emissiveIntensity,
        targetEmissive,
        6.5,
        dt,
      );
      mat.envMapIntensity = THREE.MathUtils.damp(
        mat.envMapIntensity,
        targetEnv * (1.15 + hoverW * 0.3 - dimFactor * 0.12),
        4.5,
        dt,
      );
    } else {
      lerpColorSrgb(mat.emissive, targetAccent, colorAlpha);
      mat.emissiveIntensity = THREE.MathUtils.damp(
        mat.emissiveIntensity,
        hoverW * 0.12,
        7.5,
        dt,
      );
      mat.envMapIntensity = THREE.MathUtils.damp(
        mat.envMapIntensity,
        targetEnv * (1 - dimFactor * 0.15),
        4.5,
        dt,
      );
    }
  }
}

function updatePartWeights(
  hoverWeights: Record<string, number>,
  hoveredPart: ApparatusPartId | null,
  hoveredToolboxTarget: BlueprintAnchorId | null,
  dt: number,
): void {
  for (const part of ALL_PART_IDS) {
    const isMatch =
      hoveredPart === part || matchesToolboxTarget(part, hoveredToolboxTarget);
    const target = isMatch ? 1 : 0;
    hoverWeights[part] = THREE.MathUtils.damp(hoverWeights[part] ?? 0, target, 8.5, dt);
  }
}

function updateMagneticRibs(
  prepared: PreparedApparatus,
  ribMagnetic: number[],
  camera: THREE.Camera,
  pointerNdcX: number,
  pointerNdcY: number,
  enabled: boolean,
  scratchVec: THREE.Vector3,
  dt: number,
): number {
  let maxMagnetic = 0;

  if (!enabled) {
    for (let i = 0; i < RIB_NAMES.length; i++) {
      ribMagnetic[i] = THREE.MathUtils.damp(ribMagnetic[i], 0, 5.5, dt);
    }
    return 0;
  }

  const scores: { idx: number; prox: number }[] = [];
  for (let i = 0; i < RIB_NAMES.length; i++) {
    const rec = prepared.nodes.get(RIB_NAMES[i]);
    if (!rec) {
      scores.push({ idx: i, prox: 0 });
      continue;
    }
    scratchVec.copy(rec.localCenter).applyMatrix4(rec.object.matrixWorld);
    scratchVec.project(camera);
    const dist = Math.hypot(scratchVec.x - pointerNdcX, scratchVec.y - pointerNdcY);
    const prox = dist < 0.28 ? Math.pow(1 - dist / 0.28, 1.4) : 0;
    scores.push({ idx: i, prox });
  }

  scores.sort((a, b) => b.prox - a.prox);
  const topTwo = new Set<number>();
  if (scores[0] && scores[0].prox > 0.01) topTwo.add(scores[0].idx);
  if (scores[1] && scores[1].prox > 0.01) topTwo.add(scores[1].idx);

  for (let i = 0; i < RIB_NAMES.length; i++) {
    const entry = scores.find((s) => s.idx === i);
    const target = topTwo.has(i) && entry ? entry.prox : 0;
    ribMagnetic[i] = THREE.MathUtils.damp(ribMagnetic[i], target, 6.2, dt);
    if (ribMagnetic[i] > maxMagnetic) maxMagnetic = ribMagnetic[i];
  }

  return maxMagnetic;
}

const PROJ_CAM_RIGHT = new THREE.Vector3();
const PROJ_WORLD = new THREE.Vector3();
const PROJ_NDC = new THREE.Vector3();

function projectBlueprintAnchor(
  node: NodeRecord | undefined,
  stageScale: number,
  camera: THREE.Camera,
  width: number,
  height: number,
  outId: BlueprintAnchorId,
): void {
  const anchor = blueprintAnchors[outId];
  if (!node) {
    anchor.visible = false;
    return;
  }

  PROJ_WORLD.copy(node.localCenter).applyMatrix4(node.object.matrixWorld);
  PROJ_WORLD.addScaledVector(PROJ_CAM_RIGHT, node.outerRadius * stageScale);
  PROJ_NDC.copy(PROJ_WORLD).project(camera);

  anchor.x = (PROJ_NDC.x * 0.5 + 0.5) * width;
  anchor.y = (-PROJ_NDC.y * 0.5 + 0.5) * height;
  anchor.visible = PROJ_NDC.z >= -1 && PROJ_NDC.z < 1;
}

function updateBlueprintProjections(
  prepared: PreparedApparatus,
  stageGroup: THREE.Group,
  camera: THREE.Camera,
  width: number,
  height: number,
): void {
  stageGroup.updateMatrixWorld(true);
  camera.updateMatrixWorld();
  PROJ_CAM_RIGHT.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
  const stageScale = stageGroup.scale.x;

  projectBlueprintAnchor(
    prepared.nodes.get('Stratum_04'),
    stageScale,
    camera,
    width,
    height,
    'stratum_04',
  );
  projectBlueprintAnchor(
    prepared.nodes.get('Stratum_03'),
    stageScale,
    camera,
    width,
    height,
    'stratum_03',
  );
  projectBlueprintAnchor(
    prepared.nodes.get('Core_Lens'),
    stageScale,
    camera,
    width,
    height,
    'core',
  );
  projectBlueprintAnchor(
    prepared.nodes.get('Stratum_02'),
    stageScale,
    camera,
    width,
    height,
    'stratum_02',
  );
  projectBlueprintAnchor(
    prepared.nodes.get('Stratum_01'),
    stageScale,
    camera,
    width,
    height,
    'stratum_01',
  );

  // Dynamically select whichever Rib_01..05 currently extends farthest right in screen view
  let bestX = -Infinity;
  let bestY = 0;
  let bestVisible = false;

  for (let i = 0; i < RIB_NAMES.length; i++) {
    const rec = prepared.nodes.get(RIB_NAMES[i]);
    if (!rec) continue;
    PROJ_WORLD.copy(rec.localCenter).applyMatrix4(rec.object.matrixWorld);
    PROJ_WORLD.addScaledVector(PROJ_CAM_RIGHT, rec.outerRadius * stageScale);
    PROJ_NDC.copy(PROJ_WORLD).project(camera);

    const visible = PROJ_NDC.z >= -1 && PROJ_NDC.z < 1;
    if (visible && PROJ_NDC.x > bestX) {
      bestX = PROJ_NDC.x;
      bestY = PROJ_NDC.y;
      bestVisible = true;
    }
  }

  const ribAnchor = blueprintAnchors.rib;
  if (bestVisible) {
    ribAnchor.x = (bestX * 0.5 + 0.5) * width;
    ribAnchor.y = (-bestY * 0.5 + 0.5) * height;
    ribAnchor.visible = true;
  } else {
    ribAnchor.visible = false;
  }

  notifyBlueprintFrame();
}

function getDesktopHorizontalOffset(progress: number): number {
  const anchors = [1.26, 1.18, 1.3, 1.14, 1.24];
  const scaled = THREE.MathUtils.clamp(progress, 0, 1) * 4;
  const idx = Math.min(3, Math.floor(scaled));
  const u = scaled - idx;
  const smoothU = u * u * (3 - 2 * u);
  return THREE.MathUtils.lerp(anchors[idx], anchors[idx + 1], smoothU);
}

interface DragState {
  active: boolean;
  isDragging: boolean;
  isDesktopFine: boolean;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  travel: number;
  startPart: ApparatusPartId | null;
  targetYaw: number;
  targetPitch: number;
  currentYaw: number;
  currentPitch: number;
  velYaw: number;
  velPitch: number;
  holdTimer: number;
  releaseProgress: number;
}

interface PulseState {
  lastNonce: number;
  active: boolean;
  clock: number;
}

interface BreathState {
  elapsedSinceMount: number;
  active: boolean;
  clock: number;
  finished: boolean;
}

interface SculptureStageProps {
  theme: StudioTheme;
  viewMode: ViewMode;
}

export function SculptureStage({ theme, viewMode }: SculptureStageProps) {
  const stageGroupRef = useRef<THREE.Group>(null);
  const preparedRef = useRef<PreparedApparatus | null>(null);
  const fpsAccumRef = useRef({ frames: 0, elapsed: 0, totalTime: 0 });
  const lagVelRef = useRef(0);
  const spotlightWeightRef = useRef(0);
  const hoverWeightsRef = useRef<Record<string, number>>({});
  const ribMagneticRef = useRef<number[]>([0, 0, 0, 0, 0]);
  const scratchVecRef = useRef(new THREE.Vector3());
  const poseScratch = useMemo(() => createEmptyApparatusPose(), []);
  const lookAtScratch = useMemo(() => new THREE.Vector3(), []);
  const cleanupListenersRef = useRef<(() => void) | null>(null);

  const dragRef = useRef<DragState>({
    active: false,
    isDragging: false,
    isDesktopFine: true,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    travel: 0,
    startPart: null,
    targetYaw: 0,
    targetPitch: 0,
    currentYaw: 0,
    currentPitch: 0,
    velYaw: 0,
    velPitch: 0,
    holdTimer: 0,
    releaseProgress: 0,
  });

  const pulseRef = useRef<PulseState>({
    lastNonce: scrollStore.pulseNonce,
    active: false,
    clock: 0,
  });

  const breathRef = useRef<BreathState>({
    elapsedSinceMount: 0,
    active: false,
    clock: 0,
    finished: scrollStore.calibrationBreathDone,
  });

  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const { size } = useThree();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const { scene } = useGLTF(APPARATUS_MODEL_URL, false, false, (loader) => {
    loader.setMeshoptDecoder(
      MeshoptDecoder as unknown as Parameters<typeof loader.setMeshoptDecoder>[0],
    );
  });

  const prepared = useMemo(() => prepareApparatusScene(scene), [scene]);

  useEffect(() => {
    preparedRef.current = prepared;
    scrollStore.modelStats.triangles = prepared.totalTriangles;
    scrollStore.modelStats.morphTargets = prepared.maxMorphTargets;

    getModelSizeKb().then((kb) => {
      if (kb !== null) {
        scrollStore.modelStats.fileSizeKb = kb;
      }
    });

    return () => {
      preparedRef.current = null;
      for (const entry of prepared.materials) entry.mat.dispose();
    };
  }, [prepared]);

  useEffect(() => {
    return () => {
      cleanupListenersRef.current?.();
      if (typeof document !== 'undefined') {
        document.body.style.cursor = '';
      }
      setHoveredPart(null);
      setDraggingSculpture(false);
    };
  }, []);

  const updateHoverCursor = (part: ApparatusPartId | null) => {
    if (typeof document === 'undefined') return;
    if (dragRef.current.isDragging) {
      document.body.style.cursor = 'grabbing';
      return;
    }
    if (!part) {
      document.body.style.cursor = '';
      return;
    }
    const isDesktopFine =
      typeof window !== 'undefined' &&
      window.innerWidth >= 1024 &&
      window.matchMedia('(pointer: fine)').matches;
    if (!isDesktopFine || part === 'Core_Lens' || part === 'Core_Ring') {
      document.body.style.cursor = 'pointer';
    } else {
      document.body.style.cursor = 'grab';
    }
  };

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const part = findPartId(e.object);
    setHoveredPart(part);
    updateHoverCursor(part);
  };

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const part = findPartId(e.object);
    if (part !== scrollStore.hoveredPart) {
      setHoveredPart(part);
      updateHoverCursor(part);
    }
  };

  const handlePointerOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const stillOnApparatus = e.intersections.some(
      (hit) => findPartId(hit.object) !== null,
    );
    if (!stillOnApparatus && !dragRef.current.isDragging) {
      setHoveredPart(null);
      updateHoverCursor(null);
    }
  };

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.nativeEvent instanceof MouseEvent && e.button !== 0) return;
    e.stopPropagation();

    if (typeof window === 'undefined') return;

    const isDesktopFine =
      window.innerWidth >= 1024 && window.matchMedia('(pointer: fine)').matches;
    const drag = dragRef.current;
    drag.active = true;
    drag.isDragging = false;
    drag.isDesktopFine = isDesktopFine;
    drag.startX = e.clientX;
    drag.startY = e.clientY;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    drag.travel = 0;
    drag.startPart = findPartId(e.object);

    if (isDesktopFine) {
      document.body.style.cursor = 'grabbing';
    }

    const onWindowMove = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d.active) return;

      const dx = ev.clientX - d.lastX;
      const dy = ev.clientY - d.lastY;
      d.lastX = ev.clientX;
      d.lastY = ev.clientY;
      d.travel += Math.hypot(dx, dy);

      if (d.isDesktopFine && d.travel > 3) {
        if (!d.isDragging) {
          d.isDragging = true;
          setDraggingSculpture(true);
          markSculptureInteracted();
        }
        d.targetYaw = THREE.MathUtils.clamp(d.targetYaw + dx * 0.0085, -Math.PI, Math.PI);
        d.targetPitch = THREE.MathUtils.clamp(d.targetPitch + dy * 0.0065, -0.55, 0.55);
        d.velYaw = THREE.MathUtils.clamp(dx * 0.35, -4, 4);
        d.velPitch = THREE.MathUtils.clamp(dy * 0.25, -2.5, 2.5);
      }
    };

    const onWindowUp = () => {
      cleanupListenersRef.current?.();
      cleanupListenersRef.current = null;

      const d = dragRef.current;
      if (!d.active) return;
      d.active = false;

      if (d.isDragging) {
        d.isDragging = false;
        setDraggingSculpture(false);
        d.holdTimer = 1.4;
        d.releaseProgress = scrollStore.progress;
      } else if (!d.isDesktopFine) {
        if (d.travel < 8) {
          toggleViewMode();
          triggerCalibrationPulse();
        }
      } else if (
        d.travel < 5 &&
        (d.startPart === 'Core_Lens' || d.startPart === 'Core_Ring')
      ) {
        triggerCalibrationPulse();
        toggleViewMode();
      }

      updateHoverCursor(scrollStore.hoveredPart);
    };

    cleanupListenersRef.current?.();
    window.addEventListener('pointermove', onWindowMove, { passive: true });
    window.addEventListener('pointerup', onWindowUp);
    window.addEventListener('pointercancel', onWindowUp);

    cleanupListenersRef.current = () => {
      window.removeEventListener('pointermove', onWindowMove);
      window.removeEventListener('pointerup', onWindowUp);
      window.removeEventListener('pointercancel', onWindowUp);
    };
  };

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);

    // Sample FPS smoothly for debug inspector without React re-renders
    fpsAccumRef.current.frames += 1;
    fpsAccumRef.current.elapsed += delta;
    fpsAccumRef.current.totalTime += dt;
    if (fpsAccumRef.current.elapsed >= 0.4) {
      scrollStore.fps = Math.round(fpsAccumRef.current.frames / fpsAccumRef.current.elapsed);
      fpsAccumRef.current.frames = 0;
      fpsAccumRef.current.elapsed = 0;
    }

    const p = scrollStore.progress;
    const activeProject = scrollStore.selectedProjectId ?? scrollStore.hoveredProjectId;
    const hoveredPart = scrollStore.hoveredPart;
    const hoveredToolboxTarget = scrollStore.hoveredToolboxTarget;

    // Discrete caption sync (direct 3D part probe or toolbox probe > project > viewMode > act)
    const effectiveProbePart = hoveredPart ?? mapToolboxTargetToPart(hoveredToolboxTarget);
    const nextCaption = resolveCaptionLabel(
      scrollStore.activeAct,
      activeProject,
      viewMode,
      effectiveProbePart,
    );
    setCaptionLabel(nextCaption);

    const isDesktop = size.width >= 1024;
    const isMobile = size.width < 768;
    const isBasalt = theme === 'basalt';
    const isExploded = viewMode === 'exploded';
    const mobileRecede = isMobile ? THREE.MathUtils.smoothstep(p, 0.14, 0.34) : 0;

    // Act IV elevated 3/4 architectural blueprint camera weight
    const act4Weight =
      !isMobile && !activeProject
        ? THREE.MathUtils.smoothstep(p, 0.6, 0.72) *
          (1 - THREE.MathUtils.smoothstep(p, 0.82, 0.92))
        : 0;

    // Act V Contact pull-back weight (generous top/bottom margin, zero cropping)
    const act5Weight = !isMobile ? THREE.MathUtils.smoothstep(p, 0.84, 0.97) : 0;

    // Sample 5-act + project-reactive + exploded-overlay apparatus pose
    const pose = sampleApparatusPose(
      p,
      viewMode,
      activeProject,
      fpsAccumRef.current.totalTime,
      reducedMotion,
      poseScratch,
    );

    // Beat 1 — Hero "Calibration Breath": single 1.8s unhurried pulse ~1.2s after mount
    const breath = breathRef.current;
    let breathEnvelope = 0;
    if (!breath.finished) {
      if (
        reducedMotion ||
        p > 0.02 ||
        scrollStore.hasInteractedWithSculpture ||
        scrollStore.activeAct !== 0 ||
        viewMode !== 'assembled'
      ) {
        breath.active = false;
        breath.finished = true;
        scrollStore.calibrationBreathDone = true;
      } else if (!breath.active) {
        breath.elapsedSinceMount += dt;
        if (breath.elapsedSinceMount >= 1.2) {
          breath.active = true;
          breath.clock = 0;
        }
      } else {
        breath.clock += dt;
        const u = Math.min(1, breath.clock / 1.8);
        breathEnvelope = 0.5 - 0.5 * Math.cos(u * Math.PI * 2);
        if (u >= 1) {
          breath.active = false;
          breath.finished = true;
          scrollStore.calibrationBreathDone = true;
        }
      }
    }

    // Core Click Calibration Pulse envelope (harmonic wave radiating outward)
    const pulse = pulseRef.current;
    if (scrollStore.pulseNonce !== pulse.lastNonce) {
      pulse.lastNonce = scrollStore.pulseNonce;
      pulse.active = true;
      pulse.clock = 0;
    }

    let pulseRibFlex = 0;
    let pulseCoreGlow = 0;
    if (pulse.active) {
      pulse.clock += dt;
      const t = pulse.clock;
      pulseRibFlex =
        Math.sin(Math.min(1, t / 0.85) * Math.PI) * Math.exp(-t * 1.4) * 0.85;
      pulseCoreGlow = Math.exp(-t * 4.2) * 0.45;
      if (t > 1.25) {
        pulse.active = false;
      }
    }

    // Scroll-Velocity Physical Lag across Stratum_01..04
    const clampedVel = THREE.MathUtils.clamp(scrollStore.velocity, -35, 35);
    lagVelRef.current = THREE.MathUtils.damp(lagVelRef.current, clampedVel, 6.0, dt);
    const lagFactors = [-0.0028, -0.001, 0.0014, 0.0032];

    const activePrepared = preparedRef.current;
    if (!activePrepared) return;

    // Beat 3 cross-spotlight + direct 3D raycast hover weights
    spotlightWeightRef.current = THREE.MathUtils.damp(
      spotlightWeightRef.current,
      hoveredToolboxTarget !== null ? 1 : 0,
      7.5,
      dt,
    );
    const hoverWeights = hoverWeightsRef.current;
    updatePartWeights(hoverWeights, hoveredPart, hoveredToolboxTarget, dt);

    // Soft Magnetic Rib Yield (desktop hover proximity without dragging)
    const drag = dragRef.current;
    const maxMagneticRib = updateMagneticRibs(
      activePrepared,
      ribMagneticRef.current,
      state.camera,
      state.pointer.x,
      state.pointer.y,
      isDesktop && !drag.isDragging && !reducedMotion,
      scratchVecRef.current,
      dt,
    );

    const breathOffsets = [-0.09, -0.03, 0.03, 0.09];

    // Damp individual articulated nodes
    for (let i = 0; i < STRATUM_NAMES.length; i++) {
      const partName = STRATUM_NAMES[i];
      const hoverLift = (hoverWeights[partName] ?? 0) * 0.06;
      const breathLift = breathOffsets[i] * breathEnvelope;
      const pulseRipple = pulse.active
        ? Math.sin(Math.max(0, pulse.clock - i * 0.08) * 11) *
          Math.exp(-pulse.clock * 3.8) *
          0.045
        : 0;
      const velocityLag = THREE.MathUtils.clamp(
        lagVelRef.current * lagFactors[i],
        -0.055,
        0.055,
      );
      dampNodePose(
        activePrepared.nodes.get(partName),
        pose.strata[i],
        0,
        hoverLift + breathLift + pulseRipple + velocityLag,
        0,
        pose.dampingLambda,
        dt,
      );
    }

    for (let i = 0; i < COLLAR_NAMES.length; i++) {
      const partName = COLLAR_NAMES[i];
      const hoverLift = (hoverWeights[partName] ?? 0) * 0.055;
      dampNodePose(
        activePrepared.nodes.get(partName),
        pose.collars[i],
        0,
        hoverLift,
        0,
        pose.dampingLambda,
        dt,
      );
    }

    for (let i = 0; i < RIB_NAMES.length; i++) {
      const partName = RIB_NAMES[i];
      const hoverOut = (hoverWeights[partName] ?? 0) * 0.06;
      const mag = ribMagneticRef.current[i] ?? 0;
      dampNodePose(
        activePrepared.nodes.get(partName),
        pose.ribs[i],
        hoverOut + mag * 0.065,
        0,
        mag * 0.03,
        pose.dampingLambda,
        dt,
      );
    }

    const lensHover = (hoverWeights.Core_Lens ?? 0) * 0.065;
    const ringHover = (hoverWeights.Core_Ring ?? 0) * 0.055;
    dampNodePose(
      activePrepared.nodes.get('Core_Lens'),
      pose.coreLens,
      0,
      0,
      lensHover,
      pose.dampingLambda,
      dt,
    );
    dampNodePose(
      activePrepared.nodes.get('Core_Ring'),
      pose.coreRing,
      0,
      0,
      ringHover,
      pose.dampingLambda,
      dt,
    );

    // Damp RibFlex morph target (scroll + magnetic compliance + breath + calibration pulse)
    const combinedRibFlex = Math.min(
      1,
      pose.ribFlex +
        maxMagneticRib * 0.22 +
        breathEnvelope * 0.18 +
        pulseRibFlex,
    );
    dampMorphTargets(activePrepared.morphs, combinedRibFlex, pose.dampingLambda, dt);

    // Weighted Drag-to-Inspect inertia & spring return
    if (drag.isDragging) {
      drag.currentYaw = THREE.MathUtils.damp(drag.currentYaw, drag.targetYaw, 9.0, dt);
      drag.currentPitch = THREE.MathUtils.damp(
        drag.currentPitch,
        drag.targetPitch,
        9.0,
        dt,
      );
    } else if (drag.holdTimer > 0) {
      const scrolledAway =
        Math.abs(scrollStore.velocity) > 0.15 ||
        Math.abs(p - drag.releaseProgress) > 0.008;
      if (scrolledAway) {
        drag.holdTimer = 0;
      } else {
        drag.holdTimer = Math.max(0, drag.holdTimer - dt);
        drag.targetYaw = THREE.MathUtils.clamp(
          drag.targetYaw + drag.velYaw * dt,
          -Math.PI,
          Math.PI,
        );
        drag.targetPitch = THREE.MathUtils.clamp(
          drag.targetPitch + drag.velPitch * dt,
          -0.55,
          0.55,
        );
        const decay = Math.exp(-4.5 * dt);
        drag.velYaw *= decay;
        drag.velPitch *= decay;
        drag.currentYaw = THREE.MathUtils.damp(drag.currentYaw, drag.targetYaw, 7.5, dt);
        drag.currentPitch = THREE.MathUtils.damp(
          drag.currentPitch,
          drag.targetPitch,
          7.5,
          dt,
        );
      }
    } else {
      drag.targetYaw = THREE.MathUtils.damp(drag.targetYaw, 0, 3.8, dt);
      drag.targetPitch = THREE.MathUtils.damp(drag.targetPitch, 0, 3.8, dt);
      drag.currentYaw = THREE.MathUtils.damp(drag.currentYaw, 0, 3.8, dt);
      drag.currentPitch = THREE.MathUtils.damp(drag.currentPitch, 0, 3.8, dt);
    }

    // Camera framing
    const cam = state.camera;
    const pointerParallaxX =
      reducedMotion || isMobile || pose.suppressDrift || drag.isDragging
        ? 0
        : scrollStore.pointer.x * 0.07;
    const pointerParallaxY =
      reducedMotion || isMobile || pose.suppressDrift || drag.isDragging
        ? 0
        : -scrollStore.pointer.y * 0.04;

    const explodedCamOffset = isExploded ? (isMobile ? 0.72 : 0.55) : 0;

    const desktopBaseZ = 4.75 + Math.sin(p * Math.PI) * 0.32;
    const desktopCamZ =
      THREE.MathUtils.lerp(
        THREE.MathUtils.lerp(desktopBaseZ, 5.55, act4Weight),
        5.95,
        act5Weight,
      ) + explodedCamOffset;

    const tabletCamZ = 5.25 + act5Weight * 0.75 + explodedCamOffset;
    const mobileCamZ = THREE.MathUtils.lerp(6.55 + explodedCamOffset, 9.2, mobileRecede);

    const targetCamZ = isMobile ? mobileCamZ : isDesktop ? desktopCamZ : tabletCamZ;
    const targetCamX = isMobile ? 0 : pointerParallaxX - act4Weight * 0.42;
    const targetCamY = isMobile
      ? THREE.MathUtils.lerp(-0.04, 0.06, mobileRecede)
      : 0.02 + pointerParallaxY + act4Weight * 1.12;

    cam.position.x = THREE.MathUtils.damp(cam.position.x, targetCamX, 3.6, dt);
    cam.position.y = THREE.MathUtils.damp(cam.position.y, targetCamY, 3.6, dt);
    cam.position.z = THREE.MathUtils.damp(cam.position.z, targetCamZ, 3.4, dt);

    const lookAtX = isDesktop ? 0.16 + act4Weight * 0.35 : isMobile ? 0 : 0.08;
    const lookAtY = isMobile ? 0 : act4Weight * 0.04;
    lookAtScratch.set(lookAtX, lookAtY, 0);
    cam.lookAt(lookAtScratch);

    // Stage group framing, cursor yield & drag rotation
    if (stageGroupRef.current) {
      const targetX = isDesktop
        ? getDesktopHorizontalOffset(p)
        : isMobile
          ? 0
          : THREE.MathUtils.lerp(0.8, 0.92, Math.sin(p * Math.PI * 0.5));

      const mobileHeroY = isExploded ? 1.02 : 0.96;
      const idleBreath =
        reducedMotion || pose.suppressDrift || drag.isDragging
          ? 0
          : Math.sin(fpsAccumRef.current.totalTime * 0.7) * 0.028;

      const targetY =
        (isMobile ? THREE.MathUtils.lerp(mobileHeroY, 0.24, mobileRecede) : 0) + idleBreath;

      const targetZ = isMobile ? THREE.MathUtils.lerp(0, -1.4, mobileRecede) : 0;

      const desktopScale = THREE.MathUtils.lerp(1.15, 1.0, act5Weight);
      const mobileHeroScale = isExploded ? 0.66 : 0.74;
      const targetScale = isDesktop
        ? desktopScale
        : isMobile
          ? THREE.MathUtils.lerp(mobileHeroScale, 0.64, mobileRecede)
          : THREE.MathUtils.lerp(0.98, 0.9, act5Weight);

      const pointerInfluence =
        reducedMotion || pose.suppressDrift || drag.isDragging
          ? 0
          : isMobile
            ? 0.03
            : 0.2;
      const velocityTilt =
        reducedMotion || pose.suppressDrift
          ? 0
          : THREE.MathUtils.clamp(scrollStore.velocity * 0.0022, -0.07, 0.07);

      const baseRotY =
        (pose.suppressDrift
          ? 0.12
          : p * Math.PI * 0.92 +
            act4Weight * 0.38 +
            scrollStore.pointer.x * pointerInfluence) + drag.currentYaw;

      const baseRotX =
        (pose.suppressDrift
          ? 0.04
          : Math.sin(p * Math.PI) * 0.12 -
            scrollStore.pointer.y * (pointerInfluence * 0.55) +
            velocityTilt) + drag.currentPitch;

      stageGroupRef.current.position.x = THREE.MathUtils.damp(
        stageGroupRef.current.position.x,
        targetX,
        3.5,
        dt,
      );
      stageGroupRef.current.position.y = THREE.MathUtils.damp(
        stageGroupRef.current.position.y,
        targetY,
        3.4,
        dt,
      );
      stageGroupRef.current.position.z = THREE.MathUtils.damp(
        stageGroupRef.current.position.z,
        targetZ,
        3.4,
        dt,
      );
      stageGroupRef.current.rotation.y = THREE.MathUtils.damp(
        stageGroupRef.current.rotation.y,
        baseRotY,
        drag.isDragging ? 14 : pose.dampingLambda * 0.85,
        dt,
      );
      stageGroupRef.current.rotation.x = THREE.MathUtils.damp(
        stageGroupRef.current.rotation.x,
        baseRotX,
        drag.isDragging ? 14 : pose.dampingLambda * 0.85,
        dt,
      );

      const nextScale = THREE.MathUtils.damp(
        stageGroupRef.current.scale.x,
        targetScale,
        3.4,
        dt,
      );
      stageGroupRef.current.scale.setScalar(nextScale);

      // Zero-Re-Render 3D-to-2D Projection Bridge (after transforms settle)
      updateBlueprintProjections(
        activePrepared,
        stageGroupRef.current,
        cam,
        size.width,
        size.height,
      );
    }

    // Material tinting + Beat 3 spotlight + Beat 1 breath glow + pulse glow
    const baseEnv = isBasalt ? 0.96 : 0.84;
    const targetEnv = THREE.MathUtils.lerp(baseEnv, isBasalt ? 0.36 : 0.44, mobileRecede);

    dampApparatusMaterials(
      activePrepared.materials,
      hoverWeights,
      spotlightWeightRef.current,
      isBasalt,
      targetEnv,
      pose.accentGlow,
      pulseCoreGlow,
      breathEnvelope * 0.14,
      dt,
    );
  });

  return (
    <group
      ref={stageGroupRef}
      onPointerOver={handlePointerOver}
      onPointerMove={handlePointerMove}
      onPointerOut={handlePointerOut}
      onPointerDown={handlePointerDown}
    >
      <primitive object={prepared.clonedScene} />
    </group>
  );
}
