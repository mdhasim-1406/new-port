interface DwellKnot {
  x: number;
  y: number;
  m: number;
}

/**
 * C1 piecewise cubic Hermite knots mapping raw scroll progress (0..1)
 * to eased camera rail progress (0..1).
 *
 * Stage 5 Dual-Realm dwell & portal timing:
 * - 00 Threshold:          0.00 -> 0.00 (0.00-0.17)
 * - 01 Rotunda:            0.35 -> 0.35 (0.17-0.52, slow plateau across 0.21-0.49 -> 0.315-0.385)
 * -    Quantum Portal Cut: 0.60 -> 0.60 (0.52-0.64 Event Horizon, peak flash/swap at exact 0.60)
 * - 02 Quantum Field:      0.72 -> 0.72 (0.64-0.82, UI reveal >= 0.64)
 * - 03 Contact Realm:      1.00 -> 1.00 (0.82-1.00)
 *
 * Every segment satisfies alpha^2 + beta^2 <= 9 (Fritsch-Carlson condition)
 * with strictly positive slopes, guaranteeing C1 continuity and strict monotonicity.
 */
export const DWELL_KNOTS: readonly DwellKnot[] = [
  { x: 0.0, y: 0.0, m: 0.45 },
  { x: 0.17, y: 0.24, m: 2.0 },
  { x: 0.21, y: 0.315, m: 0.25 },
  { x: 0.35, y: 0.35, m: 0.22 },
  { x: 0.49, y: 0.385, m: 0.25 },
  { x: 0.53, y: 0.47, m: 2.1 },
  { x: 0.6, y: 0.6, m: 1.85 },
  { x: 0.68, y: 0.7, m: 0.4 },
  { x: 0.72, y: 0.72, m: 0.35 },
  { x: 0.76, y: 0.74, m: 0.45 },
  { x: 0.83, y: 0.83, m: 1.45 },
  { x: 1.0, y: 1.0, m: 0.35 },
] as const;

function evaluateHermiteSegment(k0: DwellKnot, k1: DwellKnot, x: number): number {
  const h = k1.x - k0.x;
  if (h <= 0) return k0.y;
  const t = (x - k0.x) / h;
  const t2 = t * t;
  const t3 = t2 * t;

  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;

  return h00 * k0.y + h10 * h * k0.m + h01 * k1.y + h11 * h * k1.m;
}

/**
 * Evaluates the smooth, C1-continuous, strictly non-decreasing piecewise Hermite
 * dwell curve mapping rawProgress (0..1) to easedProgress (0..1).
 */
export function evaluateDwellCurve(raw: number): number {
  if (!Number.isFinite(raw)) return 0;
  if (raw <= 0) return 0;
  if (raw >= 1) return 1;

  for (let i = 0; i < DWELL_KNOTS.length - 1; i++) {
    const k0 = DWELL_KNOTS[i];
    const k1 = DWELL_KNOTS[i + 1];
    if (raw <= k1.x) {
      const value = evaluateHermiteSegment(k0, k1, raw);
      return Math.min(1, Math.max(0, value));
    }
  }

  return 1;
}
