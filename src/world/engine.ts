import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { createDirector, glide, MACHINE_FRAMES, SHOT_COUNT, shotFor, shotPlace } from './camera';
import { createCrossing, LENGTH, SWAP } from './crossing';
import { createLens } from './lens';
import { createMachines } from './machines';
import { createMats } from './materials';
import { createNature, type NatureData } from './nature';
import { createOrbit } from './orbit';
import { PLACES, idle, type Nodes } from './places';
import { createSky } from './sky';

export interface Spot {
  title: string;
  text: string;
  at: [number, number, number];
  eye: [number, number, number];
}

export type WorldName = 'sky' | 'silicon';

export interface WorldHandle {
  /** Which world stands at the anchors. Machines load on first use. */
  setWorld: (name: WorldName) => Promise<void>;
  /** Load the other world and compile the crossing, so that one click is enough. */
  prepare: (name: WorldName) => Promise<void>;
  /** Take this world apart and build the other from it. `onTurn` fires once the page text has faded, before anything moves. */
  cross: (to: WorldName, skip: AbortSignal, onTurn: () => void) => Promise<void>;
  setCity: (index: number) => void;
  /** Free-look around one island; returns its points of interest. null goes back to the route. */
  explore: (index: number | null) => Spot[];
  goSpot: (index: number | null) => void;
  dispose: () => void;
}

// Unpack models off the main thread, so loading does not freeze the page.
const { useWorkers: startWorkers } = MeshoptDecoder;
startWorkers?.(2);

const clamp = THREE.MathUtils.clamp;
const smooth = THREE.MathUtils.smoothstep;
const lerp = THREE.MathUtils.lerp;
const UP = new THREE.Vector3(0, 1, 0);

function createBirds(scene: THREE.Scene) {
  const count = 18;
  const wing = new THREE.BufferGeometry();
  wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.18, 0, 0, 0.22, 1, 0, 0.1], 3));
  const material = new THREE.MeshBasicMaterial({ color: '#1d1a1c', side: THREE.DoubleSide });
  const wings = [1, -1].map((side) => {
    const mesh = new THREE.InstancedMesh(wing, material, count);
    mesh.frustumCulled = false;
    mesh.userData.side = side;
    scene.add(mesh);
    return mesh;
  });
  const body = new THREE.Object3D();
  const flap = new THREE.Matrix4();
  const out = new THREE.Matrix4();
  /** gone: 0 circling, 1 out of sight */
  return (time: number, centre: THREE.Vector3, gone: number) => {
    wings.forEach((m) => (m.visible = gone < 1));
    if (gone >= 1) return;
    for (let i = 0; i < count; i++) {
      const a = time * 0.07 + i * 0.09;
      body.position.set(
        centre.x + Math.cos(a) * 26 + Math.sin(i * 3.1) * 3,
        centre.y + 12 + Math.sin(i * 2.3) * 2 + Math.sin(time * 0.5 + i) * 0.5,
        centre.z + Math.sin(a) * 18 + Math.cos(i * 1.7) * 3,
      );
      body.position.x += gone * gone * (90 + (i % 5) * 16);
      body.position.y += gone * (4 + (i % 4) * 4);
      body.rotation.set(0, -a, 0);
      body.scale.setScalar(0.5);
      body.updateMatrix();
      const beat = Math.sin(time * 7 + i * 1.3) * 0.6;
      for (const mesh of wings) {
        const side = mesh.userData.side as number;
        flap.makeRotationZ(beat * side).multiply(out.makeScale(side, 1, 1));
        mesh.setMatrixAt(i, out.multiplyMatrices(body.matrix, flap));
      }
    }
    wings.forEach((m) => (m.instanceMatrix.needsUpdate = true));
  };
}

/**
 * One fixed canvas. Scroll chooses a shot; the camera flies there on its own eased curve, the text
 * arrives once it lands and each island performs its mechanism. Explore mode hands the camera over.
 */
