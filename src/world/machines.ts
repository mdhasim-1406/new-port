import * as THREE from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { withRim } from './materials';
import { PLACES } from './places';

/** World B: one machine at the anchor of each island, in page order. `lift` raises its centre to the flight path. */
const MACHINES = [
  { glb: 'gate', lift: 4.8 },
  { glb: 'aircast', lift: 4 },
  { glb: 'fraudshield', lift: 4 },
  { glb: 'helpdesk', lift: 3 },
  { glb: 'kreatiq', lift: 5 },
  { glb: 'aegis', lift: 3 },
  { glb: 'craft', lift: 4 },
  { glb: 'contact', lift: 6 },
];

/** metalness, roughness, glow */
const LOOK: Record<string, [number, number, number]> = {
  silicon: [0.9, 0.24, 0],
  hull: [0, 0.62, 0],
  plate: [0.25, 0.48, 0],
  dark: [0.6, 0.5, 0],
  gold: [1, 0.3, 0],
  copper: [1, 0.36, 0],
  radiator: [0.1, 0.38, 0],
  glass: [0.2, 0.06, 0],
  window: [0, 0.4, 1.6],
  warm: [0, 0.4, 3.2],
  cold: [0, 0.4, 2.6],
};
const GLOW: Record<string, string> = { window: '#ffcf8f', warm: '#ffb45e', cold: '#cfe4ff' };

/** What polished silicon reflects: a dark studio with one long warm strip, a cold one and a faint floor. */
function studio(renderer: THREE.WebGLRenderer) {
  const room = new THREE.Scene();
  room.background = new THREE.Color(0.012, 0.015, 0.02);
  const card = (w: number, h: number, at: [number, number, number], color: [number, number, number]) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), side: THREE.DoubleSide }));
    mesh.position.set(...at);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  card(9, 2.4, [-7, 5, 6], [9, 7.6, 6]);
  card(5, 13, [9, 2, -4], [4.2, 5.4, 7.2]);
  card(16, 7, [2, -9, 4], [0.62, 0.55, 0.48]);
  card(5, 1, [3, 8, -5], [3, 3, 3]);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const map = pmrem.fromScene(room, 0.03);
  pmrem.dispose();
  room.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
  return map;
}

const ease = THREE.MathUtils.smoothstep;

/** Every vertex knows the centre of its own loose piece. Move that into the mesh's compressed coordinates. */
function localisePieces(mesh: THREE.Mesh) {
  const centre = mesh.geometry.getAttribute('_centre');
  if (!centre) return;
  const local = new Float32Array(centre.count * 3);
  for (let i = 0; i < centre.count; i++) {
    local[i * 3] = (centre.getX(i) - mesh.position.x) / mesh.scale.x;
    local[i * 3 + 1] = (centre.getY(i) - mesh.position.y) / mesh.scale.y;
    local[i * 3 + 2] = (centre.getZ(i) - mesh.position.z) / mesh.scale.z;
  }
  mesh.geometry.setAttribute('piece', new THREE.BufferAttribute(local, 3));
  mesh.geometry.deleteAttribute('_centre');
}

export interface Machine {
  root: THREE.Group;
  /** Moving groups by name, each turning or sliding along its own axis. */
  parts: Record<string, { node: THREE.Group; axis: THREE.Vector3; home: THREE.Vector3 }>;
}

