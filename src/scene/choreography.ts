import * as THREE from 'three';
import type { ApparatusPartId, ProjectId, ViewMode } from '../types/scene';

export interface PartPose {
  dx: number;
  dy: number;
  dz: number;
  rx: number;
  ry: number;
  rz: number;
}

export interface ApparatusPose {
  strata: [PartPose, PartPose, PartPose, PartPose];
  collars: [PartPose, PartPose, PartPose];
  ribs: [PartPose, PartPose, PartPose, PartPose, PartPose];
  coreLens: PartPose;
  coreRing: PartPose;
  ribFlex: number;
  accentGlow: number;
  dampingLambda: number;
  suppressDrift: boolean;
}

function pose(
  dx = 0,
  dy = 0,
  dz = 0,
  rx = 0,
  ry = 0,
  rz = 0,
): PartPose {
  return { dx, dy, dz, rx, ry, rz };
}

function setPose(
  target: PartPose,
  dx = 0,
  dy = 0,
  dz = 0,
  rx = 0,
  ry = 0,
  rz = 0,
): void {
  target.dx = dx;
  target.dy = dy;
  target.dz = dz;
  target.rx = rx;
  target.ry = ry;
  target.rz = rz;
}

function smoothstep01(u: number): number {
  const c = THREE.MathUtils.clamp(u, 0, 1);
  return c * c * (3 - 2 * c);
}

function lerpPart(a: PartPose, b: PartPose, t: number, out: PartPose): void {
  out.dx = THREE.MathUtils.lerp(a.dx, b.dx, t);
  out.dy = THREE.MathUtils.lerp(a.dy, b.dy, t);
  out.dz = THREE.MathUtils.lerp(a.dz, b.dz, t);
  out.rx = THREE.MathUtils.lerp(a.rx, b.rx, t);
  out.ry = THREE.MathUtils.lerp(a.ry, b.ry, t);
  out.rz = THREE.MathUtils.lerp(a.rz, b.rz, t);
}

interface ActKeyframe {
  strata: readonly [PartPose, PartPose, PartPose, PartPose];
  collars: readonly [PartPose, PartPose, PartPose];
  ribs: readonly [PartPose, PartPose, PartPose, PartPose, PartPose];
  coreLens: PartPose;
  coreRing: PartPose;
  ribFlex: number;
}

const ACT_KEYFRAMES: readonly ActKeyframe[] = [
  // Act I — Hero: Calm, unified vertical posture (4 strata locked, 5 ribs tucked flush)
  {
    strata: [pose(0, 0, 0), pose(0, 0, 0), pose(0, 0, 0), pose(0, 0, 0)],
    collars: [pose(0, 0, 0), pose(0, 0, 0), pose(0, 0, 0)],
    ribs: [pose(), pose(), pose(), pose(), pose()],
    coreLens: pose(0, 0, 0),
    coreRing: pose(0, 0, 0),
    ribFlex: 0.03,
  },
  // Act II — Capabilities: Clean vertical exploded teardown exposing collars and core
  {
    strata: [
      pose(0, -0.34, 0, 0, -0.06, 0),
      pose(0, -0.11, 0, 0, 0.04, 0),
      pose(0, 0.13, 0, 0, -0.04, 0),
      pose(0, 0.38, 0, 0, 0.06, 0),
    ],
    collars: [
      pose(0, -0.22, 0, 0, 0.25, 0),
      pose(0, 0.01, 0, 0, -0.3, 0),
      pose(0, 0.25, 0, 0, 0.25, 0),
    ],
    ribs: [
      pose(0.05, -0.18, 0, 0, -0.1, 0.04),
      pose(0.06, -0.09, 0, 0, -0.05, 0.02),
      pose(0.07, 0, 0, 0, 0, 0),
      pose(0.06, 0.09, 0, 0, 0.05, -0.02),
      pose(0.05, 0.18, 0, 0, 0.1, -0.04),
    ],
    coreLens: pose(0, 0.01, 0.04, 0.04, 0.35, 0),
    coreRing: pose(0, 0.01, 0.02, 0, -0.35, 0),
    ribFlex: 0.28,
  },
  // Act III — Selected Work: Open exhibition posture poised for project diagrams
  {
    strata: [
      pose(0, -0.22, 0, 0, -0.1, 0),
      pose(0, -0.07, 0, 0, 0.08, 0),
      pose(0, 0.08, 0, 0, -0.08, 0),
      pose(0, 0.24, 0, 0, 0.1, 0),
    ],
    collars: [
      pose(0, -0.14, 0, 0, 0.45, 0),
      pose(0, 0, 0, 0, -0.5, 0),
      pose(0, 0.15, 0, 0, 0.45, 0),
    ],
    ribs: [
      pose(0.06, -0.12, 0.03, 0, -0.16, 0.05),
      pose(0.08, -0.06, 0.02, 0, -0.08, 0.02),
      pose(0.09, 0, 0, 0, 0, 0),
      pose(0.08, 0.06, -0.02, 0, 0.08, -0.02),
      pose(0.06, 0.12, -0.03, 0, 0.16, -0.05),
    ],
    coreLens: pose(0, 0.01, 0.05, 0.05, 0.7, 0),
    coreRing: pose(0, 0.01, 0.02, 0, -0.7, 0),
    ribFlex: 0.36,
  },
  // Act IV — Process: Calibrated alignment (tightens across local scroll)
  {
    strata: [
      pose(0, -0.06, 0, 0, 0, 0),
      pose(0, -0.02, 0, 0, 0, 0),
      pose(0, 0.02, 0, 0, 0, 0),
      pose(0, 0.06, 0, 0, 0, 0),
    ],
    collars: [
      pose(0, -0.04, 0, 0, 0, 0),
      pose(0, 0, 0, 0, 0, 0),
      pose(0, 0.04, 0, 0, 0, 0),
    ],
    ribs: [pose(), pose(), pose(), pose(), pose()],
    coreLens: pose(0, 0, 0.02, 0, 0.9, 0),
    coreRing: pose(0, 0, 0.01, 0, -0.9, 0),
    ribFlex: 0.12,
  },
  // Act V — Contact: Serene, settled full-stack equilibrium
  {
    strata: [pose(), pose(), pose(), pose()],
    collars: [pose(), pose(), pose()],
    ribs: [pose(), pose(), pose(), pose(), pose()],
    coreLens: pose(0, 0, 0, 0, 1.2, 0),
    coreRing: pose(0, 0, 0, 0, -1.2, 0),
    ribFlex: 0.06,
  },
];

