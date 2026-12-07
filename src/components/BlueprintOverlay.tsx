import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { useReducedMotion } from 'framer-motion';
import {
  blueprintAnchors,
  registerBlueprintFrameListener,
  scrollStore,
  subscribeBlueprintState,
} from '../lib/scrollStore';
import type { ApparatusPartId, BlueprintAnchorId, ProjectId } from '../types/scene';

export interface BlueprintOverlayProps {
  hidden?: boolean;
}

interface CalloutSpec {
  key: string;
  anchorId: BlueprintAnchorId;
  primary: string;
  secondary: string;
  highlighted: boolean;
  accentDot: boolean;
}

const LEGEND_SPECS: Omit<CalloutSpec, 'highlighted' | 'key'>[] = [
  {
    anchorId: 'stratum_04',
    primary: '04  INTERFACE',
    secondary: 'React · TypeScript',
    accentDot: false,
  },
  {
    anchorId: 'stratum_03',
    primary: '03  API LAYER',
    secondary: 'FastAPI · Node · RBAC',
    accentDot: false,
  },
  {
    anchorId: 'core',
    primary: 'AI  INFERENCE CORE',
    secondary: 'LLM Agents · FinBERT · LightGBM',
    accentDot: true,
  },
  {
    anchorId: 'stratum_02',
    primary: '02  DATA & SCHEMA',
    secondary: 'PostgreSQL · Prisma · Redis',
    accentDot: false,
  },
  {
    anchorId: 'stratum_01',
    primary: '01  EVALS & CI',
    secondary: 'Pandera · MLflow · Actions',
    accentDot: false,
  },
  {
    anchorId: 'rib',
    primary: 'CALIBRATION',
    secondary: 'Conformal Bands & Guardrails',
    accentDot: false,
  },
];

const PROJECT_CALLOUTS: Record<ProjectId, Omit<CalloutSpec, 'key' | 'highlighted' | 'accentDot'>> = {
  aircast: {
    anchorId: 'rib',
    primary: 'QUANTILE BANDS',
    secondary: '5-City PM2.5 Calibration',
  },
  fraudshield: {
    anchorId: 'core',
    primary: 'FINBERT + RAG TRIAGE',
    secondary: 'Real-Time Anomaly Scoring (<2s)',
  },
  helpdesk: {
    anchorId: 'stratum_03',
    primary: '4-ROLE RBAC TIERS',
    secondary: 'Relational Schema & Contracts',
  },
  aegis: {
    anchorId: 'rib',
    primary: 'CONTAINMENT SHELL',
    secondary: 'Agent Reliability & Eval Harness',
  },
};

function mapPartToCallout(part: ApparatusPartId): Omit<CalloutSpec, 'key' | 'highlighted' | 'accentDot'> {
  if (part === 'Stratum_04') {
    return { anchorId: 'stratum_04', primary: '04  INTERFACE', secondary: 'React · TypeScript' };
  }
  if (part === 'Stratum_03') {
    return { anchorId: 'stratum_03', primary: '03  API LAYER', secondary: 'FastAPI · Node · RBAC' };
  }
  if (part === 'Stratum_02') {
    return { anchorId: 'stratum_02', primary: '02  DATA & SCHEMA', secondary: 'PostgreSQL · Prisma · Redis' };
  }
  if (part === 'Stratum_01') {
    return { anchorId: 'stratum_01', primary: '01  EVALS & CI', secondary: 'Pandera · MLflow · Actions' };
  }
  if (part === 'Collar_01') {
    return { anchorId: 'stratum_02', primary: 'COLLAR  01', secondary: 'Schema & Migration Coupling' };
  }
  if (part === 'Collar_02') {
    return { anchorId: 'core', primary: 'COLLAR  02', secondary: 'Inference Bus Coupling' };
  }
  if (part === 'Collar_03') {
    return { anchorId: 'stratum_03', primary: 'COLLAR  03', secondary: 'Contract & Gateway Coupling' };
  }
  if (part.startsWith('Rib_')) {
    return { anchorId: 'rib', primary: 'CALIBRATION', secondary: 'Conformal Bands & Guardrails' };
  }
  return {
    anchorId: 'core',
    primary: 'AI  INFERENCE CORE',
    secondary: 'LLM Agents · FinBERT · LightGBM',
  };
}

function getBlueprintStateKey(): string {
  const { activeAct, viewMode, hoveredPart, hoveredProjectId, hoveredToolboxTarget } = scrollStore;
  return `${activeAct}|${viewMode}|${hoveredPart ?? ''}|${hoveredProjectId ?? ''}|${hoveredToolboxTarget ?? ''}`;
}

