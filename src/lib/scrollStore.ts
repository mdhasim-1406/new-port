import type {
  ApparatusPartId,
  BlueprintAnchorId,
  ModelStats,
  ProjectId,
  ProjectedAnchor,
  ProjectedAnchors,
  ScrollStoreState,
  StudioTheme,
  ThemePalette,
  ViewMode,
} from '../types/scene';

export type {
  ApparatusPartId,
  BlueprintAnchorId,
  ModelStats,
  ProjectId,
  ProjectedAnchor,
  ProjectedAnchors,
  ScrollStoreState,
  StudioTheme,
  ThemePalette,
  ViewMode,
};

export interface LenisController {
  stop: () => void;
  start: () => void;
  scrollTo: (target: string | number, opts?: { offset?: number; duration?: number }) => void;
}

export const THEME_PALETTES: Record<StudioTheme, ThemePalette> = {
  travertine: {
    bgCanvas: '#ECE7DE',
    bgElevated: '#E3DDD1',
    inkPrimary: '#191715',
    inkMuted: '#666057',
    signalAccent: '#B44B32',
    sculptureBase: '#F0ECE4',
  },
  basalt: {
    bgCanvas: '#141312',
    bgElevated: '#1D1B19',
    inkPrimary: '#EBE6DE',
    inkMuted: '#968F85',
    signalAccent: '#C69B6D',
    sculptureBase: '#4A453F',
  },
};

export const ACT_LABELS = [
  '01 / Hero',
  '02 / Capabilities',
  '03 / Work',
  '04 / Process',
  '05 / Contact',
] as const;

export const INITIAL_CAPTION_LABEL = '01 / FULL-STACK EQUILIBRIUM';

/**
 * Mutable plain-object store synced with Lenis + GSAP ScrollTrigger and R3F useFrame.
 * Never triggers React state updates inside scroll callbacks or animation frames.
 */
export const scrollStore: ScrollStoreState = {
  progress: 0,
  velocity: 0,
  activeAct: 0,
  pointer: { x: 0, y: 0 },
  fps: 60,
  viewMode: 'assembled',
  captionLabel: INITIAL_CAPTION_LABEL,
  hoveredProjectId: null,
  selectedProjectId: null,
  hoveredPart: null,
  hoveredToolboxTarget: null,
  isDraggingSculpture: false,
  pulseNonce: 0,
  hasInteractedWithSculpture: false,
  calibrationBreathDone: false,
  theme: 'basalt',
  modelStats: {
    triangles: 0,
    morphTargets: 0,
    fileSizeKb: 0,
  },
};

function createAnchor(): ProjectedAnchor {
  return { x: 0, y: 0, visible: false };
}

/**
 * Live 60fps 3D-to-2D projected viewport coordinates written directly inside useFrame.
 * Read by BlueprintOverlay SVG refs via notifyBlueprintFrame() with zero React re-renders.
 */
export const blueprintAnchors: ProjectedAnchors = {
  stratum_04: createAnchor(),
  stratum_03: createAnchor(),
  core: createAnchor(),
  stratum_02: createAnchor(),
  stratum_01: createAnchor(),
  rib: createAnchor(),
};

let activeLenis: LenisController | null = null;
const captionListeners = new Set<(label: string) => void>();
const viewModeListeners = new Set<(mode: ViewMode) => void>();
const interactionListeners = new Set<(interacted: boolean) => void>();
const blueprintStateListeners = new Set<() => void>();
const blueprintFrameListeners = new Set<() => void>();

function notifyBlueprintState(): void {
  for (const listener of blueprintStateListeners) {
    listener();
  }
}

export function registerBlueprintFrameListener(cb: (() => void) | null): () => void {
  if (!cb) {
    blueprintFrameListeners.clear();
    return () => {};
  }
  blueprintFrameListeners.add(cb);
  return () => {
    blueprintFrameListeners.delete(cb);
  };
}