export function createWorld(
  canvas: HTMLCanvasElement,
  sections: HTMLElement[],
  onProgress: (loaded: number, total: number) => void,
  onMotion: (speed: number, space: number, sift: number) => void,
): WorldHandle {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const root = canvas.parentElement!;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  // Integrated and older mobile chips cannot fill this scene at full detail and stay smooth.
  const weak = /Intel(?!.*Arc)|SwiftShader|llvmpipe|Mali-[GT][1-6]\d\b|Adreno \(TM\) [1-5]\d\d/.test(gpu);
  let dpr = Math.min(devicePixelRatio, weak ? 1 : 1.5);
  /** Highest resolution this device has not yet failed to keep smooth. */
  let ceiling = dpr;
  // Reading shader logs makes the page wait for the GPU, so only do it while developing.
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 900);
  const anchors = PLACES.map((p) => new THREE.Vector3(...p.at));
  const small = weak || coarse || Math.min(innerWidth, innerHeight) < 700;
  const lens = createLens(renderer, small, weak);
  const sky = createSky(scene, renderer, anchors, small);
  sky.sun.castShadow = true;
  sky.sun.shadow.mapSize.setScalar(small ? 1024 : 1536);
  sky.sun.shadow.bias = -0.0006;
  sky.sun.shadow.normalBias = 0.05;
  Object.assign(sky.sun.shadow.camera, { left: -15, right: 15, top: 18, bottom: -12, near: 1, far: 90 });

  const birds = createBirds(scene);
  const rim = { value: new THREE.Color() };
  const surfaces = createMats(small, Math.min(8, renderer.capabilities.getMaxAnisotropy()), rim);
  const mats = surfaces.mats;
  const nature = createNature(small);
  const lantern = new THREE.PointLight('#ffa640', 0, 34, 1.6);
  scene.add(lantern);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const station = createMachines(scene, renderer, loader);
  const giant = createOrbit(scene, small);
  const crossing = createCrossing(scene, small);
  let silicon = false;
  /** The crossing being played. `from` and `to` are 0 for sky, 1 for silicon. */
  let event: { mode: 1 | 2; t: number; done: () => void } | null = null;
  let gust = 0;
  let windTime = 0;
  let powered = 1;
  let stationLoad: Promise<void> | null = null;
  let islandLoad: Promise<void> | null = null;
  const islands = PLACES.map((place) => {
    const group = new THREE.Group();
    group.position.set(...place.at);
    group.rotation.y = place.yaw;
    group.visible = false;
    scene.add(group);
    return { root: group, nodes: {} as Nodes, update: null as null | ReturnType<typeof place.build>, spots: [] as Spot[], p: 0 };
  });

  let disposed = false;
  let city = 1;
  let shadowFor = -1;
  let shadowNight = 0;

  /** Draw a new model once into a single pixel, so its buffers reach the GPU now and not in the middle of a flight. */
  const warm = (group: THREE.Object3D) => {
    const { visible } = group;
    const culled: THREE.Object3D[] = [];
    group.traverse((o) => {
      if (o.frustumCulled) culled.push(o);
      o.frustumCulled = false;
    });
    group.visible = true;
    // Shrink the viewport, never clip: some drivers prepare clipped drawing separately, then stall on the first real frame.
    lens.target.viewport.set(0, 0, 1, 1);
    renderer.setRenderTarget(lens.target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    lens.target.viewport.set(0, 0, lens.target.width, lens.target.height);
    group.visible = visible;
    culled.forEach((o) => (o.frustumCulled = true));
  };

  const loadIslands = () => (islandLoad ??= (async () => {
    let done = 0;
    await Promise.all([surfaces.ready, sky.ready]);
    if (disposed) return;
    // Upload every texture now, so none arrives in the middle of a flight.
    [...surfaces.textures, ...sky.textures].forEach((t) => t.image && renderer.initTexture(t));
    for (const [i, place] of PLACES.entries()) {
      try {
        const [gltf, extra] = await Promise.all([
          loader.loadAsync(`/world/${place.glb}.glb?v=6`),
          fetch(`/world/${place.glb}.json?v=6`).then((r) => r.json() as Promise<NatureData & { spots?: Spot[] }>),
        ]);
        if (disposed) return;
        const island = islands[i];
        for (const child of [...gltf.scene.children]) {
          child.traverse((o) => {
            if (!(o instanceof THREE.Mesh)) return;
            const old = o.material as THREE.Material;
            o.material = mats[old.name] ?? mats.stone;
            o.castShadow = o.receiveShadow = true;
            old.dispose();
          });
          island.root.add(child);
          if (child.name === 'static') continue;
          const pivot = new THREE.Group();
          pivot.position.fromArray((child.userData.pivot as number[] | undefined) ?? [0, 0, 0]);
          island.root.add(pivot);
          island.root.updateMatrixWorld(true);
          pivot.attach(child);
          island.nodes[child.name] = pivot;
        }
        island.spots = extra.spots ?? [];
        island.update = place.build({ root: island.root, nodes: island.nodes, mats });
        nature.attach(island.root, extra);
        // Compile for the lens target, the variant that is actually drawn.
        renderer.setRenderTarget(lens.target);
        const compiled = renderer.compileAsync(island.root, camera, scene);
        renderer.setRenderTarget(null);
        await compiled;
        if (disposed) return;
        warm(island.root);
        shadowFor = -1;
      } catch (error) {
        console.error(`island ${place.glb} failed`, error);
        sections[i]?.classList.add('model-failed');
      }
      done += 1;
      if (!silicon) onProgress(done, PLACES.length);
    }
  })());

  let width = 1;
  let height = 1;
  let viewH = 1;
  let narrow = false;
  let tops: number[] = [];
  let spans: number[] = [];
  let decks: number[] = [];
  const measure = () => {
    viewH = innerHeight;
    tops = sections.map((s) => s.getBoundingClientRect().top + scrollY);
    spans = sections.map((s) => s.offsetHeight);
    decks = sections.map((s) => s.querySelector<HTMLElement>('.copy')!.offsetTop);
  };
  const resize = () => {
    width = canvas.clientWidth || innerWidth;
    height = canvas.clientHeight || innerHeight;
    narrow = width < 860 && height > width * 0.8;
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    lens.resize();
    camera.aspect = width / height;
    measure();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  const content = new ResizeObserver(measure);
  sections.forEach((s) => content.observe(s.querySelector('.copy')!));
  resize();

  // ---------- input ----------
  const pointer = new THREE.Vector2();
  const touches = new Map<number, THREE.Vector2>();
  let spin = 0;
  let exploring: number | null = null;
  const orbit = { yaw: 0, pitch: 0.4, dist: 34, target: new THREE.Vector3() };
  const current = { yaw: 0, pitch: 0.4, dist: 34, target: new THREE.Vector3() };
  const zoom = (factor: number) => (orbit.dist = clamp(orbit.dist * factor, 4, 62));
  const onUi = (e: Event) => (e.target as Element).closest?.('.copy, .bar, .explore-ui, dialog, a, button');
  const onDown = (e: PointerEvent) => {
    if (!onUi(e)) touches.set(e.pointerId, new THREE.Vector2(e.clientX, e.clientY));
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') pointer.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
    const last = touches.get(e.pointerId);
    if (!last) return;
    const dx = e.clientX - last.x;
    const dy = e.clientY - last.y;
    if (touches.size === 2 && exploring !== null) {
      const other = [...touches.entries()].find(([id]) => id !== e.pointerId)![1];
      zoom(last.distanceTo(other) / Math.max(1, Math.hypot(e.clientX - other.x, e.clientY - other.y)));
    } else if (exploring !== null) {
      orbit.yaw -= dx * 0.006;
      orbit.pitch = clamp(orbit.pitch + dy * 0.004, -0.12, 1.35);
    } else spin -= dx * 0.004;
    last.set(e.clientX, e.clientY);
  };
  const onUp = (e: PointerEvent) => touches.delete(e.pointerId);
  const onWheel = (e: WheelEvent) => {
    if (exploring === null || (e.target as Element).closest?.('.explore-ui')) return;
    e.preventDefault();
    zoom(Math.exp(e.deltaY * 0.0012));
  };
  addEventListener('pointerdown', onDown, { passive: true });
  addEventListener('pointermove', onMove, { passive: true });
  addEventListener('pointerup', onUp, { passive: true });
  addEventListener('pointercancel', onUp, { passive: true });
  addEventListener('wheel', onWheel, { passive: false });

  const setOrbit = (at: THREE.Vector3, eye: THREE.Vector3) => {
    const v = eye.clone().sub(at);
    orbit.target.copy(at);
    orbit.dist = v.length();
    orbit.pitch = Math.asin(clamp(v.y / orbit.dist, -1, 1));
    orbit.yaw = Math.atan2(v.x, v.z);
  };
  const overview = (i: number) => {
    const at = islands[i].root.localToWorld(new THREE.Vector3(0, 3, 0));
    const eye = islands[i].root.localToWorld(new THREE.Vector3(7, 3 + (narrow ? 22 : 14), narrow ? 46 : 34));
    setOrbit(at, eye);
  };

  const readU = () => {
    const y = scrollY;
    let i = 0;
    while (i < tops.length - 1 && y >= tops[i + 1]) i++;
    const last = i === tops.length - 1;
    return i + clamp((y - tops[i]) / Math.max(1, spans[i] - (last ? viewH : 0)), 0, 1);
  };

  const director = createDirector();
  const machineDirector = createDirector(MACHINE_FRAMES);
  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const otherPos = new THREE.Vector3();
  const otherLook = new THREE.Vector3();
  const freePos = new THREE.Vector3();
  const centre = new THREE.Vector3();
  const startU = readU();
  // Where the camera is along the shot list, and how fast it is moving there.
  let s = shotFor(clamp(Math.floor(startU), 0, sections.length - 1));
  let velocity = 0;
  let u = startU;
  let held = -1;
  let dwell = 0;
  let free = 0;
  let pace = 0;
  let roll = 0;
  let lastYaw = 0;
  let time = 0;
  let last = performance.now();
  let frames = 0;
  let windowStart = last;
  let steady = 0;
  let failed = 0;
  const shown: boolean[] = [];

  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    /** The camera keeps real time, so a slow frame never makes a trip longer. */
    const real = Math.min(0.25, (now - last) / 1000);
    last = now;
    const still = reduced.matches;
    if (!still) time += dt;
    let t = 0;
    /** How much of each world is here: 0 is all sky, 1 is all silicon. */
    let space = silicon ? 1 : 0;
    let staged = 0;
    let birdsGone = space;
    gust = 0;
    if (event) {
      t = event.t = Math.min(LENGTH, event.t + real * 1.4);
      const out = event.mode === 1;
      space = out ? smooth(t, 3.4, 10) : 1 - smooth(t, 4, 11.5);
      staged = smooth(t, 0, 3) * (1 - smooth(t, LENGTH - 2.4, LENGTH));
      birdsGone = out ? smooth(t, 0.4, 3.4) : 1 - smooth(t, 12, LENGTH);
      gust = out ? smooth(t, 0, 2) * (1 - smooth(t, 7.5, 9.5)) : smooth(t, 3, 6) * (1 - smooth(t, 11, 14)) * 0.6;
      powered = out ? smooth(t, 13, 15) : 1 - smooth(t, 0.2, 2);
    }
    windTime += dt * (1 + gust * 3.5);

    const raw = readU();
    const chapter = clamp(Math.floor(raw), 0, sections.length - 1);
    const shot = shotFor(chapter);
    u += (raw - u) * (still ? 1 : 1 - Math.exp(-4 * dt));
    if (still) {
      s = shot;
      velocity = 0;
    } else {
      // Long jumps (route links) fly faster, so no trip drags.
      const next = glide(s, shot, velocity, 0.5, Math.max(1.1, Math.abs(shot - s) * 1.2), real);
      s = clamp(next.value, 0, SHOT_COUNT - 1);
      velocity = next.velocity;
    }
    const arrived = Math.abs(s - shot) < 0.22;
    if (held !== shot) {
      held = shot;
      dwell = 0;
    } else if (arrived) dwell += dt;
    pace += (Math.min(1, Math.abs(velocity) / 0.9) - pace) * (1 - Math.exp(-5 * dt));
    onMotion(Math.max(pace, gust * 0.7), space, staged);
    root.toggleAttribute('data-flying', event !== null || (pace > 0.3 && exploring === null));
    free += ((exploring === null ? 0 : 1) - free) * (still ? 1 : 1 - Math.exp(-3.2 * dt));

    // ---------- the route camera ----------
    let fit = (space < 1 ? director : machineDirector).sample(s, pos, look);
    if (space > 0 && space < 1) {
      fit = lerp(fit, machineDirector.sample(s, otherPos, otherLook), space);
      pos.lerp(otherPos, space);
      look.lerp(otherLook, space);
    }
    if (!touches.size) spin *= Math.exp(-0.9 * dt);
    const push = clamp(u - chapter, 0, 1);
    // Held shots stay alive: a slow arc and a dolly in as you keep scrolling.
    const back = (narrow ? 1 + 0.45 * fit : 1 + 0.08 * fit) * (1.035 - push * 0.11 * fit) * (1 + staged * 0.12) * (narrow && height < 720 ? 1.2 : 1);
    offset.subVectors(pos, look).multiplyScalar(back);
    offset.applyAxisAngle(UP, (spin + pointer.x * 0.035 + Math.sin(time * 0.11) * 0.025) * fit + Math.sin((t / LENGTH) * Math.PI) * 0.3);
    pos.copy(look).add(offset);
    pos.y += -pointer.y * 0.7 * fit + Math.sin(time * 0.33) * 0.1;

    // ---------- the free camera ----------
    const k = still ? 1 : 1 - Math.exp(-3.6 * dt);
    current.target.lerp(orbit.target, k);
    current.pitch += (orbit.pitch - current.pitch) * k;
    current.dist += (orbit.dist - current.dist) * k;
    current.yaw += Math.atan2(Math.sin(orbit.yaw - current.yaw), Math.cos(orbit.yaw - current.yaw)) * k;
    const blend = smooth(free, 0, 1);
    if (blend > 0.001) {
      const flatDist = Math.cos(current.pitch) * current.dist;
      freePos.set(Math.sin(current.yaw) * flatDist, Math.sin(current.pitch) * current.dist, Math.cos(current.yaw) * flatDist);
      pos.lerp(freePos.add(current.target), blend);
      look.lerp(current.target, blend);
    }
    camera.position.copy(pos);
    camera.lookAt(look);
    // Haze starts just behind the subject, so neighbouring islands read as distance.
    const reach = pos.distanceTo(look);
    const fog = scene.fog as THREE.Fog;
    // Space has no haze: distance only dims what is several machines away.
    fog.near = reach + lerp(16, 60, space);
    fog.far = reach + lerp(110, 190, space);
    // Bank into turns during flights.
    const yaw = Math.atan2(pos.x - look.x, pos.z - look.z);
    const turn = Math.atan2(Math.sin(yaw - lastYaw), Math.cos(yaw - lastYaw)) / Math.max(dt, 0.001);
    lastYaw = yaw;
    roll += (clamp(turn * 0.07, -0.055, 0.055) * pace * (1 - blend) - roll) * (1 - Math.exp(-4 * dt));
    camera.rotateZ(roll);
    camera.fov = (narrow ? 52 : 40) + pace * 7 * (1 - blend);

    // Shift the projection so the island sits beside the text (wide) or above the deck (narrow).
    const a = Math.min(SHOT_COUNT - 2, Math.floor(s));
    const f = clamp(s - a, 0, 1);
    const shiftX = (n: number) => (narrow || n === 1 ? 0 : -width * lerp(0.215, 0.2, space) * (1 - staged));
    const shiftY = (n: number) => {
      if (!narrow || n === 1) return 0;
      const deck = decks[shotPlace(n)] ?? height * 0.55;
      return (height / 2 - (58 + (deck - 58) * 0.56)) * (1 - staged);
    };
    const ease = smooth(f, 0, 1);
    const offX = lerp(lerp(shiftX(a), shiftX(a + 1), ease), 0, blend);
    const offY = lerp(lerp(shiftY(a), shiftY(a + 1), ease), narrow ? height * 0.09 : 0, blend);
    camera.setViewOffset(width, height, offX, offY, width, height);
    if (import.meta.env.DEV) canvas.dataset.cam = [...camera.position.toArray(), offX, offY].map((v) => v.toFixed(2)).join(',');

    // ---------- text arrives after the camera does ----------
    sections.forEach((section, i) => {
      const on = exploring === null && !event && i === chapter && Math.abs(s - shot) < 0.35;
      if (on === shown[i]) return;
      shown[i] = on;
      section.toggleAttribute('data-off', !on);
    });

    // ---------- the world ----------
    const from = shotPlace(a);
    const to = shotPlace(a + 1);
    const near = exploring ?? (f < 0.5 ? from : to);
    islands.forEach((island, i) => {
      const inView = i === exploring || (i >= from && i <= (weak || coarse ? Math.max(to, from + 1) : to + 1));
      const machine = station.machines[i];
      const land = event ? (event.mode === 1 ? t < SWAP.gone[1] : t > SWAP.born[2]) : !silicon;
      const metal = event ? (event.mode === 1 ? t > SWAP.born[1] : t < SWAP.gone[2]) : silicon;
      island.root.visible = inView && land;
      if (machine) machine.root.visible = inView && metal;
      // Mechanisms hold still while the grains know where every surface is.
      if (event || !inView || !(silicon ? machine : island.update)) return;
      // Mechanisms play once you land, and scrolling can push them further.
      let goal = clamp(u - i, 0, 1);
      if (i === 0) goal = Math.max(clamp(u * 1.3, 0, 1), clamp(s * 2.5, 0, 1)) * 0.6; // the doors open ahead of you
      else if (exploring === i) goal = 0.75;
      else if (i === chapter && arrived) goal = Math.max(goal, Math.min(0.78, dwell / 4.5));
      island.p += (goal - island.p) * (1 - Math.exp(-2.6 * dt));
      if (silicon) return station.update(i, time, island.p, city);
      idle(island.nodes, time);
      island.update?.({ p: island.p, time, city });
    });

    sky.setSpace(space);
    if (event) {
      station.power(powered);
      crossing.set(t, height * dpr, station.lights);
    }
    const night = sky.update(lerp(shotPlace(a), shotPlace(a + 1), ease), time, camera);
    giant.update(smooth(space, 0.55, 1), camera, a, ease, lerp(from, to, ease), narrow, time, height * dpr);
    rim.value.copy(sky.sun.color);
    if (space < 1) {
      nature.update(windTime, night);
      surfaces.update(time);
    }
    centre.lerpVectors(anchors[from], anchors[to], ease);
    if (exploring !== null) centre.copy(anchors[exploring]);
    lantern.position.set(centre.x, centre.y + 7, centre.z + 8);
    lantern.intensity = (1 - space) * (14 + night * 90);
    birds(time, centre, birdsGone);
    sky.sun.target.position.copy(anchors[near]);
    sky.sun.position.copy(anchors[near]).addScaledVector(sky.sunDir, 45);
    const stage = near + (event && t > SWAP.gone[event.mode] ? 100 : 0);
    if (shadowFor !== stage || Math.abs(night - shadowNight) > 0.04) {
      shadowFor = stage;
      shadowNight = night;
      renderer.shadowMap.needsUpdate = true;
    }

    lens.uniforms.time.value = time;
    lens.uniforms.speed.value = pace;
    lens.uniforms.focus.value = clamp(0.5 + offY / height, 0.3, 0.75);
    lens.uniforms.soft.value = 1 - blend * 0.6;
    lens.render(scene, camera);
    if (event && t >= LENGTH) {
      const { done } = event;
      silicon = event.mode === 1;
      event = null;
      crossing.end();
      station.power(1);
      shadowFor = -1;
      done();
    }
    const count = String((silicon ? station.machines.filter(Boolean) : islands.filter((island) => island.update)).length);
    if (canvas.dataset.ready !== count) canvas.dataset.ready = count;

    // Trade resolution for smoothness. Loading stutter and background tabs say nothing about the GPU, so they are
    // not judged, and a lower resolution is only kept if the higher one has been tried and was too slow.
    frames += 1;
    const span = now - windowStart;
    if (event || Number(count) < PLACES.length || span > 4000) {
      frames = 0;
      windowStart = now;
    } else if (span > 2000) {
      const fps = (frames * 1000) / span;
      steady = fps > 56 ? steady + 1 : 0;
      if (fps < 50 && dpr > 0.75) {
        // The first drop may be a passing hiccup, so that level gets one more try.
        if (failed === dpr) ceiling = Math.max(0.75, dpr - 0.15);
        failed = dpr;
        dpr = Math.max(0.75, dpr - 0.15);
        resize();
      } else if (steady > 2 && dpr < ceiling && pace < 0.05) {
        dpr = Math.min(ceiling, dpr + 0.15);
        steady = 0;
        resize();
      }
      frames = 0;
      windowStart = now;
    }
  });

  const compile = (o: THREE.Object3D) => {
    renderer.setRenderTarget(lens.target);
    const compiled = renderer.compileAsync(o, camera, scene);
    renderer.setRenderTarget(null);
    return compiled;
  };
  /** Background work waits while the visitor is travelling. */
  const rest = async () => {
    do await new Promise((r) => setTimeout(r, 40));
    while (!disposed && !event && pace > 0.05);
  };
  const loadStation = () => (stationLoad ??= (async () => {
    for (let i = 0; i < station.count; i++) {
      try {
        const { root: group } = await station.load(i);
        if (!silicon) await rest();
        if (disposed) return;
        await compile(group);
        if (disposed) return;
        warm(group);
        shadowFor = -1;
      } catch (error) {
        console.error(`machine ${i} failed`, error);
        if (silicon) sections[i]?.classList.add('model-failed');
      }
      if (silicon) onProgress(i + 1, station.count);
    }
  })());
  const machineRoots = () => station.machines.flatMap((m) => (m ? [m.root] : []));
  let ready: Promise<void> | null = null;
  const prepare = () => (ready ??= (async () => {
    await loadStation();
    await loadIslands();
    if (disposed) return;
    await crossing.prepare(islands.map((island) => island.root), false, compile, warm, rest);
    await crossing.prepare(machineRoots(), true, compile, warm, rest);
    await compile(giant.group);
    if (!disposed) warm(giant.group);
  })());

  return {
    setWorld(name) {
      silicon = name === 'silicon';
      shadowFor = -1;
      return silicon ? loadStation() : loadIslands();
    },
    prepare,
    async cross(to, skip, onTurn) {
      if (event || (to === 'silicon') === silicon) return;
      await prepare();
      if (disposed) return;
      const i = clamp(Math.floor(readU()), 0, sections.length - 1);
      const land = islands[i];
      const machine = station.machines[i];
      // Reduced motion, a missing model or an early skip: a plain cut.
      if (reduced.matches || skip.aborted || !machine || !land.update) {
        silicon = to === 'silicon';
        shadowFor = -1;
        onTurn();
        return;
      }
      // The page changes its letters now, while the picture is still at rest.
      await new Promise((r) => setTimeout(r, 650));
      onTurn();
      await new Promise((r) => setTimeout(r, 120));
      if (disposed) return;
      // Both models take the same pose they will have at the end, so nothing jumps.
      station.update(i, time, land.p, city);
      idle(land.nodes, time);
      land.update({ p: land.p, time, city });
      const mode = to === 'silicon' ? 1 : 2;
      const roots = islands.map((island) => island.root);
      await crossing.begin(mode, mode === 1 ? land.root : machine.root, mode === 1 ? machine.root : land.root, roots, machineRoots());
      if (disposed) return;
      await new Promise<void>((done) => {
        event = { mode, t: 0, done };
        const finish = () => event && (event.t = LENGTH);
        if (skip.aborted) finish();
        else skip.addEventListener('abort', finish, { once: true });
      });
    },
    setCity(index) {
      city = index;
    },
    explore(index) {
      touches.clear();
      if (index === null || !islands[index].update) {
        exploring = null;
        return [];
      }
      exploring = index;
      overview(index);
      // Start the free camera from the current view, so entering is a move rather than a cut.
      const v = camera.position.clone().sub(orbit.target);
      current.target.copy(orbit.target);
      current.dist = v.length();
      current.pitch = Math.asin(clamp(v.y / current.dist, -1, 1));
      current.yaw = Math.atan2(v.x, v.z);
      return islands[index].spots;
    },
    goSpot(index) {
      if (exploring === null) return;
      const spot = index === null ? null : islands[exploring].spots[index];
      if (!spot) return overview(exploring);
      const { root: group } = islands[exploring];
      setOrbit(group.localToWorld(new THREE.Vector3(...spot.at)), group.localToWorld(new THREE.Vector3(...spot.eye)));
      if (narrow) orbit.dist *= 1.25;
    },
    dispose() {
      disposed = true;
      renderer.setAnimationLoop(null);
      observer.disconnect();
      content.disconnect();
      removeEventListener('pointerdown', onDown);
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerup', onUp);
      removeEventListener('pointercancel', onUp);
      removeEventListener('wheel', onWheel);
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) {
          o.geometry.dispose();
          const list = Array.isArray(o.material) ? o.material : [o.material];
          list.forEach((m) => m.dispose());
        }
      });
      surfaces.dispose();
      station.dispose();
      crossing.dispose();
      giant.dispose();
      nature.dispose();
      sky.dispose();
      lens.dispose();
      renderer.dispose();
    },
  };
}