function resolveCallouts(): CalloutSpec[] {
  const { activeAct, viewMode, hoveredPart, hoveredProjectId, hoveredToolboxTarget } = scrollStore;

  // Mode 2: Act III Project Diagnostic Callout
  if (activeAct === 2 && viewMode === 'assembled' && hoveredProjectId !== null) {
    const spec = PROJECT_CALLOUTS[hoveredProjectId];
    return [
      {
        key: `project-${hoveredProjectId}`,
        ...spec,
        highlighted: true,
        accentDot: true,
      },
    ];
  }

  // Mode 1: Act II, Exploded mode, or Toolbox/Capability hover
  if (activeAct === 1 || viewMode === 'exploded' || hoveredToolboxTarget !== null) {
    const partHighlightAnchor = hoveredPart ? mapPartToCallout(hoveredPart).anchorId : null;
    const activeAnchor = hoveredToolboxTarget ?? partHighlightAnchor;
    return LEGEND_SPECS.map((spec) => ({
      key: `legend-${spec.anchorId}`,
      ...spec,
      highlighted: activeAnchor === spec.anchorId,
    }));
  }

  // Mode 3: Direct 3D Part Hover Pin (when assembled)
  if (hoveredPart !== null && viewMode === 'assembled') {
    const spec = mapPartToCallout(hoveredPart);
    return [
      {
        key: `part-${hoveredPart}`,
        ...spec,
        highlighted: true,
        accentDot: true,
      },
    ];
  }

  // Mode 0: Idle Hero / Idle Act III / Act IV / Act V
  return [];
}

const MIN_VERTICAL_GAP = 54;
const TOP_BOUND = 92;
const BOTTOM_MARGIN = 44;