export function notifyBlueprintFrame(): void {
  for (const listener of blueprintFrameListeners) {
    listener();
  }
}

export function subscribeBlueprintState(listener: () => void): () => void {
  blueprintStateListeners.add(listener);
  return () => {
    blueprintStateListeners.delete(listener);
  };
}

export function setStudioTheme(theme: StudioTheme): void {
  scrollStore.theme = theme;
  if (typeof document !== 'undefined') {
    if (theme === 'basalt') {
      document.documentElement.setAttribute('data-theme', 'basalt');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
  }
}

export function setActiveAct(act: number): void {
  if (scrollStore.activeAct === act) return;
  scrollStore.activeAct = act;
  notifyBlueprintState();
  for (const listener of interactionListeners) {
    listener(scrollStore.hasInteractedWithSculpture);
  }
}

export function setViewMode(mode: ViewMode): void {
  if (scrollStore.viewMode === mode) return;
  scrollStore.viewMode = mode;
  for (const listener of viewModeListeners) {
    listener(mode);
  }
  notifyBlueprintState();
}

export function toggleViewMode(): void {
  const next: ViewMode = scrollStore.viewMode === 'assembled' ? 'exploded' : 'assembled';
  setViewMode(next);
}

export function subscribeViewMode(listener: (mode: ViewMode) => void): () => void {
  viewModeListeners.add(listener);
  return () => {
    viewModeListeners.delete(listener);
  };
}

export function setCaptionLabel(label: string): void {
  if (scrollStore.captionLabel === label) return;
  scrollStore.captionLabel = label;
  for (const listener of captionListeners) {
    listener(label);
  }
}

export function subscribeCaption(listener: (label: string) => void): () => void {
  captionListeners.add(listener);
  return () => {
    captionListeners.delete(listener);
  };
}

export function setHoveredProject(id: ProjectId | null): void {
  if (scrollStore.hoveredProjectId === id) return;
  scrollStore.hoveredProjectId = id;
  notifyBlueprintState();
}

export function setSelectedProject(id: ProjectId | null): void {
  if (scrollStore.selectedProjectId === id) return;
  scrollStore.selectedProjectId = id;
  notifyBlueprintState();
}

export function setHoveredPart(part: ApparatusPartId | null): void {
  if (scrollStore.hoveredPart === part) return;
  scrollStore.hoveredPart = part;
  notifyBlueprintState();
}

export function setHoveredToolboxTarget(target: BlueprintAnchorId | null): void {
  if (scrollStore.hoveredToolboxTarget === target) return;
  scrollStore.hoveredToolboxTarget = target;
  notifyBlueprintState();
}

export function setDraggingSculpture(dragging: boolean): void {
  scrollStore.isDraggingSculpture = dragging;
}

export function markSculptureInteracted(): void {
  if (scrollStore.hasInteractedWithSculpture) return;
  scrollStore.hasInteractedWithSculpture = true;
  for (const listener of interactionListeners) {
    listener(true);
  }
}

export function triggerCalibrationPulse(): void {
  scrollStore.pulseNonce += 1;
  markSculptureInteracted();
}

export function subscribeInteraction(listener: (interacted: boolean) => void): () => void {
  interactionListeners.add(listener);
  return () => {
    interactionListeners.delete(listener);
  };
}

export function registerLenis(lenis: LenisController | null): void {
  activeLenis = lenis;
}

export function setScrollLocked(locked: boolean): void {
  if (!activeLenis) return;
  if (locked) {
    activeLenis.stop();
  } else {
    activeLenis.start();
  }
}

export function scrollToSection(target: string): void {
  if (activeLenis) {
    activeLenis.scrollTo(target, { offset: 0, duration: 1.15 });
    return;
  }

  if (typeof document !== 'undefined') {
    try {
      document.querySelector(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch {
      // Ignore invalid selector targets when Lenis is inactive
    }
  }
}
