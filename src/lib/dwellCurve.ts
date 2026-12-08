interface DwellKnot {
  x: number;
  y: number;
  m: number;
}

/**
 * C1 piecewise cubic Hermite knots mapping raw scroll progress (0..1)
 * to eased camera rail progress (0..1).
 *
 * Stage 7 Widened Breach Window & Frictionless 780vh Choreography:
 * - 00 / THRESHOLD:        0.00 -> 0.15 (linear door unlock 0.00-0.085, tunnel glide 0.085-0.15)
 * - 01 / ROTUNDA:          0.15 -> 0.44 (dwell 0.30, smooth breathing motion without flat dead spots)
 * -    QUANTUM BREACH:     0.43 -> 0.53 (widened breach window; peak flash & Dimension Swap at exact t = 0.50)
 * - 02-A CAPABILITIES:     0.53 -> 0.67 (dwell 0.59, live streaming Capability Matrix)
 * - 02-B PRINCIPLES:       0.67 -> 0.82 (dwell 0.74, live streaming Engineering Principles + parting gates)
 * - 03 / CONTACT REALM:    0.82 -> 1.00 (dwell 1.00, Cryostat reveals 0.79 -> 0.86)
 *
 * Every segment satisfies alpha^2 + beta^2 <= 9 (Fritsch-Carlson condition)
 * with strictly positive slopes, guaranteeing C1 continuity and strict monotonicity.
 */
export const DWELL_KNOTS: readonly DwellKnot[] = [
  { x: 0.0, y: 0.0, m: 1.0 },
  { x: 0.085, y: 0.085, m: 1.0 },
  { x: 0.15, y: 0.21, m: 1.65 },
  { x: 0.21, y: 0.27, m: 0.45 },
  { x: 0.30, y: 0.30, m: 0.35 },
  { x: 0.40, y: 0.35, m: 0.75 },
  { x: 0.44, y: 0.43, m: 1.25 },
  { x: 0.50, y: 0.50, m: 1.05 },
  { x: 0.535, y: 0.53, m: 0.85 },
  { x: 0.59, y: 0.59, m: 0.45 },
  { x: 0.64, y: 0.63, m: 0.85 },
  { x: 0.70, y: 0.715, m: 0.65 },
  { x: 0.74, y: 0.74, m: 0.45 },
  { x: 0.79, y: 0.78, m: 0.9 },
  { x: 0.85, y: 0.86, m: 1.15 },
  { x: 1.0, y: 1.0, m: 0.45 },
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