export function createEmptyApparatusPose(): ApparatusPose {
  return {
    strata: [pose(), pose(), pose(), pose()],
    collars: [pose(), pose(), pose()],
    ribs: [pose(), pose(), pose(), pose(), pose()],
    coreLens: pose(),
    coreRing: pose(),
    ribFlex: 0,
    accentGlow: 0,
    dampingLambda: 4.5,
    suppressDrift: false,
  };
}

export function resolvePartProbeCaption(part: ApparatusPartId): string {
  switch (part) {
    case 'Stratum_04':
      return 'LAYER 04 / REACT · TYPESCRIPT · INTERFACE';
    case 'Stratum_03':
      return 'LAYER 03 / FASTAPI · NODE · API CONTRACTS';
    case 'Stratum_02':
      return 'LAYER 02 / POSTGRESQL · PRISMA · REDIS';
    case 'Stratum_01':
      return 'LAYER 01 / CI · PANDERA · MLFLOW · EVALS';
    case 'Collar_01':
    case 'Collar_02':
    case 'Collar_03':
      return 'CONTRACTS / STRICT SCHEMAS & AUTH BOUNDARIES';
    case 'Rib_01':
    case 'Rib_02':
    case 'Rib_03':
    case 'Rib_04':
    case 'Rib_05':
      return 'CALIBRATION / CONFORMAL BANDS & GUARDRAILS';
    case 'Core_Lens':
    case 'Core_Ring':
      return 'INFERENCE CORE / LLM AGENTS · FINBERT · LIGHTGBM';
  }
}

export function resolveCaptionLabel(
  activeAct: number,
  activeProject: ProjectId | null,
  viewMode: ViewMode,
  hoveredPart: ApparatusPartId | null = null,
): string {
  if (hoveredPart) return resolvePartProbeCaption(hoveredPart);
  if (activeProject === 'aircast') return 'AIRCAST / 5-CITY QUANTILE BANDS';
  if (activeProject === 'fraudshield') return 'FRAUDSHIELD / FINBERT + RAG TRIAGE';
  if (activeProject === 'helpdesk') return 'HELPDESK / 4-ROLE RBAC TIERS';
  if (activeProject === 'aegis') return 'AEGIS / CONTAINMENT SHELL';
  if (viewMode === 'exploded') return 'EXPLODED / INTERNAL APERTURE & COLLARS';

  switch (activeAct) {
    case 0:
      return '01 / FULL-STACK EQUILIBRIUM';
    case 1:
      return '02 / ARCHITECTURAL TEARDOWN';
    case 2:
      return '03 / SELECTED WORK — HOVER TO INSPECT';
    case 3:
      return '04 / CALIBRATED PIPELINE';
    case 4:
      return '05 / READY TO SHIP';
    default:
      return '01 / FULL-STACK EQUILIBRIUM';
  }
}

