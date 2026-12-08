interface DwellKnot {
  x: number;
  y: number;
  m: number;
}

/**
 * C1 piecewise cubic Hermite knots mapping raw scroll progress (0..1)
 * to eased camera rail progress (0..1).
 *
 * Stage 4 Chamber dwell centers:
 * - 00 Threshold:          0.00 -> 0.00 (0.00-0.18)
 * - 01 Rotunda:            0.36 -> 0.36 (0.18-0.54, slow plateau across 0.22-0.50 -> 0.325-0.395)
 * -    Vertical Vortex Arc: 0.52 -> 0.65 (elevating over Rotunda pedestals, peak at 0.59 -> 0.59)
 * - 02 Inner Sanctum:      0.68 -> 0.68 (0.54-0.78, UI reveal >= 0.63, dwell across 0.65-0.72)
 * - 03 Singularity Core:   1.00 -> 1.00 (0.78-1.00)
 *
 * Every segment satisfies alpha^2 + beta^2 <= 9 (Fritsch-Carlson condition)
 * with strictly positive slopes, guaranteeing C1 continuity and strict monotonicity.
 */
export const DWELL_KNOTS: readonly DwellKnot[] = [
  { x: 0.0, y: 0.0, m: 0.45 },
  { x: 0.18, y: 0.25, m: 2.0 },
  { x: 0.22, y: 0.325, m: 0.25 },
  { x: 0.36, y: 0.36, m: 0.22 },
  { x: 0.5, y: 0.395, m: 0.25 },
  { x: 0.54, y: 0.48, m: 2.25 },
  { x: 0.59, y: 0.59, m: 1.95 },
  { x: 0.65, y: 0.665, m: 0.32 },
  { x: 0.68, y: 0.68, m: 0.28 },
  { x: 0.72, y: 0.7, m: 0.4 },
  { x: 0.8, y: 0.8, m: 1.5 },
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
