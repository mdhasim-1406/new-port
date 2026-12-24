import * as THREE from 'three';
import { PLACES } from './places';

type Vec = [number, number, number];

/** The shot list: composed frames the camera lands on. [island, camera, look target, widen on phones] */
const FRAMES: [number, Vec, Vec, number][] = [
  [0, [3, 10, 43], [0, 6.4, 0], 1], // the gate, wide
  [0, [0, 4.6, 14], [0, 5.2, -8], 0.12], // at the doors as they open
  [1, [11, 12, 35], [0, 3.6, 0], 1],
  [2, [-12, 8, 34], [0, 3.6, 0], 1],
  [3, [9, 15, 37], [0, 2.4, 0], 1],
  [4, [-8, 6, 36], [0, 5, 0], 1],
  [5, [10, 13, 33], [0, 3, 0], 1],
  [6, [-7, 9, 33], [0, 4, 0], 1],
  [7, [12, 11, 45], [0, 7, 0], 1],
];

/** The same stops in World B, framed closer and from lower down, so the machines feel larger than you. */
export const MACHINE_FRAMES: typeof FRAMES = [
  [0, [5, 1.5, 36], [0, 3.2, 0], 1],
  [0, [0, 4.8, 22], [0, 4.8, -8], 1.1], // on the axis, the next machine framed inside the ring
  [1, [-11, 7.5, 25.5], [0, 3.6, 0], 1.45],
  [2, [14.5, 8.5, 23], [0, 3.6, 0], 1.45],
  [3, [2, 3.5, 31], [0, 3, 0], 1],
  [4, [-16, 1, 27], [0, 5, 0], 1],
  [5, [8, 13, 28], [0, 3, 0], 1],
  [6, [-14, 7, 28], [0, 4, 0], 1],
  [7, [8, 2, 33], [0, 5.6, 0], 1.6],
];

export const SHOT_COUNT = FRAMES.length;
export const shotPlace = (shot: number) => FRAMES[shot][0];
/** Which shot a scroll position asks for. The gate chapter has two: outside, then at the doors. */
export const shotFor = (chapter: number, progress: number) => (chapter === 0 ? (progress > 0.3 ? 1 : 0) : chapter + 1);

export function createDirector(frames = FRAMES) {
  const UP = new THREE.Vector3(0, 1, 0);
  const shots = frames.map(([place, pos, look, fit]) => {
    const at = new THREE.Vector3(...PLACES[place].at);
    const world = (v: Vec) => new THREE.Vector3(...v).applyAxisAngle(UP, PLACES[place].yaw).add(at);
    return { pos: world(pos), look: world(look), fit };
  });

  // One smooth curve through every shot, with waypoints that shape each flight.
  const points: THREE.Vector3[] = [shots[0].pos];
  const knots = [0];
  for (let k = 1; k < shots.length; k++) {
    const a = shots[k - 1].pos;
    const b = shots[k].pos;
    if (k === 2) {
      // Straight through the open doors, then climb.
      points.push(new THREE.Vector3(0, 4.8, -2), new THREE.Vector3(2, 10, -24));
    } else if (k > 2) {
      // Rise and swing wide, alternating sides, like a crane move.
      const mid = a.clone().lerp(b, 0.5);
      mid.x += (k % 2 ? 1 : -1) * 11;
      mid.y += 8;
      points.push(mid);
    }
    points.push(b);
    knots.push(points.length - 1);
  }
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  // Distance table per flight, so equal steps of progress cover equal distance.
  const STEPS = 80;
  const probe = new THREE.Vector3();
  const flights = shots.slice(1).map((_, i) => {
    const at = (n: number) => (knots[i] + (knots[i + 1] - knots[i]) * (n / STEPS)) / (points.length - 1);
    const previous = curve.getPoint(at(0), new THREE.Vector3());
    const length = [0];
    for (let n = 1; n <= STEPS; n++) {
      curve.getPoint(at(n), probe);
      length.push(length[n - 1] + probe.distanceTo(previous));
      previous.copy(probe);
    }
    return { at, length };
  });
  const along = (i: number, f: number) => {
    const { at, length } = flights[i];
    const goal = f * length[STEPS];
    let n = 1;
    while (n < STEPS && length[n] < goal) n++;
    return at(n - 1 + (goal - length[n - 1]) / Math.max(1e-6, length[n] - length[n - 1]));
  };

  return {
    /** s is a position in shot space: 2.5 is half way between shot 2 and shot 3. */
    sample(s: number, pos: THREE.Vector3, look: THREE.Vector3) {
      const i = Math.min(shots.length - 2, Math.max(0, Math.floor(s)));
      const f = THREE.MathUtils.clamp(s - i, 0, 1);
      curve.getPoint(along(i, f), pos);
      // The camera turns toward the destination early, then settles.
      look.lerpVectors(shots[i].look, shots[i + 1].look, THREE.MathUtils.smootherstep(f, 0, 0.75));
      return THREE.MathUtils.lerp(shots[i].fit, shots[i + 1].fit, THREE.MathUtils.smoothstep(f, 0, 1));
    },
  };
}

/** Critically damped spring with a speed limit: eases in, cruises and eases out without overshoot. */
export function glide(current: number, target: number, velocity: number, smoothTime: number, maxSpeed: number, dt: number) {
  const omega = 2 / smoothTime;
  const x = omega * dt;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = THREE.MathUtils.clamp(current - target, -maxSpeed * smoothTime, maxSpeed * smoothTime);
  const temp = (velocity + omega * change) * dt;
  return { value: current - change + (change + temp) * decay, velocity: (velocity - omega * temp) * decay };
}