export function createMachines(scene: THREE.Scene, renderer: THREE.WebGLRenderer, loader: GLTFLoader) {
  const environment = studio(renderer);
  const rim = { value: new THREE.Color(1.5, 2.1, 3) };
  const mats = Object.fromEntries(
    Object.entries(LOOK).map(([name, [metalness, roughness, glow]]) => [
      name,
      withRim(new THREE.MeshStandardMaterial({
        vertexColors: true,
        metalness,
        roughness,
        envMap: environment.texture,
        envMapIntensity: 1.4,
        emissive: glow ? GLOW[name] : '#000000',
        emissiveIntensity: glow,
      }), rim),
    ]),
  );
  const machines: (Machine | null)[] = MACHINES.map(() => null);

  return {
    machines,
    count: MACHINES.length,
    async load(i: number) {
      const { glb, lift } = MACHINES[i];
      const gltf = await loader.loadAsync(`/station/${glb}.glb?v=1`);
      const root = new THREE.Group();
      root.position.set(...PLACES[i].at);
      root.position.y += lift;
      root.rotation.y = PLACES[i].yaw;
      const parts: Machine['parts'] = {};
      const carriedBy: Record<string, string> = {};
      for (const child of [...gltf.scene.children]) {
        if (!(child instanceof THREE.Mesh)) continue;
        const old = child.material as THREE.Material;
        child.material = mats[old.name] ?? mats.plate;
        old.dispose();
        child.castShadow = child.receiveShadow = !GLOW[old.name];
        const { group, pivot, axis, parent } = child.userData as { group: string; pivot?: number[]; axis?: number[]; parent?: string };
        if (group === 'static') {
          localisePieces(child);
          root.add(child);
          continue;
        }
        if (!parts[group]) {
          const node = new THREE.Group();
          node.position.fromArray(pivot ?? [0, 0, 0]);
          root.add(node);
          parts[group] = { node, axis: new THREE.Vector3().fromArray(axis ?? [0, 1, 0]).normalize(), home: node.position.clone() };
        }
        if (parent) carriedBy[group] = parent;
        child.position.sub(parts[group].home);
        localisePieces(child);
        parts[group].node.add(child);
      }
      // A ring hung in another ring turns with it.
      for (const [group, parent] of Object.entries(carriedBy)) {
        const { node, home } = parts[group];
        parts[parent].node.add(node);
        node.position.copy(home).sub(parts[parent].home);
        home.copy(node.position);
      }
      root.visible = false;
      scene.add(root);
      return (machines[i] = { root, parts });
    },
    /** 0 is dark, 1 is running. Windows wake first and die first; the warm lamps are the last to go out. */
    power(level: number) {
      ['window', 'cold', 'warm'].forEach((name, i) => {
        mats[name].emissiveIntensity = LOOK[name][2] * ease(level, name === 'warm' ? 0 : 0.6 - i * 0.3, name === 'warm' ? 0.35 : 1 - i * 0.3);
      });
    },
    lights: ['window', 'cold', 'warm'].map((name) => mats[name]),
    /** p is how far the visitor is through the chapter; it drives the story, time only keeps things alive. */
    update(i: number, time: number, p: number, city: number) {
      const parts = machines[i]?.parts;
      if (!parts) return;
      for (const [name, { node, axis, home }] of Object.entries(parts)) {
        const n = Number(name.at(-1)) || 0;
        const turn = (angle: number) => node.quaternion.setFromAxisAngle(axis, angle);
        const slide = (distance: number) => node.position.copy(home).addScaledVector(axis, distance);
        if (name.startsWith('spin')) turn(time * 0.06 + p * 1.6);
        else if (name === 'aim') turn(Math.sin(time * 0.12) * 0.25 + (1 - ease(p, 0, 0.5)) * 0.7);
        else if (name.startsWith('lamp')) node.children.forEach((o) => ((o as THREE.Mesh).material = n === city ? mats.warm : mats.glass));
        else if (name.startsWith('scan')) turn((n ? -1 : 1) * (time * 0.12 + p * 1.5));
        // The flagged container leaves the line, then the queue closes up behind it.
        else if (name === 'held0') slide(-4.05 * (1 - ease(p, 0.12, 0.45)));
        else if (name === 'cargo0' || name === 'cargo1') slide(3 * ease(p, 0.45, 0.75));
        // Four roles: the rings swing into place in turn, and only then does the core open.
        else if (name.startsWith('ring')) turn(Math.sin(time * 0.1 + n) * 0.06 + (1 - ease(p, 0.05 + n * 0.08, 0.35 + n * 0.08)) * (n % 2 ? -1.3 : 1.3));
        else if (name.startsWith('door')) slide(0.5 * ease(p, 0.58, 0.76));
        else if (name === 'sweep') turn(time * 0.5);
      }
    },
    dispose() {
      environment.dispose();
      Object.values(mats).forEach((m) => m.dispose());
    },
  };
}
