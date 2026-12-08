import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { sanctuaryStore, setActiveRealm } from '../lib/sanctuaryStore';
import type { RealmId } from '../types/sanctuary';

const REALM_A_KNOTS = [0.0, 0.015, 0.09, 0.165, 0.32, 0.44, 0.49, 0.52] as const;
const REALM_B_KNOTS = [0.52, 0.6, 0.73, 0.85, 1.0] as const;
const MAX_BANK_RAD = THREE.MathUtils.degToRad(2.0);
const PORTAL_THRESHOLD = 0.52;

// Verified Spatial Macro Inspection Camera Dive targets around front relic anchor (0, 1.35, -11.9)
const DESKTOP_INSPECT_POS = new THREE.Vector3(0.0, 1.48, -8.25);
const DESKTOP_INSPECT_LOOK = new THREE.Vector3(0.92, 1.14, -11.9);
const MOBILE_INSPECT_POS = new THREE.Vector3(0.0, 1.05, -8.25);
const MOBILE_INSPECT_LOOK = new THREE.Vector3(0.0, 0.5, -11.9);

interface CurveKnotRemapper {
  tKnots: readonly number[];
  uKnots: number[];
  slopes: number[];
}

function buildMonotoneRemapper(tKnots: readonly number[]): CurveKnotRemapper {
  const n = tKnots.length;
  const uKnots = tKnots.map((_, idx) => idx / (n - 1));
  const secants: number[] = [];

  for (let i = 0; i < n - 1; i++) {
    const dt = tKnots[i + 1] - tKnots[i];
    const du = uKnots[i + 1] - uKnots[i];
    secants.push(dt > 0 ? du / dt : 0);
  }

  const slopes = new Array<number>(n).fill(0);
  slopes[0] = secants[0];
  slopes[n - 1] = secants[n - 2];

  for (let i = 1; i < n - 1; i++) {
    const s0 = secants[i - 1];
    const s1 = secants[i];
    slopes[i] = s0 <= 0 || s1 <= 0 ? 0 : (2 * s0 * s1) / (s0 + s1);
  }

  for (let i = 0; i < n - 1; i++) {
    const d = secants[i];
    if (d <= 0) {
      slopes[i] = 0;
      slopes[i + 1] = 0;
      continue;
    }
    const alpha = slopes[i] / d;
    const beta = slopes[i + 1] / d;
    const norm = Math.hypot(alpha, beta);
    if (norm > 3) {
      const scale = 3 / norm;
      slopes[i] = scale * alpha * d;
      slopes[i + 1] = scale * beta * d;
    }
  }

  return { tKnots, uKnots, slopes };
}

