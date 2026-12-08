import { PROJECTS } from '../data/portfolio';
import type {
  ChamberBand,
  ChamberIndex,
  ContactActionId,
  FinaleShapeIndex,
  ProjectId,
  ProjectIndex,
  RealmId,
  SanctuaryStoreState,
} from '../types/sanctuary';

export const SANCTUARY_PALETTE = {
  bgVoid: '#0C100F',
  bgFog: '#111815',
  bgPineMist: '#111815',
  stoneShadow: '#1E2623',
  stoneMid: '#343E3A',
  inkPrimary: '#EAE6DF',
  inkMuted: '#919993',
  signalEmber: '#C84B31',
  signalBrass: '#C69B6D',
} as const;

export const CHAMBER_BANDS: readonly ChamberBand[] = [
  {
    id: 'threshold',
    index: 0,
    code: '00',
    label: '00 / THRESHOLD',
    title: 'Threshold',
    start: 0.0,
    end: 0.15,
    dwellCenter: 0.0,
  },
  {
    id: 'rotunda',
    index: 1,
    code: '01',
    label: '01 / ROTUNDA',
    title: 'Exhibition Rotunda',
    start: 0.15,
    end: 0.44,
    dwellCenter: 0.3,
  },
  {
    id: 'horizon',
    index: 2,
    code: '02',
    label: '02 / QUANTUM FIELD',
    title: 'Quantum Field',
    start: 0.44,
    end: 0.82,
    dwellCenter: 0.59,
  },
  {
    id: 'clearing',
    index: 3,
    code: '03',
    label: '03 / CONTACT REALM',
    title: 'Contact Realm',
    start: 0.82,
    end: 1.0,
    dwellCenter: 1.0,
  },
] as const;

export const sanctuaryStore: SanctuaryStoreState = {
  rawProgress: 0,
  easedProgress: 0,
  velocity: 0,
  diveIntensity: 0,
  breachIntensity: 0,
  breachFlash: 0,
  activeRealm: 'sanctuary',
  activeChamber: 0,
  quantumBeat: 'capabilities',
  hoveredCapabilityIndex: null,
  activeProjectIndex: 0,
  rotundaAngle: 0,
  rotundaAngularVelocity: 0,
  isRotundaHovered: false,
  isRotundaDragging: false,
  hasInteractedWithRotunda: false,
  pointer: { x: 0, y: 0 },
  selectedProjectId: null,
  inspectedProjectId: null,
  finaleShapeIndex: 0,
  hoveredContactAction: null,
  quantumCollapseTime: 0,
  isIndexOpen: false,
  fps: 60,
};

export interface LenisController {
  stop: () => void;
  start: () => void;
  scrollTo: (target: string | number, opts?: { duration?: number; immediate?: boolean }) => void;
}

export interface RotundaController {
  step: (delta: -1 | 1) => void;
  focusIndex: (index: ProjectIndex) => void;
}

let activeLenis: LenisController | null = null;
let activeRotunda: RotundaController | null = null;
let pendingRotundaIndex: ProjectIndex | null = null;

const chamberListeners = new Set<(chamber: ChamberIndex) => void>();
const projectIndexListeners = new Set<(index: ProjectIndex) => void>();
const rotundaHoverListeners = new Set<(hovered: boolean) => void>();
const rotundaInteractListeners = new Set<(interacted: boolean) => void>();
const selectedProjectListeners = new Set<(id: ProjectId | null) => void>();
const inspectedProjectListeners = new Set<(id: ProjectId | null) => void>();
const finaleShapeListeners = new Set<(shapeIndex: FinaleShapeIndex) => void>();
const indexOpenListeners = new Set<(open: boolean) => void>();

export function resolveChamberForProgress(progress: number): ChamberIndex {
  if (progress < CHAMBER_BANDS[0].end) return 0;
  if (progress < CHAMBER_BANDS[1].end) return 1;
  if (progress < CHAMBER_BANDS[2].end) return 2;
  return 3;
}

export function setActiveChamber(chamber: ChamberIndex): void {
  if (sanctuaryStore.activeChamber === chamber) return;
  sanctuaryStore.activeChamber = chamber;
  for (const listener of chamberListeners) {
    listener(chamber);
  }
}

