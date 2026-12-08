interface DwellKnot {
  x: number;
  y: number;
  m: number;
}

/**
 * C1 piecewise cubic Hermite knots mapping raw scroll progress (0..1)
 * to eased camera rail progress (0..1).
 *
 * Stage 6.1 Door-First Threshold & Dual-Realm 2-Beat Dwell Timing (720vh spacer):
 * - 00-A Sealed Vault:     0.00 -> 0.00 (0.000-0.015 idle cursor-lit vault)
 * - 00-B Door-First Unlock:0.015-> 0.09 (linear 1:1 unlock while camera stays in front!)
 * - 00-C Clean Entry:      0.09 -> 0.165(glides through wide-open circular gate into Rotunda)
 * - 01 Rotunda:            0.32 -> 0.32 (0.165-0.46, plateau 0.21-0.44 -> 0.295-0.355)
 * -    Quantum Breach:     0.52 -> 0.52 (0.46-0.54 Event Horizon, peak flash/swap at exact 0.52)
 * - 02-A Capabilities:     0.60 -> 0.60 (0.54-0.67 Waveguide Beat A dwell)
 * - 02-B Principles:       0.73 -> 0.73 (0.67-0.80 Waveguide Beat B + pylon parting)
 * - 03 Contact Realm:      1.00 -> 1.00 (0.80-1.00 Cryostat Monolith dwell)
 *
 * Every segment satisfies alpha^2 + beta^2 <= 9 (Fritsch-Carlson condition)
 * with strictly positive slopes, guaranteeing C1 continuity and strict monotonicity.
 */
export const DWELL_KNOTS: readonly DwellKnot[] = [
  { x: 0.0, y: 0.0, m: 1.0 },
  { x: 0.09, y: 0.09, m: 1.0 },
  { x: 0.165, y: 0.23, m: 1.8 },
  { x: 0.21, y: 0.295, m: 0.32 },
  { x: 0.32, y: 0.32, m: 0.22 },
  { x: 0.44, y: 0.355, m: 0.35 },
  { x: 0.48, y: 0.44, m: 2.0 },
  { x: 0.52, y: 0.52, m: 1.85 },
  { x: 0.57, y: 0.585, m: 0.6 },
  { x: 0.6, y: 0.6, m: 0.32 },
  { x: 0.65, y: 0.64, m: 0.9 },
  { x: 0.7, y: 0.715, m: 0.55 },
  { x: 0.73, y: 0.73, m: 0.32 },
  { x: 0.78, y: 0.765, m: 0.95 },
  { x: 0.84, y: 0.855, m: 1.35 },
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
