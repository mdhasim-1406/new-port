import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { sanctuaryStore } from '../lib/sanctuaryStore';

const RAIL_T_KNOTS = [0.0, 0.14, 0.36, 0.44, 0.54, 0.59, 0.65, 0.7, 0.84, 1.0] as const;
const MAX_BANK_RAD = THREE.MathUtils.degToRad(2.0);
const BREACH_START = 0.5;
const BREACH_END = 0.68;

// Spatial Macro Inspection Camera Dive targets around front relic anchor (0, 1.45, -11.9)
const DESKTOP_INSPECT_POS = new THREE.Vector3(0.0, 1.48, -8.25);
const DESKTOP_INSPECT_LOOK = new THREE.Vector3(0.92, 1.14, -11.9);
const MOBILE_INSPECT_POS = new THREE.Vector3(0.0, 1.05, -8.25);
const MOBILE_INSPECT_LOOK = new THREE.Vector3(0.0, 0.5, -11.9);

interface CurveKnotRemapper {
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
    if (s0 <= 0 || s1 <= 0) {
      slopes[i] = 0;
    } else {
      slopes[i] = (2 * s0 * s1) / (s0 + s1);
    }
  }

  // Enforce Fritsch-Carlson monotonicity bound per segment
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

  return { uKnots, slopes };
}