export function subscribeActiveChamber(listener: (chamber: ChamberIndex) => void): () => void {
  chamberListeners.add(listener);
  return () => {
    chamberListeners.delete(listener);
  };
}

export function setActiveProjectIndex(index: ProjectIndex): void {
  if (sanctuaryStore.activeProjectIndex === index) return;
  sanctuaryStore.activeProjectIndex = index;
  for (const listener of projectIndexListeners) {
    listener(index);
  }
}

export function subscribeActiveProjectIndex(listener: (index: ProjectIndex) => void): () => void {
  projectIndexListeners.add(listener);
  return () => {
    projectIndexListeners.delete(listener);
  };
}

export function setRotundaHovered(hovered: boolean): void {
  if (sanctuaryStore.isRotundaHovered === hovered) return;
  sanctuaryStore.isRotundaHovered = hovered;
  for (const listener of rotundaHoverListeners) {
    listener(hovered);
  }
}

export function subscribeRotundaHovered(listener: (hovered: boolean) => void): () => void {
  rotundaHoverListeners.add(listener);
  return () => {
    rotundaHoverListeners.delete(listener);
  };
}

export function markRotundaInteracted(): void {
  if (sanctuaryStore.hasInteractedWithRotunda) return;
  sanctuaryStore.hasInteractedWithRotunda = true;
  for (const listener of rotundaInteractListeners) {
    listener(true);
  }
}

export function subscribeRotundaInteracted(listener: (interacted: boolean) => void): () => void {
  rotundaInteractListeners.add(listener);
  return () => {
    rotundaInteractListeners.delete(listener);
  };
}

export function setRotundaDragging(dragging: boolean): void {
  sanctuaryStore.isRotundaDragging = dragging;
  if (dragging) {
    markRotundaInteracted();
  }
}

function notifyProjectSelection(id: ProjectId | null): void {
  for (const listener of selectedProjectListeners) {
    listener(id);
  }
  for (const listener of inspectedProjectListeners) {
    listener(id);
  }
}

export function inspectProject(id: ProjectId): void {
  const projectIndex = PROJECTS.findIndex((item) => item.id === id);
  if (projectIndex >= 0) {
    focusRotundaIndex(projectIndex as ProjectIndex);
  }

  if (sanctuaryStore.isIndexOpen) {
    sanctuaryStore.isIndexOpen = false;
    for (const listener of indexOpenListeners) {
      listener(false);
    }
  }

  if (
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    Math.abs(sanctuaryStore.rawProgress - CHAMBER_BANDS[1].dwellCenter) > 0.14
  ) {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const rotundaY = CHAMBER_BANDS[1].dwellCenter * maxScroll;
    if (activeLenis) {
      activeLenis.scrollTo(rotundaY, { immediate: true });
    } else {
      window.scrollTo({ top: rotundaY, behavior: 'auto' });
    }
  }

  const changed = sanctuaryStore.inspectedProjectId !== id || sanctuaryStore.selectedProjectId !== id;
  sanctuaryStore.inspectedProjectId = id;
  sanctuaryStore.selectedProjectId = id;
  setScrollLocked(true);

  if (changed) {
    notifyProjectSelection(id);
  }
}

export function exitInspection(): void {
  const changed =
    sanctuaryStore.inspectedProjectId !== null || sanctuaryStore.selectedProjectId !== null;
  sanctuaryStore.inspectedProjectId = null;
  sanctuaryStore.selectedProjectId = null;
  setScrollLocked(sanctuaryStore.isIndexOpen);

  if (changed) {
    notifyProjectSelection(null);
  }
}

export function setSelectedProject(id: ProjectId | null): void {
  if (id) {
    inspectProject(id);
  } else {
    exitInspection();
  }
}

export function subscribeSelectedProject(listener: (id: ProjectId | null) => void): () => void {
  selectedProjectListeners.add(listener);
  return () => {
    selectedProjectListeners.delete(listener);
  };
}

export function subscribeInspectedProject(listener: (id: ProjectId | null) => void): () => void {
  inspectedProjectListeners.add(listener);
  return () => {
    inspectedProjectListeners.delete(listener);
  };
}

