import * as THREE from 'three';
import forecast from '../data/forecast.json';

import type { Mats } from './materials';
export type Nodes = Record<string, THREE.Group>;
type Vec = [number, number, number];

export interface Ctx {
  root: THREE.Group;
  nodes: Nodes;
  mats: Mats;
}
export interface Frame {
  p: number;
  time: number;
  city: number;
}

export interface Place {
  glb: string;
  at: Vec;
  yaw: number;
  build: (ctx: Ctx) => (f: Frame) => void;
}

const ease = (p: number, a: number, b: number) => THREE.MathUtils.smoothstep(p, a, b);
const home = (o: THREE.Object3D) => (o.userData.home ??= o.position.clone()) as THREE.Vector3;

/** Ambient motion shared by every island, driven by node name prefixes. */
export function idle(nodes: Nodes, time: number) {
  let i = 0;
  for (const [name, n] of Object.entries(nodes)) {
    i++;
    if (name.startsWith('spin_')) {
      if (name.startsWith('spin_sun') || name.startsWith('spin_arm')) n.rotation.set(time * 0.22 * i, time * 0.31, 0);
      else n.rotation.y = time * (name.startsWith('spin_cups') ? 2.4 : 0.35);
    } else if (name.startsWith('orbit_')) n.rotation.y = Math.sin(time * 0.14 + i) * 0.55;
    else if (name === 'roll_drum') n.rotation.x = time * 0.25;
    else if (name === 'roll_wheel') n.rotation.z = -time * 0.45;
    else if (name.startsWith('roll_')) n.rotation.z = time * 0.09;
    else if (name.startsWith('bob_flag')) n.rotation.x = Math.sin(time * 1.3 + i) * 0.07;
    else if (name.startsWith('bob_')) n.position.y = home(n).y + Math.sin(time * 0.6 + i * 1.7) * (name.startsWith('bob_rock') ? 0.45 : 0.3);
  }
}

const gate: Place['build'] = ({ nodes }) => (f) => {
  const open = ease(f.p, 0.12, 0.5);
  if (nodes.door_l) nodes.door_l.rotation.y = open * 1.85;
  if (nodes.door_r) nodes.door_r.rotation.y = -open * 1.85;
};

