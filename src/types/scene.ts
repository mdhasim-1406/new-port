export type StudioTheme = 'travertine' | 'basalt';
export type ViewMode = 'assembled' | 'exploded';
export type ProjectId = 'aircast' | 'fraudshield' | 'helpdesk' | 'aegis';

export type BlueprintAnchorId =
  | 'stratum_04'
  | 'stratum_03'
  | 'core'
  | 'stratum_02'
  | 'stratum_01'
  | 'rib';

export interface ProjectedAnchor {
  x: number;
  y: number;
  visible: boolean;
}

export type ProjectedAnchors = Record<BlueprintAnchorId, ProjectedAnchor>;

export type ApparatusPartId =
  | 'Stratum_01'
  | 'Stratum_02'
  | 'Stratum_03'
  | 'Stratum_04'
  | 'Collar_01'
  | 'Collar_02'
  | 'Collar_03'
  | 'Rib_01'
  | 'Rib_02'
  | 'Rib_03'
  | 'Rib_04'
  | 'Rib_05'
  | 'Core_Lens'
  | 'Core_Ring';

export interface ThemePalette {
  bgCanvas: string;
  bgElevated: string;
  inkPrimary: string;
  inkMuted: string;
  signalAccent: string;
  sculptureBase: string;
}

export interface ModelStats {
  triangles: number;
  morphTargets: number;
  fileSizeKb: number;
}

export interface ScrollStoreState {
  progress: number;
  velocity: number;
  activeAct: number;
  pointer: { x: number; y: number };
  fps: number;
  viewMode: ViewMode;
  captionLabel: string;
  hoveredProjectId: ProjectId | null;
  selectedProjectId: ProjectId | null;
  hoveredPart: ApparatusPartId | null;
  hoveredToolboxTarget: BlueprintAnchorId | null;
  isDraggingSculpture: boolean;
  pulseNonce: number;
  hasInteractedWithSculpture: boolean;
  calibrationBreathDone: boolean;
  theme: StudioTheme;
  modelStats: ModelStats;
}