export function openProjectByIndex(index: ProjectIndex): void {
  const project = PROJECTS[index];
  if (project) {
    inspectProject(project.id);
  }
}

export function cycleFinaleShape(): void {
  const next = (((sanctuaryStore.finaleShapeIndex + 1) % 3) as FinaleShapeIndex);
  sanctuaryStore.finaleShapeIndex = next;
  sanctuaryStore.quantumCollapseTime = performance.now();
  for (const listener of finaleShapeListeners) {
    listener(next);
  }
}

export function setHoveredContactAction(action: ContactActionId | null): void {
  sanctuaryStore.hoveredContactAction = action;
}

export function setHoveredCapabilityIndex(index: number | null): void {
  sanctuaryStore.hoveredCapabilityIndex = index;
}

export function triggerQuantumCollapse(): void {
  sanctuaryStore.quantumCollapseTime = performance.now();
  cycleFinaleShape();
}

export function setActiveRealm(realm: RealmId): void {
  sanctuaryStore.activeRealm = realm;
}

export function subscribeFinaleShapeIndex(
  listener: (shapeIndex: FinaleShapeIndex) => void,
): () => void {
  finaleShapeListeners.add(listener);
  return () => {
    finaleShapeListeners.delete(listener);
  };
}

export function setIndexOpen(open: boolean): void {
  if (sanctuaryStore.isIndexOpen === open) return;
  sanctuaryStore.isIndexOpen = open;
  setScrollLocked(open || sanctuaryStore.inspectedProjectId !== null);
  for (const listener of indexOpenListeners) {
    listener(open);
  }
}

export function subscribeIndexOpen(listener: (open: boolean) => void): () => void {
  indexOpenListeners.add(listener);
  return () => {
    indexOpenListeners.delete(listener);
  };
}

export function registerLenis(lenis: LenisController | null): void {
  activeLenis = lenis;
}

export function setScrollLocked(locked: boolean): void {
  if (typeof document !== 'undefined') {
    document.documentElement.style.overflow = locked ? 'hidden' : '';
  }
  if (!activeLenis) return;
  if (locked) {
    activeLenis.stop();
  } else {
    activeLenis.start();
  }
}

export function registerRotundaController(controller: RotundaController | null): void {
  activeRotunda = controller;
  if (controller && pendingRotundaIndex !== null) {
    const idx = pendingRotundaIndex;
    pendingRotundaIndex = null;
    controller.focusIndex(idx);
  }
}

export function stepRotunda(delta: -1 | 1): void {
  markRotundaInteracted();
  if (activeRotunda) {
    activeRotunda.step(delta);
  } else {
    const next = (((sanctuaryStore.activeProjectIndex + delta) % 4) + 4) % 4;
    setActiveProjectIndex(next as ProjectIndex);
  }
}

export function focusRotundaIndex(index: number): void {
  const normalized = (((Math.round(index) % 4) + 4) % 4) as ProjectIndex;
  markRotundaInteracted();
  if (activeRotunda) {
    activeRotunda.focusIndex(normalized);
  } else {
    pendingRotundaIndex = normalized;
    setActiveProjectIndex(normalized);
  }
}

export function flyToProgress(rawProgressTarget: number, duration = 1.15): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const clamped = Math.min(1, Math.max(0, rawProgressTarget));
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const targetY = clamped * maxScroll;

  if (activeLenis) {
    activeLenis.start();
    activeLenis.scrollTo(targetY, { duration });
  } else {
    window.scrollTo({ top: targetY, behavior: 'smooth' });
  }
}

export function flyToChamber(chamberIndex: ChamberIndex, optionalProjectIndex?: number): void {
  const band = CHAMBER_BANDS[chamberIndex] ?? CHAMBER_BANDS[0];
  if (typeof optionalProjectIndex === 'number') {
    focusRotundaIndex(optionalProjectIndex);
  }

  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const targetY = band.dwellCenter * maxScroll;

  if (activeLenis) {
    activeLenis.start();
    activeLenis.scrollTo(targetY, { duration: 1.45 });
  } else {
    window.scrollTo({ top: targetY, behavior: 'smooth' });
  }
}