export function BlueprintOverlay({ hidden = false }: BlueprintOverlayProps) {
  const prefersReducedMotion = useReducedMotion();
  const stateKey = useSyncExternalStore(
    subscribeBlueprintState,
    getBlueprintStateKey,
    getBlueprintStateKey,
  );
  const callouts = useMemo(() => {
    void stateKey;
    return hidden ? [] : resolveCallouts();
  }, [hidden, stateKey]);

  const itemRefs = useRef<Record<string, SVGGElement | null>>({});
  const pathRefs = useRef<Record<string, SVGPathElement | null>>({});
  const dotRefs = useRef<Record<string, SVGCircleElement | null>>({});
  const labelRefs = useRef<Record<string, SVGGElement | null>>({});

  useEffect(() => {
    if (hidden || callouts.length === 0) {
      return;
    }

    let revealed = Boolean(prefersReducedMotion);
    let revealRaf = 0;

    const updatePositions = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (vw < 1024) return;

      const positioned: {
        spec: CalloutSpec;
        ax: number;
        ay: number;
      }[] = [];

      for (const spec of callouts) {
        const anchor = blueprintAnchors[spec.anchorId];
        const groupEl = itemRefs.current[spec.key];
        if (!anchor || !anchor.visible || !Number.isFinite(anchor.x) || !Number.isFinite(anchor.y)) {
          if (groupEl) {
            groupEl.style.opacity = '0';
          }
          continue;
        }
        positioned.push({ spec, ax: anchor.x, ay: anchor.y });
      }

      if (positioned.length === 0) return;

      // Sort top-to-bottom by anchor Y so elbow lines never cross
      positioned.sort((a, b) => a.ay - b.ay);

      let maxAnchorX = 0;
      for (const item of positioned) {
        if (item.ax > maxAnchorX) maxAnchorX = item.ax;
      }

      // Clean right-side alignment rail leaving >= 210px (>= 195px) on the right for text
      const rawRail = Math.min(vw - 235, Math.max(maxAnchorX + 76, vw * 0.78));
      const railX = Math.max(vw - 250, Math.min(vw - 210, rawRail));

      // Two-pass vertical spacing relaxation (>= 54px separation)
      const labelYs = positioned.map((item) => Math.max(TOP_BOUND, item.ay));
      for (let i = 1; i < labelYs.length; i += 1) {
        labelYs[i] = Math.max(labelYs[i], labelYs[i - 1] + MIN_VERTICAL_GAP);
      }

      const maxBottom = vh - BOTTOM_MARGIN;
      if (labelYs[labelYs.length - 1] > maxBottom) {
        labelYs[labelYs.length - 1] = maxBottom;
        for (let i = labelYs.length - 2; i >= 0; i -= 1) {
          labelYs[i] = Math.min(labelYs[i], labelYs[i + 1] - MIN_VERTICAL_GAP);
        }
        if (labelYs[0] < TOP_BOUND) {
          labelYs[0] = TOP_BOUND;
          for (let i = 1; i < labelYs.length; i += 1) {
            labelYs[i] = Math.max(labelYs[i], labelYs[i - 1] + MIN_VERTICAL_GAP);
          }
        }
      }

      for (let i = 0; i < positioned.length; i += 1) {
        const { spec, ax, ay } = positioned[i];
        const ly = labelYs[i];
        const dx = Math.max(24, railX - ax);
        const dy = ly - ay;

        let d: string;
        if (Math.abs(dy) < 1.5) {
          d = `M ${ax.toFixed(1)} ${ay.toFixed(1)} L ${railX.toFixed(1)} ${ly.toFixed(1)}`;
        } else {
          // 45-degree elbow leg transitioning cleanly into a horizontal leader
          const elbowSpan = Math.min(Math.abs(dy), Math.max(12, dx - 18));
          const elbowX = ax + elbowSpan;
          d = `M ${ax.toFixed(1)} ${ay.toFixed(1)} L ${elbowX.toFixed(1)} ${ly.toFixed(1)} L ${railX.toFixed(1)} ${ly.toFixed(1)}`;
        }

        const groupEl = itemRefs.current[spec.key];
        const pathEl = pathRefs.current[spec.key];
        const dotEl = dotRefs.current[spec.key];
        const labelEl = labelRefs.current[spec.key];

        if (groupEl && revealed) groupEl.style.opacity = '1';
        if (pathEl) {
          pathEl.setAttribute('d', d);
          if (revealed) pathEl.style.strokeDashoffset = '0';
        }
        if (dotEl) {
          dotEl.setAttribute('cx', ax.toFixed(1));
          dotEl.setAttribute('cy', ay.toFixed(1));
        }
        if (labelEl) {
          labelEl.setAttribute('transform', `translate(${(railX + 10).toFixed(1)}, ${ly.toFixed(1)})`);
        }
      }
    };

    updatePositions();
    if (!revealed) {
      revealRaf = window.requestAnimationFrame(() => {
        revealed = true;
        updatePositions();
      });
    }
    const unregister = registerBlueprintFrameListener(updatePositions);
    return () => {
      if (revealRaf) window.cancelAnimationFrame(revealRaf);
      unregister();
    };
  }, [hidden, callouts, prefersReducedMotion]);

  if (hidden || callouts.length === 0) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-15 hidden lg:block"
    >
      <svg className="h-full w-full overflow-visible">
        {callouts.map((spec) => {
          const strokeColor = spec.highlighted ? 'var(--signal-accent)' : 'var(--ink-primary)';
          const strokeOpacity = spec.highlighted ? 0.85 : 0.3;
          const dotColor =
            spec.highlighted || spec.accentDot ? 'var(--signal-accent)' : 'var(--ink-primary)';
          const dotOpacity = spec.highlighted ? 0.95 : spec.accentDot ? 0.85 : 0.55;

          return (
            <g
              key={spec.key}
              ref={(el) => {
                itemRefs.current[spec.key] = el;
              }}
              style={{
                opacity: prefersReducedMotion ? 1 : 0,
                transition: prefersReducedMotion
                  ? undefined
                  : 'opacity 220ms var(--ease-architectural)',
              }}
            >
              <path
                ref={(el) => {
                  pathRefs.current[spec.key] = el;
                }}
                d="M 0 0 L 0 0"
                fill="none"
                pathLength={1}
                stroke={strokeColor}
                strokeOpacity={strokeOpacity}
                strokeWidth={spec.highlighted ? 1.25 : 1}
                strokeDasharray="1"
                style={{
                  strokeDashoffset: prefersReducedMotion ? 0 : 1,
                  transition: prefersReducedMotion
                    ? undefined
                    : 'stroke-dashoffset 320ms var(--ease-architectural), stroke 200ms var(--ease-architectural), stroke-opacity 200ms var(--ease-architectural)',
                }}
              />
              <circle
                ref={(el) => {
                  dotRefs.current[spec.key] = el;
                }}
                cx={0}
                cy={0}
                r={3}
                fill={dotColor}
                fillOpacity={dotOpacity}
                style={{
                  transition:
                    'fill 200ms var(--ease-architectural), fill-opacity 200ms var(--ease-architectural)',
                }}
              />
              <g
                ref={(el) => {
                  labelRefs.current[spec.key] = el;
                }}
                transform="translate(0, 0)"
              >
                <text
                  x={0}
                  y={-4}
                  fill={spec.highlighted ? 'var(--signal-accent)' : 'var(--ink-primary)'}
                  fillOpacity={spec.highlighted ? 0.98 : 0.86}
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '10px',
                    fontWeight: 500,
                    letterSpacing: '0.12em',
                    textTransform: 'uppercase',
                    transition: 'fill 200ms var(--ease-architectural)',
                  }}
                >
                  {spec.primary}
                </text>
                <text
                  x={0}
                  y={10}
                  fill="var(--ink-muted)"
                  fillOpacity={0.92}
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '9px',
                    letterSpacing: '0.04em',
                  }}
                >
                  {spec.secondary}
                </text>
              </g>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