export function sampleApparatusPose(
  progress: number,
  viewMode: ViewMode,
  activeProject: ProjectId | null,
  time: number,
  reducedMotion: boolean,
  out: ApparatusPose,
): ApparatusPose {
  const scaled = THREE.MathUtils.clamp(progress, 0, 1) * 4;
  const idx = Math.min(3, Math.floor(scaled));
  const t = smoothstep01(scaled - idx);
  const a = ACT_KEYFRAMES[idx];
  const b = ACT_KEYFRAMES[idx + 1];

  for (let i = 0; i < 4; i++) {
    lerpPart(a.strata[i], b.strata[i], t, out.strata[i]);
  }
  for (let i = 0; i < 3; i++) {
    lerpPart(a.collars[i], b.collars[i], t, out.collars[i]);
  }
  for (let i = 0; i < 5; i++) {
    lerpPart(a.ribs[i], b.ribs[i], t, out.ribs[i]);
  }
  lerpPart(a.coreLens, b.coreLens, t, out.coreLens);
  lerpPart(a.coreRing, b.coreRing, t, out.coreRing);

  out.ribFlex = THREE.MathUtils.lerp(a.ribFlex, b.ribFlex, t);
  out.accentGlow = 0;
  out.dampingLambda = 4.6;
  out.suppressDrift = false;

  // Act IV — Calibrated Pipeline: tolerances visibly tighten across steps 01 -> 05
  if (progress > 0.62 && progress < 0.88 && !activeProject) {
    const calTighten = 1 - smoothstep01((progress - 0.64) / 0.18);
    if (calTighten > 0.001) {
      out.strata[0].dx -= 0.06 * calTighten;
      out.strata[1].dx += 0.05 * calTighten;
      out.strata[2].dx -= 0.05 * calTighten;
      out.strata[3].dx += 0.06 * calTighten;
      out.strata[0].dy -= 0.08 * calTighten;
      out.strata[3].dy += 0.08 * calTighten;
      out.ribFlex = THREE.MathUtils.clamp(out.ribFlex + 0.18 * calTighten, 0, 1);
    }
  }

  // Project-Reactive Physical Diagrams (clamped cleanly inside right third)
  if (activeProject === 'aircast') {
    // Clamped layered quantile arcs (dx <= 0.20, never encroaching on left DETAILS column)
    setPose(out.strata[0], 0, -0.08, 0);
    setPose(out.strata[1], 0, -0.025, 0);
    setPose(out.strata[2], 0, 0.025, 0);
    setPose(out.strata[3], 0, 0.08, 0);
    setPose(out.collars[0], 0, -0.05, 0);
    setPose(out.collars[1], 0, 0, 0);
    setPose(out.collars[2], 0, 0.05, 0);

    for (let i = 0; i < 5; i++) {
      const band = i - 2; // -2..+2
      const waveY = reducedMotion ? 0 : Math.sin(time * 1.65 + i * 0.9) * 0.028;
      const waveRx = reducedMotion ? 0 : Math.cos(time * 1.35 + i * 0.85) * 0.04;
      const clampedDx = THREE.MathUtils.clamp(
        0.09 + (2 - Math.abs(band)) * 0.032,
        -0.22,
        0.22,
      );
      setPose(
        out.ribs[i],
        clampedDx,
        band * 0.145 + waveY,
        band * 0.048,
        waveRx,
        band * 0.16,
        -0.22 + band * 0.035,
      );
    }
    setPose(out.coreLens, 0, 0, 0.03, 0, 0.35, 0);
    setPose(out.coreRing, 0, 0, 0.01, 0, -0.35, 0);
    out.ribFlex = 0.72;
    out.accentGlow = 0.06;
    out.dampingLambda = 4.4;
  } else if (activeProject === 'fraudshield') {
    // Strata compress tightly into a focused triage aperture; Core_Lens tilts forward for warm rim catch
    setPose(out.strata[0], 0, 0.08, 0);
    setPose(out.strata[1], 0, 0.03, 0);
    setPose(out.strata[2], 0, -0.03, 0);
    setPose(out.strata[3], 0, -0.08, 0);
    setPose(out.collars[0], 0, 0.05, 0);
    setPose(out.collars[1], 0, 0, 0);
    setPose(out.collars[2], 0, -0.05, 0);

    for (let i = 0; i < 5; i++) {
      const band = i - 2;
      setPose(out.ribs[i], -0.04, band * 0.02, -0.06, 0, 0, 0.05);
    }
    setPose(out.coreLens, 0, 0.02, 0.16, 0.38, 0.14, 0);
    setPose(out.coreRing, 0, 0.01, 0.09, 0.22, -0.1, 0);
    out.ribFlex = 0.08;
    out.accentGlow = 0.24;
    out.dampingLambda = 6.2;
  } else if (activeProject === 'helpdesk') {
    // 4 strata snap into crisp, symmetrically stepped parallel RBAC tiers with zero drift
    setPose(out.strata[0], -0.14, -0.33, 0, 0, 0, 0);
    setPose(out.strata[1], -0.045, -0.11, 0, 0, 0, 0);
    setPose(out.strata[2], 0.045, 0.11, 0, 0, 0, 0);
    setPose(out.strata[3], 0.14, 0.33, 0, 0, 0, 0);
    setPose(out.collars[0], -0.09, -0.22, 0, 0, 0, 0);
    setPose(out.collars[1], 0, 0, 0, 0, 0, 0);
    setPose(out.collars[2], 0.09, 0.22, 0, 0, 0, 0);

    for (let i = 0; i < 5; i++) {
      setPose(out.ribs[i], 0, 0, 0, 0, 0, 0);
    }
    setPose(out.coreLens, 0, 0, 0, 0, 0, 0);
    setPose(out.coreRing, 0, 0, 0, 0, 0, 0);
    out.ribFlex = 0.0;
    out.accentGlow = 0.08;
    out.dampingLambda = 8.6;
    out.suppressDrift = true;
  } else if (activeProject === 'aegis') {
    // Ribs pitch and curve INWARD around the central core into a compact domed containment shell
    setPose(out.strata[0], 0, -0.1, 0);
    setPose(out.strata[1], 0, -0.032, 0);
    setPose(out.strata[2], 0, 0.032, 0);
    setPose(out.strata[3], 0, 0.1, 0);
    setPose(out.collars[0], 0, -0.06, 0);
    setPose(out.collars[1], 0, 0, 0);
    setPose(out.collars[2], 0, 0.06, 0);

    const breathe = reducedMotion ? 0 : Math.sin(time * 0.7) * 0.08;
    for (let i = 0; i < 5; i++) {
      const band = i - 2;
      const domeArc = band * 0.26 + breathe * 0.5;
      setPose(
        out.ribs[i],
        -0.06 - Math.abs(band) * 0.015,
        0.02 + (2 - Math.abs(band)) * 0.022,
        0.055 - Math.abs(band) * 0.018,
        -band * 0.15,
        domeArc,
        0.24,
      );
    }
    setPose(out.coreLens, 0, 0, 0.02, 0, breathe * -0.6, 0);
    setPose(out.coreRing, 0, 0, 0.01, 0, breathe * 0.7, 0);
    out.ribFlex = 0.86;
    out.accentGlow = 0.26;
    out.dampingLambda = 4.8;
  }

  // Global EXPLODED Toggle Overlay: guarantees inspectable teardown at any scroll position
  if (viewMode === 'exploded') {
    const minStrataY = [-0.42, -0.14, 0.15, 0.44];
    const minCollarY = [-0.27, 0.01, 0.29];

    for (let i = 0; i < 4; i++) {
      if (i < 2) {
        out.strata[i].dy = Math.min(out.strata[i].dy - 0.12, minStrataY[i]);
      } else {
        out.strata[i].dy = Math.max(out.strata[i].dy + 0.12, minStrataY[i]);
      }
    }
    out.collars[0].dy = Math.min(out.collars[0].dy - 0.08, minCollarY[0]);
    out.collars[1].dy = out.collars[1].dy + 0.01;
    out.collars[2].dy = Math.max(out.collars[2].dy + 0.08, minCollarY[2]);
    out.ribFlex = THREE.MathUtils.clamp(Math.max(out.ribFlex, 0.34) + 0.14, 0, 1);
  }

  return out;
}
