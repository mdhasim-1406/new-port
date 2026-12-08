export type ProjectId = 'aircast' | 'fraudshield' | 'helpdesk' | 'aegis';

export type ChamberId = 'threshold' | 'rotunda' | 'horizon' | 'clearing';
export type ChamberIndex = 0 | 1 | 2 | 3;
export type ProjectIndex = 0 | 1 | 2 | 3;
export type FinaleShapeIndex = 0 | 1 | 2;
export type RealmId = 'sanctuary' | 'quantum';
export type QuantumBeatId = 'capabilities' | 'principles';
export type ContactActionId = 'email' | 'github' | 'linkedin' | 'resume' | 'return';

export interface ChamberBand {
  id: ChamberId;
  index: ChamberIndex;
  code: string;
  label: string;
  title: string;
  start: number;
  end: number;
  dwellCenter: number;
}

export interface SanctuaryStoreState {
  rawProgress: number;
  easedProgress: number;
  visualProgress: number;
  velocity: number;
  diveIntensity: number;
  breachIntensity: number;
  breachFlash: number;
  activeRealm: RealmId;
  activeChamber: ChamberIndex;
  quantumBeat: QuantumBeatId;
  hoveredCapabilityIndex: number | null;
  activeProjectIndex: ProjectIndex;
  rotundaAngle: number;
  rotundaAngularVelocity: number;
  isRotundaHovered: boolean;
  isRotundaDragging: boolean;
  hasInteractedWithRotunda: boolean;
  pointer: { x: number; y: number };
  selectedProjectId: ProjectId | null;
  inspectedProjectId: ProjectId | null;
  finaleShapeIndex: FinaleShapeIndex;
  hoveredContactAction: ContactActionId | null;
  quantumCollapseTime: number;
  isIndexOpen: boolean;
  fps: number;
}