function remapRailParameter(t: number, remapper: CurveKnotRemapper): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;

  for (let i = 0; i < RAIL_T_KNOTS.length - 1; i++) {
    const t0 = RAIL_T_KNOTS[i];
    const t1 = RAIL_T_KNOTS[i + 1];
    if (t <= t1) {
      const h = t1 - t0;
      const s = (t - t0) / h;
      const s2 = s * s;
      const s3 = s2 * s;
      const u0 = remapper.uKnots[i];
      const u1 = remapper.uKnots[i + 1];
      const m0 = remapper.slopes[i];
      const m1 = remapper.slopes[i + 1];

      const value =
        (2 * s3 - 3 * s2 + 1) * u0 +
        (s3 - 2 * s2 + s) * h * m0 +
        (-2 * s3 + 3 * s2) * u1 +
        (s3 - s2) * h * m1;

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
 * Smooth C1 bell curve peaking at 1.0 at easedProgress = 0.59 across [0.50 .. 0.68].
 */
function computeBreachBell(easedProgress: number): number {
  if (easedProgress <= BREACH_START || easedProgress >= BREACH_END) return 0;
  const phase = (easedProgress - BREACH_START) / (BREACH_END - BREACH_START);
  const s = Math.sin(Math.PI * phase);
  return s * s;
}

/**
 * Scroll-driven CatmullRom camera rail with a zero-collision Vertical Vortex Arc
 * elevating up and over all Rotunda pedestals (y: 1.45 -> 3.45 -> 2.05 across
 * z: -6.8 -> -15.5 -> -26.5) while angling lookAt downward toward (0, 1.35, -15.5)
 * before lifting smoothly forward toward (0, 1.5, -42.0) in Chamber 02.
 */
export function CameraRail() {
  const prefersReducedMotionRef = useRef(false);
  const initializedRef = useRef(false);

  const dampedPosRef = useRef(new THREE.Vector3(0, 1.35, 14.5));
  const dampedLookRef = useRef(new THREE.Vector3(0, 1.45, 4.0));
  const dampedPointerRef = useRef(new THREE.Vector2(0, 0));
  const dampedBankRef = useRef(0);
  const inspectDiveRef = useRef(0);
  const prevRailXRef = useRef(0);

  const fpsFramesRef = useRef(0);
  const fpsElapsedRef = useRef(0);

  const rails = useMemo(() => {
    const desktopPosCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 1.35, 14.5), // 0.00 Threshold
        new THREE.Vector3(0, 1.35, 2.0), // 0.14 Archway glide
        new THREE.Vector3(-1.2, 1.45, -6.8), // 0.36 Rotunda (desktop right-of-centre framing)
        new THREE.Vector3(-0.92, 1.62, -7.8), // 0.44 Departure ascent initiation
        new THREE.Vector3(-0.24, 2.88, -11.4), // 0.54 Clear front relic (z = -11.9, max y ~ 2.2)
        new THREE.Vector3(0, 3.45, -15.5), // 0.59 Overhead vortex arc above core (0, 1.35, -15.5)
        new THREE.Vector3(0, 2.05, -26.5), // 0.65 Clear rear pedestal, descend into Chamber 02
        new THREE.Vector3(0, 1.65, -28.8), // 0.70 Inner Sanctum Dwell
        new THREE.Vector3(0, 1.56, -37.5), // 0.84 Transition into Eye
        new THREE.Vector3(0, 1.5, -45.5), // 1.00 Eye of the Singularity
      ],
      false,
      'centripetal',
    );

    const desktopLookCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 1.45, 4.0),
        new THREE.Vector3(0, 1.35, -9.0),
        new THREE.Vector3(-0.05, 1.15, -14.8),
        new THREE.Vector3(-0.02, 1.24, -15.2),
        new THREE.Vector3(0, 1.35, -15.8), // 0.54 Angle down into central vortex (0, 1.35, -15.5)
        new THREE.Vector3(0, 1.25, -20.5), // 0.59 Overhead pitch down (avoids gimbal singularity)
        new THREE.Vector3(0, 1.45, -40.0), // 0.65 Lift forward toward Chamber 02 horizon
        new THREE.Vector3(0, 1.5, -42.0), // 0.70 Inner Sanctum lookAt target
        new THREE.Vector3(0, 1.48, -51.0),
        new THREE.Vector3(0, 1.5, -53.5),
      ],
      false,
      'centripetal',
    );

    const mobilePosCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 1.35, 14.5),
        new THREE.Vector3(0, 1.35, 2.0),
        new THREE.Vector3(0, 0.92, -5.8), // 0.36 Rotunda (mobile upper-45% relic framing)
        new THREE.Vector3(0, 1.22, -7.2), // 0.44 Departure ascent initiation
        new THREE.Vector3(0, 2.82, -11.4), // 0.54 Clear front relic
        new THREE.Vector3(0, 3.45, -15.5), // 0.59 Overhead vortex peak
        new THREE.Vector3(0, 2.05, -26.5), // 0.65 Clear rear pedestal
        new THREE.Vector3(0, 1.65, -28.8), // 0.70 Inner Sanctum Dwell
        new THREE.Vector3(0, 1.56, -37.5),
        new THREE.Vector3(0, 1.5, -45.5),
      ],
      false,
      'centripetal',
    );

    const mobileLookCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 1.45, 4.0),
        new THREE.Vector3(0, 1.35, -9.0),
        new THREE.Vector3(0, 0.32, -14.8),
        new THREE.Vector3(0, 0.72, -15.2),
        new THREE.Vector3(0, 1.35, -15.8),
        new THREE.Vector3(0, 1.25, -20.5),
        new THREE.Vector3(0, 1.45, -40.0),
        new THREE.Vector3(0, 1.5, -42.0),
        new THREE.Vector3(0, 1.48, -51.0),
        new THREE.Vector3(0, 1.5, -53.5),
      ],
      false,
      'centripetal',
    );

    const remapper = buildMonotoneRemapper(RAIL_T_KNOTS);

    return {
      desktopPosCurve,
      desktopLookCurve,
      mobilePosCurve,
      mobileLookCurve,
      remapper,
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

    // Sample FPS every 0.4s without triggering React state updates
    fpsFramesRef.current += 1;
    fpsElapsedRef.current += delta;
    if (fpsElapsedRef.current >= 0.4) {
      sanctuaryStore.fps = Math.max(1, Math.round(fpsFramesRef.current / fpsElapsedRef.current));
      fpsFramesRef.current = 0;
      fpsElapsedRef.current = 0;
    }

    const desktopWeight = smoothstep(768, 1024, size.width);
    const eased = sanctuaryStore.easedProgress;
    const u = remapRailParameter(eased, rails.remapper);

    rails.desktopPosCurve.getPoint(u, scratch.posDesktop);
    rails.mobilePosCurve.getPoint(u, scratch.posMobile);
    rails.desktopLookCurve.getPoint(u, scratch.lookDesktop);
    rails.mobileLookCurve.getPoint(u, scratch.lookMobile);

    scratch.targetPos.lerpVectors(scratch.posMobile, scratch.posDesktop, desktopWeight);
    scratch.targetLook.lerpVectors(scratch.lookMobile, scratch.lookDesktop, desktopWeight);

    // Singularity Breach intensity (smooth bell peaking at 1.0 at easedProgress = 0.59)
    const isInspecting = sanctuaryStore.inspectedProjectId !== null;
    const diveIntensity = reduced || isInspecting ? 0 : computeBreachBell(eased);
    sanctuaryStore.diveIntensity = diveIntensity;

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

    // Subtle cursor parallax (zeroed under prefers-reduced-motion, softened during inspection)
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

    if (!initializedRef.current) {
      initializedRef.current = true;
      dampedPosRef.current.copy(scratch.targetPos);
      dampedLookRef.current.copy(scratch.targetLook);
      prevRailXRef.current = scratch.targetPos.x;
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
    }

    // Restrained banking roll (+/- 2.0 deg max, eased off during macro inspection)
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

    camera.position.copy(dampedPosRef.current);
    camera.lookAt(dampedLookRef.current);
    if (Math.abs(dampedBankRef.current) > 1e-5) {
      camera.rotateZ(dampedBankRef.current);
    }

    if (camera instanceof THREE.PerspectiveCamera) {
      const postBreachWeight = smoothstep(BREACH_START, BREACH_END, eased);
      const desktopRestFov = THREE.MathUtils.lerp(42, 44, postBreachWeight);
      const desktopRailFov = THREE.MathUtils.lerp(desktopRestFov, 54, diveIntensity);
      const mobileRailFov = THREE.MathUtils.lerp(52, 60, diveIntensity);
      const railFov = THREE.MathUtils.lerp(mobileRailFov, desktopRailFov, desktopWeight);

      const inspectFov = THREE.MathUtils.lerp(58, 40, desktopWeight);
      const targetFov = THREE.MathUtils.lerp(railFov, inspectFov, inspectDiveRef.current);
      const nextFov = THREE.MathUtils.damp(camera.fov, targetFov, reduced ? 24 : 9.5, dt);
      if (Math.abs(camera.fov - nextFov) > 0.02) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
    }
  });

  return null;
}