const aircast: Place['build'] = ({ root }) => {
  const cities = forecast.cities;
  const peak = Math.max(...cities.flatMap((c) => c.rows.flat()));
  const order = [...cities.keys()].sort((a, b) => Math.max(...cities[b].rows.flat()) - Math.max(...cities[a].rows.flat()));
  const data = new THREE.Group();
  data.position.set(0, 0.52, 0);
  root.add(data);
  const bands: THREE.MeshBasicMaterial[] = [];
  const lines: THREE.MeshBasicMaterial[] = [];
  cities.forEach((c, i) => {
    const z = 0.7 + order.indexOf(i) * 0.95;
    const x = (n: number) => -4.8 + (n / (c.rows.length - 1)) * 9.6;
    const y = (v: number) => (v / peak) * 4.2;
    const verts: number[] = [];
    const index: number[] = [];
    const actual: THREE.Vector3[] = [];
    c.rows.forEach(([value, p10, p90], n) => {
      verts.push(x(n), y(p10), z, x(n), y(p90), z);
      actual.push(new THREE.Vector3(x(n), y(value), z + 0.02));
      if (n) index.push(2 * n - 2, 2 * n, 2 * n - 1, 2 * n - 1, 2 * n, 2 * n + 1);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(index);
    const band = new THREE.MeshBasicMaterial({ color: '#f6efe0', transparent: true, side: THREE.DoubleSide, depthWrite: false });
    const line = new THREE.MeshBasicMaterial({ color: '#fff6e0', transparent: true });
    bands.push(band);
    lines.push(line);
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(actual), 220, 0.035, 5);
    data.add(new THREE.Mesh(geo, band), new THREE.Mesh(tube, line));
  });
  let shown = -1;
  return (f) => {
    data.scale.y = 0.03 + 0.97 * ease(f.p, 0.08, 0.34);
    if (shown === f.city) return;
    shown = f.city;
    bands.forEach((m, i) => {
      m.color.set(i === shown ? '#ffb04a' : '#e8f4f0');
      m.opacity = i === shown ? 0.82 : 0.16;
      lines[i].opacity = i === shown ? 1 : 0.28;
    });
  };
};

const fraud: Place['build'] = ({ root, nodes }) => {
  const count = 22;
  const parcels = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.42, 0.5), new THREE.MeshStandardMaterial({ roughness: 0.7 }), count);
  parcels.castShadow = true;
  parcels.frustumCulled = false;
  root.add(parcels);
  const colors = [new THREE.Color('#e9d9b8'), new THREE.Color('#c8943c'), new THREE.Color('#c8402a')];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const pos = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  return (f) => {
    const gateOpen = 0.5 + 0.5 * Math.sin(f.time * 1.8);
    if (nodes.bob_shutter) nodes.bob_shutter.position.y = home(nodes.bob_shutter).y - gateOpen * 0.35;
    for (let i = 0; i < count; i++) {
      const u = (i / count + f.time * 0.035 + f.p * 0.35) % 1;
      const flagged = i % 6 === 2;
      const x = -6.6 + u * 14.6;
      pos.set(x, 1.55, 1.0);
      let yaw = 0;
      // Flagged cases leave the bridge after the gate and drop into the holding yard.
      if (flagged && x > 4.9) {
        const k = Math.min(1, (x - 4.9) / 2.6);
        pos.set(4.9 + k * 2.5 + ((i % 3) - 1) * 0.55 * k, 1.55 - k * 0.95 + Math.sin(k * Math.PI) * 1.6, 1 + k * 3.6);
        yaw = k * 2.4 + i;
      }
      q.setFromEuler(e.set(0, yaw, 0));
      parcels.setMatrixAt(i, m.compose(pos, q, one));
      parcels.setColorAt(i, colors[flagged && x > -3.2 ? 2 : i % 2]);
    }
    parcels.instanceMatrix.needsUpdate = true;
    if (parcels.instanceColor) parcels.instanceColor.needsUpdate = true;
  };
};

const helpdesk: Place['build'] = ({ nodes, mats }) => (f) => {
  const solve = ease(f.p, 0.12, 0.6);
  for (let i = 0; i < 4; i++) {
    const wall = nodes[`lock_${i}`];
    if (wall) wall.rotation.y = (1 - solve) * (i % 2 ? -1 : 1) * (0.9 + i * 0.55 + Math.sin(f.time * 0.3 + i) * 0.2);
  }
  const lit = Math.floor(ease(f.p, 0.2, 0.68) * 9.999);
  for (let i = 0; i < 9; i++) {
    nodes[`lamp_${i}`]?.traverse((o) => {
      if (o instanceof THREE.Mesh && (o.material === mats.glow || o.material === mats.off)) o.material = i < lit ? mats.glow : mats.off;
    });
  }
};

const kreatiq: Place['build'] = ({ nodes }) => {
  const blocks = Object.keys(nodes).filter((n) => n.startsWith('build_')).length;
  return (f) => {
    const done = ease(f.p, 0.06, 0.72) * (blocks + 3);
    for (let i = 0; i < blocks; i++) {
      const b = nodes[`build_${i}`];
      const k = THREE.MathUtils.clamp(done - i, 0, 1);
      const left = (1 - k) * (1 - k);
      const h = home(b);
      b.position.set(h.x * (1 + left * 0.9), h.y + left * 3.6 + Math.sin(f.time + i) * 0.25 * left, h.z * (1 + left * 0.9));
      b.rotation.set(left * 0.8, left * 1.6, 0);
    }
  };
};