function remapRailParameter(t: number, remapper: CurveKnotRemapper): number {
  const { tKnots, uKnots, slopes } = remapper;
  const n = tKnots.length;
  if (t <= tKnots[0]) return 0;
  if (t >= tKnots[n - 1]) return 1;

  for (let i = 0; i < n - 1; i++) {
    const t0 = tKnots[i];
    const t1 = tKnots[i + 1];
    if (t <= t1) {
      const h = t1 - t0;
      const s = (t - t0) / h;
      const s2 = s * s;
      const s3 = s2 * s;
      const value =
        (2 * s3 - 3 * s2 + 1) * uKnots[i] +
        (s3 - 2 * s2 + s) * h * slopes[i] +
        (-2 * s3 + 3 * s2) * uKnots[i + 1] +
        (s3 - s2) * h * slopes[i + 1];
      return THREE.MathUtils.clamp(value, 0, 1);
    }
  }

  return 1;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Asymmetric piecewise sin^2 bell peaking cleanly at 1.0 at exact center `peak`.
 */
function computeAsymmetricBell(x: number, start: number, peak: number, end: number): number {
  if (x <= start || x >= end) return 0;
  const u =
    x <= peak
      ? (x - start) / Math.max(1e-5, peak - start)
      : (end - x) / Math.max(1e-5, end - peak);
  const s = Math.sin((THREE.MathUtils.clamp(u, 0, 1) * Math.PI) / 2);
  return s * s;
}

/**
 * Dual-Realm Quantum Portal Camera Rail:
 * - Realm A (0.00 -> 0.60): Threshold Arch -> Rotunda -> zero-collision plunge dead-centre
 *   into the glowing particle core at (0, 1.35, -15.4).
 * - Portal Swap at exact t = 0.60: 1-frame damping bypass teleport into Realm B behind peak flash.
 * - Realm B (0.60 -> 1.00): Emerges into Quantum Field waves & settles facing the
 *   right-framed Quantum Contact Singularity (left-framed Contact typography on desktop).
 * - Spatial Macro Inspection Camera Dive preserved cleanly for all 4 Rotunda relics.
 */
export function CameraRail() {
  const prefersReducedMotionRef = useRef(false);
  const initializedRef = useRef(false);
  const prevRealmRef = useRef<RealmId>('sanctuary');

  const dampedPosRef = useRef(new THREE.Vector3(0, 2.55, 13.8));
  const dampedLookRef = useRef(new THREE.Vector3(0, 2.55, 6.0));
  const dampedPointerRef = useRef(new THREE.Vector2(0, 0));
  const dampedBankRef = useRef(0);
  const inspectDiveRef = useRef(0);
  const prevRailXRef = useRef(0);

  const fpsFramesRef = useRef(0);
  const fpsElapsedRef = useRef(0);

  const rails = useMemo(() => {
    const realmADesktopPos = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 2.55, 13.8), // 0.000 Phase A: Sealed Vault
        new THREE.Vector3(0, 2.55, 13.85), // 0.015 Phase A end
        new THREE.Vector3(0, 2.55, 14.15), // 0.090 Phase B: Stationary anticipation pullback while door opens!
        new THREE.Vector3(0, 2.35, 3.2), // 0.165 Phase C: Glide cleanly through wide-open circular tunnel
        new THREE.Vector3(-1.2, 1.45, -6.8), // 0.320 Rotunda Dwell
        new THREE.Vector3(-2.35, 2.55, -10.6), // 0.440 Sweep high & outer-left to clear front relic at z=-11.9
        new THREE.Vector3(-0.85, 3.05, -13.8), // 0.490 Arc smoothly overhead into core axis
        new THREE.Vector3(0.0, 1.45, -15.5), // 0.520 Dead-center Vortex Plunge into (0, 1.35, -15.5)
      ],
      false,
      'centripetal',
    );

    const realmADesktopLook = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 2.55, 6.0),
        new THREE.Vector3(0, 2.55, 6.0),
        new THREE.Vector3(0, 2.55, 6.0),
        new THREE.Vector3(0, 1.85, -9.0),
        new THREE.Vector3(-0.05, 1.15, -14.8),
        new THREE.Vector3(0.0, 1.42, -15.5),
        new THREE.Vector3(0.0, 1.38, -15.5),
        new THREE.Vector3(0.0, 1.35, -21.0),
      ],
      false,
      'centripetal',
    );

    const realmAMobilePos = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 2.55, 16.0), // 0.000 Phase A Mobile Sealed Vault
        new THREE.Vector3(0, 2.55, 16.05), // 0.015
        new THREE.Vector3(0, 2.55, 16.25), // 0.090 Phase B Mobile stationary watch door unlock
        new THREE.Vector3(0, 2.35, 3.2), // 0.165 Phase C Clean tunnel entry
        new THREE.Vector3(0, 0.92, -5.8), // 0.320 Rotunda mobile upper framing
        new THREE.Vector3(-1.6, 2.45, -10.5), // 0.440 Sweep clear of front pedestal
        new THREE.Vector3(-0.55, 2.95, -13.6), // 0.490 Arc overhead into core axis
        new THREE.Vector3(0.0, 1.45, -15.5), // 0.520 Dead-center Vortex Plunge
      ],
      false,
      'centripetal',
    );

    const realmAMobileLook = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 2.55, 6.0),
        new THREE.Vector3(0, 2.55, 6.0),
        new THREE.Vector3(0, 2.55, 6.0),
        new THREE.Vector3(0, 1.85, -9.0),
        new THREE.Vector3(0, 0.32, -14.8),
        new THREE.Vector3(0.0, 1.42, -15.5),
        new THREE.Vector3(0.0, 1.38, -15.5),
        new THREE.Vector3(0.0, 1.35, -21.0),
      ],
      false,
      'centripetal',
    );

    const realmBDesktopPos = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 1.25, 11.0), // 0.52 Realm B entry down Waveguide Corridor
        new THREE.Vector3(0, 1.35, -3.5), // 0.60 Beat 02-A Capabilities Dwell
        new THREE.Vector3(0, 1.65, -17.5), // 0.73 Beat 02-B Principles Dwell (pylons parting)
        new THREE.Vector3(0, 1.1, -23.0), // 0.85 Approach Cryostat Monolith
        new THREE.Vector3(0, 0.55, -27.2), // 1.00 Contact Realm (5-deck Cryostat framed right 52%)
      ],
      false,
      'centripetal',
    );

    const realmBDesktopLook = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 1.15, -18.0),
        new THREE.Vector3(0, 1.15, -22.0),
        new THREE.Vector3(0.2, 0.95, -34.0),
        new THREE.Vector3(0.45, 0.5, -34.0),
        new THREE.Vector3(0.55, 0.3, -34.0),
      ],
      false,
      'centripetal',
    );

    const realmBMobilePos = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 1.25, 11.0),
        new THREE.Vector3(0, 1.35, -3.5),
        new THREE.Vector3(0, 1.65, -17.5),
        new THREE.Vector3(0, 1.15, -22.6),
        new THREE.Vector3(0, 0.65, -25.8), // 1.00 Mobile upper-42% Cryostat framing above Contact
      ],
      false,
      'centripetal',
    );

    const realmBMobileLook = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 1.15, -18.0),
        new THREE.Vector3(0, 1.15, -22.0),
        new THREE.Vector3(0, 0.95, -34.0),
        new THREE.Vector3(0, 0.68, -34.0),
        new THREE.Vector3(0, 0.55, -34.0),
      ],
      false,
      'centripetal',
    );

    return {
      realmADesktopPos,
      realmADesktopLook,
      realmAMobilePos,
      realmAMobileLook,
      realmBDesktopPos,
      realmBDesktopLook,
      realmBMobilePos,
      realmBMobileLook,
      remapA: buildMonotoneRemapper(REALM_A_KNOTS),
      remapB: buildMonotoneRemapper(REALM_B_KNOTS),
    };
  }, []);

  const scratchRef = useRef({
    posDesktop: new THREE.Vector3(),
    posMobile: new THREE.Vector3(),
    lookDesktop: new THREE.Vector3(),
    lookMobile: new THREE.Vector3(),
    targetPos: new THREE.Vector3(),
    targetLook: new THREE.Vector3(),
    inspectPos: new THREE.Vector3(),
    inspectLook: new THREE.Vector3(),
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => {
      prefersReducedMotionRef.current = mq.matches;
    };
    syncMotion();
    mq.addEventListener('change', syncMotion);

    const onPointerMove = (e: PointerEvent) => {
      if (window.innerWidth <= 0 || window.innerHeight <= 0) return;
      sanctuaryStore.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      sanctuaryStore.pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    return () => {
      mq.removeEventListener('change', syncMotion);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, []);

  useFrame((state, delta) => {
    const { camera, size } = state;
    const scratch = scratchRef.current;
    const dt = Math.min(delta, 0.05);
    const reduced = prefersReducedMotionRef.current;

    fpsFramesRef.current += 1;
    fpsElapsedRef.current += delta;
    if (fpsElapsedRef.current >= 0.4) {
      sanctuaryStore.fps = Math.max(1, Math.round(fpsFramesRef.current / fpsElapsedRef.current));
      fpsFramesRef.current = 0;
      fpsElapsedRef.current = 0;
    }

    const desktopWeight = smoothstep(768, 1024, size.width);
    const eased = sanctuaryStore.easedProgress;
    const isInspecting = sanctuaryStore.inspectedProjectId !== null;

    // Resolve active realm (Macro Inspection always stays inside Realm A Rotunda)
    const nextRealm: RealmId = !isInspecting && eased >= PORTAL_THRESHOLD ? 'quantum' : 'sanctuary';
    setActiveRealm(nextRealm);

    if (nextRealm === 'sanctuary') {
      const u = remapRailParameter(eased, rails.remapA);
      rails.realmADesktopPos.getPoint(u, scratch.posDesktop);
      rails.realmAMobilePos.getPoint(u, scratch.posMobile);
      rails.realmADesktopLook.getPoint(u, scratch.lookDesktop);
      rails.realmAMobileLook.getPoint(u, scratch.lookMobile);
    } else {
      const u = remapRailParameter(eased, rails.remapB);
      rails.realmBDesktopPos.getPoint(u, scratch.posDesktop);
      rails.realmBMobilePos.getPoint(u, scratch.posMobile);
      rails.realmBDesktopLook.getPoint(u, scratch.lookDesktop);
      rails.realmBMobileLook.getPoint(u, scratch.lookMobile);
    }

    scratch.targetPos.lerpVectors(scratch.posMobile, scratch.posDesktop, desktopWeight);
    scratch.targetLook.lerpVectors(scratch.lookMobile, scratch.lookDesktop, desktopWeight);

    // Compute Quantum Breach telemetry (peaking cleanly at exact t = 0.52)
    const breachIntensity =
      reduced || isInspecting ? 0 : computeAsymmetricBell(eased, 0.45, PORTAL_THRESHOLD, 0.555);
    const breachFlash =
      reduced || isInspecting ? 0 : computeAsymmetricBell(eased, 0.505, PORTAL_THRESHOLD, 0.538);

    sanctuaryStore.breachIntensity = breachIntensity;
    sanctuaryStore.breachFlash = breachFlash;
    sanctuaryStore.diveIntensity = breachIntensity;
    sanctuaryStore.quantumBeat = eased >= 0.67 ? 'principles' : 'capabilities';

    // Spatial Macro Inspection Camera Dive when inspectedProjectId is active
    const targetInspect = isInspecting ? 1 : 0;
    inspectDiveRef.current = THREE.MathUtils.damp(
      inspectDiveRef.current,
      targetInspect,
      reduced ? 24 : 10.0,
      dt,
    );

    if (inspectDiveRef.current > 0.0008) {
      scratch.inspectPos.lerpVectors(MOBILE_INSPECT_POS, DESKTOP_INSPECT_POS, desktopWeight);
      scratch.inspectLook.lerpVectors(MOBILE_INSPECT_LOOK, DESKTOP_INSPECT_LOOK, desktopWeight);
      scratch.targetPos.lerp(scratch.inspectPos, inspectDiveRef.current);
      scratch.targetLook.lerp(scratch.inspectLook, inspectDiveRef.current);
    }

    // Cursor parallax
    const pointerLambda = reduced ? 24 : 4.2;
    const rawPx = reduced ? 0 : THREE.MathUtils.clamp(sanctuaryStore.pointer.x, -1, 1);
    const rawPy = reduced ? 0 : THREE.MathUtils.clamp(sanctuaryStore.pointer.y, -1, 1);
    dampedPointerRef.current.x = THREE.MathUtils.damp(
      dampedPointerRef.current.x,
      rawPx,
      pointerLambda,
      dt,
    );
    dampedPointerRef.current.y = THREE.MathUtils.damp(
      dampedPointerRef.current.y,
      rawPy,
      pointerLambda,
      dt,
    );

    const inspectParallaxScale = 1 - 0.78 * inspectDiveRef.current;
    const parallaxStrength =
      (reduced ? 0 : THREE.MathUtils.lerp(0.35, 1.0, desktopWeight)) * inspectParallaxScale;
    scratch.targetPos.x += dampedPointerRef.current.x * 0.22 * parallaxStrength;
    scratch.targetPos.y += dampedPointerRef.current.y * 0.11 * parallaxStrength;
    scratch.targetLook.x += dampedPointerRef.current.x * 0.14 * parallaxStrength;
    scratch.targetLook.y += dampedPointerRef.current.y * 0.07 * parallaxStrength;

    const didRealmPortalFlip = initializedRef.current && nextRealm !== prevRealmRef.current;
    prevRealmRef.current = nextRealm;

    if (!initializedRef.current || didRealmPortalFlip) {
      // Bypass damping for 1 frame on initial mount or exact t = 0.60 portal transition
      initializedRef.current = true;
      dampedPosRef.current.copy(scratch.targetPos);
      dampedLookRef.current.copy(scratch.targetLook);
      prevRailXRef.current = scratch.targetPos.x;
      dampedBankRef.current = 0;
    } else {
      const railLambda = reduced ? 24 : 9.5;
      dampedPosRef.current.x = THREE.MathUtils.damp(
        dampedPosRef.current.x,
        scratch.targetPos.x,
        railLambda,
        dt,
      );
      dampedPosRef.current.y = THREE.MathUtils.damp(
        dampedPosRef.current.y,
        scratch.targetPos.y,
        railLambda,
        dt,
      );
      dampedPosRef.current.z = THREE.MathUtils.damp(
        dampedPosRef.current.z,
        scratch.targetPos.z,
        railLambda,
        dt,
      );

      dampedLookRef.current.x = THREE.MathUtils.damp(
        dampedLookRef.current.x,
        scratch.targetLook.x,
        railLambda,
        dt,
      );
      dampedLookRef.current.y = THREE.MathUtils.damp(
        dampedLookRef.current.y,
        scratch.targetLook.y,
        railLambda,
        dt,
      );
      dampedLookRef.current.z = THREE.MathUtils.damp(
        dampedLookRef.current.z,
        scratch.targetLook.z,
        railLambda,
        dt,
      );

      const lateralSpeed = dt > 0.0001 ? (dampedPosRef.current.x - prevRailXRef.current) / dt : 0;
      prevRailXRef.current = dampedPosRef.current.x;
      const desiredBank =
        reduced || inspectDiveRef.current > 0.2
          ? 0
          : THREE.MathUtils.clamp(-lateralSpeed * 0.012, -MAX_BANK_RAD, MAX_BANK_RAD);
      dampedBankRef.current = THREE.MathUtils.damp(
        dampedBankRef.current,
        desiredBank,
        reduced ? 24 : 5.0,
        dt,
      );
    }

    camera.position.copy(dampedPosRef.current);
    camera.lookAt(dampedLookRef.current);
    if (Math.abs(dampedBankRef.current) > 1e-5) {
      camera.rotateZ(dampedBankRef.current);
    }

    if (camera instanceof THREE.PerspectiveCamera) {
      const baseDesktopFov = nextRealm === 'quantum' ? 44 : 42;
      const baseMobileFov = 52;
      const desktopRailFov = THREE.MathUtils.lerp(baseDesktopFov, 62, breachIntensity);
      const mobileRailFov = THREE.MathUtils.lerp(baseMobileFov, 64, breachIntensity);
      const railFov = THREE.MathUtils.lerp(mobileRailFov, desktopRailFov, desktopWeight);

      const inspectFov = THREE.MathUtils.lerp(58, 40, desktopWeight);
      const targetFov = THREE.MathUtils.lerp(railFov, inspectFov, inspectDiveRef.current);
      const nextFov = didRealmPortalFlip
        ? targetFov
        : THREE.MathUtils.damp(camera.fov, targetFov, reduced ? 24 : 9.5, dt);

      if (Math.abs(camera.fov - nextFov) > 0.02) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
    }
  });

  return null;
}