const aegis: Place['build'] = ({ nodes }) => {
  const up = new THREE.Vector3(0, 1, 0);
  const axis = new THREE.Vector3();
  return (f) => {
    const open = ease(f.p, 0.2, 0.62);
    for (let i = 0; i < 6; i++) {
      const petal = nodes[`petal_${i}`];
      if (!petal) continue;
      axis.copy(home(petal)).setY(0).normalize();
      axis.crossVectors(up, axis);
      petal.quaternion.setFromAxisAngle(axis, -0.06 + open * (0.72 + Math.sin(f.time * 1.2 + i) * 0.05));
    }
  };
};

const TEETH = [22, 14, 26, 16, 18];

const craft: Place['build'] = ({ nodes }) => {
  const gears = TEETH.map((_, i) => nodes[`gear_${i}`]);
  const phase = [0];
  const ratio = [1];
  for (let i = 1; i < gears.length; i++) {
    const a = gears[i - 1].position;
    const b = gears[i].position;
    const dir = Math.atan2(b.y - a.y, b.x - a.x);
    const pa = (Math.PI * 2) / TEETH[i - 1];
    const u = THREE.MathUtils.euclideanModulo((dir - phase[i - 1]) / pa, 1);
    phase[i] = dir + Math.PI - ((Math.PI * 2) / TEETH[i]) * (0.5 - u);
    ratio[i] = (-ratio[i - 1] * TEETH[i - 1]) / TEETH[i];
  }
  return (f) => {
    const turn = f.time * 0.22 + f.p * 4;
    gears.forEach((g, i) => (g.rotation.z = phase[i] + ratio[i] * turn));
  };
};

const lighthouse: Place['build'] = ({ root }) => {
  const beam = new THREE.Group();
  beam.position.set(0, 12.85, -1.2);
  const geo = new THREE.ConeGeometry(3.0, 30, 48, 24, true);
  geo.translate(0, -15, 0);
  const at = geo.attributes.position;
  const fade = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) fade.fill(Math.pow(Math.max(0, 1 + at.getY(i) / 30), 3), i * 3, i * 3 + 3);
  geo.setAttribute('color', new THREE.BufferAttribute(fade, 3));
  geo.rotateZ(Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
    vertexShader: `attribute vec3 color; varying float vFade; varying vec3 vN; varying vec3 vView;
      void main(){ vFade = color.r; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vView = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    // Faint toward the silhouette, so the beam reads as light in haze rather than a solid cone.
    fragmentShader: `varying float vFade; varying vec3 vN; varying vec3 vView;
      void main(){ float core = pow(abs(dot(normalize(vN), normalize(vView))), 5.0); gl_FragColor = vec4(vec3(1.0, 0.72, 0.36) * vFade * core * 0.4, 1.0); }`,
  });
  const second = new THREE.Mesh(geo, material);
  second.rotation.y = Math.PI;
  beam.add(new THREE.Mesh(geo, material), second);
  root.add(beam);
  return (f) => {
    beam.rotation.y = f.time * 0.45;
  };
};

export const PLACES: Place[] = [
  {
    glb: 'gate',
    at: [0, 0, 0],
    yaw: 0,
    build: gate,
  },
  { glb: 'aircast', at: [12, -3, -58], yaw: -0.2, build: aircast },
  {
    glb: 'fraud',
    at: [-14, 2, -116],
    yaw: 0.22,
    build: fraud,
  },
  {
    glb: 'helpdesk',
    at: [12, -5, -174],
    yaw: -0.18,
    build: helpdesk,
  },
  { glb: 'kreatiq', at: [-12, 0, -232], yaw: 0.2, build: kreatiq },
  { glb: 'aegis', at: [13, -2, -290], yaw: -0.22, build: aegis },
  { glb: 'craft', at: [-10, 3, -348], yaw: 0.16, build: craft },
  {
    glb: 'lighthouse',
    at: [0, -2, -406],
    yaw: 0,
    build: lighthouse,
  },
];
