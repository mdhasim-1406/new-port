import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import suns from '../data/suns.json';

/** Time of day along the journey: u is the chapter position (0 = gate, 7 = lighthouse). */
const STOPS = [
  { u: 0, mix: [1, 0, 0], color: '#ffd3a0', fog: '#d8b294', hemi: '#ffe0bd', ground: '#7a4f38', power: 3.3, env: 0.62, night: 0 },
  { u: 2.6, mix: [1, 0, 0], color: '#ffcb92', fog: '#d4a98a', hemi: '#ffdcb6', ground: '#764a35', power: 3.3, env: 0.6, night: 0.05 },
  { u: 4.4, mix: [0, 1, 0], color: '#ffa45c', fog: '#bd8d78', hemi: '#e6c2bc', ground: '#64412f', power: 3.4, env: 0.55, night: 0.25 },
  { u: 5.6, mix: [0, 1, 0], color: '#ff9150', fog: '#a87d74', hemi: '#c8a8c0', ground: '#563a36', power: 3.0, env: 0.48, night: 0.45 },
  { u: 7, mix: [0, 0, 1], color: '#bcc2f4', fog: '#54506e', hemi: '#9c9ad2', ground: '#40303c', power: 1.9, env: 0.34, night: 1 },
].map((s) => ({ ...s, colors: [s.color, s.fog, s.hemi, s.ground].map((c) => new THREE.Color(c)) }));

/** Where the light comes from: low, ahead of the islands and to the left. */
const LIGHT = new THREE.Vector3(-0.66, 0.5, 0.56).normalize();
// Turn each photograph so its sun sits at the light's compass bearing.
const bearing = (v: number[]) => Math.atan2(v[2], v[0]);
const TURN = bearing(suns.day) - Math.atan2(LIGHT.z, LIGHT.x);

export function createSky(scene: THREE.Scene, renderer: THREE.WebGLRenderer, anchors: THREE.Vector3[], small: boolean) {
  const loader = new THREE.TextureLoader();
  const photo = (name: string) => {
    const t = loader.load(`/sky/${name}${small ? '_s' : ''}.webp`);
    t.wrapS = THREE.RepeatWrapping;
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    return t;
  };
  const skies = [photo('day'), photo('dusk'), photo('night')];
  const uniforms = {
    day: { value: skies[0] },
    dusk: { value: skies[1] },
    night: { value: skies[2] },
    weights: { value: new THREE.Vector3(1, 0, 0) },
    fogColor: { value: new THREE.Color() },
    turn: { value: TURN / (Math.PI * 2) },
  };

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(400, 48, 24),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      // Back to linear light, so the lens grades the sky with the rest of the scene.
      fragmentShader: `
        uniform sampler2D day, dusk, night; uniform vec3 weights, fogColor; uniform float turn; varying vec3 vDir;
        void main(){
          vec3 d = normalize(vDir);
          vec2 uv = vec2(atan(d.z, d.x) * 0.15915494 + 0.5 + turn, asin(clamp(d.y * 0.92 + 0.07, -1.0, 1.0)) * 0.31830989 + 0.5);
          vec3 col = texture2D(day, uv).rgb * weights.x + texture2D(dusk, uv).rgb * weights.y + texture2D(night, uv).rgb * weights.z;
          col = pow(col, vec3(2.2)) * vec3(1.16, 1.02, 0.9);
          col = mix(col, fogColor, smoothstep(0.1, -0.08, d.y));
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  );
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);

  const pmrem = new THREE.PMREMGenerator(renderer);
  let environment: THREE.WebGLRenderTarget | null = null;
  const lit = new Promise<void>((resolve) => {
    new HDRLoader().load(
      '/sky/day.hdr',
      (hdr) => {
        environment = pmrem.fromEquirectangular(hdr);
        scene.environment = environment.texture;
        scene.environmentRotation.set(0, TURN, 0);
        hdr.dispose();
        resolve();
      },
      undefined,
      () => resolve(),
    );
  });

  // Rendered volumetric clouds: banks around each island, mist on the flight path, and a sea below.
  const maps = [0, 1, 2, 3].map((i) => {
    const t = loader.load(`/sprites/cloud${i}.webp`);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
  interface Cloud { pos: THREE.Vector3; home: number; size: number; flip: number; base: number; phase: number; map: number; depth: number }
  const clouds: Cloud[] = [];
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const addCloud = (x: number, y: number, z: number, size: number, opacity: number) => {
    const map = Math.floor(rnd() * maps.length);
    clouds.push({ pos: new THREE.Vector3(x, y, z), home: x, size, flip: rnd() > 0.5 ? 1 : -1, base: opacity, phase: rnd() * 6, map, depth: 0 });
  };
  anchors.forEach((a, i) => {
    for (let n = 0; n < 8; n++) {
      const side = n % 2 ? 1 : -1;
      addCloud(a.x + side * (24 + rnd() * 30), a.y - 17 + rnd() * 16, a.z - 44 + rnd() * 34, 24 + rnd() * 26, 0.9);
    }
    const b = anchors[i + 1];
    if (!b) return;
    for (let n = 0; n < 6; n++) {
      const mid = a.clone().lerp(b, 0.3 + rnd() * 0.4);
      addCloud(mid.x + (n % 2 ? 1 : -1) * (24 + rnd() * 18), mid.y - 16 + rnd() * 14, mid.z + (rnd() - 0.5) * 10, 12 + rnd() * 14, 0.6);
    }
  });
  const rows = small ? 11 : 15;
  for (let i = 0; i < rows; i++) {
    const z = 40 - (i / rows) * 520;
    for (let x = -2; x <= 2; x++) addCloud(x * 46 + (rnd() - 0.5) * 22, -34 + rnd() * 7, z + (rnd() - 0.5) * 24, 58 + rnd() * 30, 0.95);
  }

  const tintUniform = { value: new THREE.Color() };
  const quad = new THREE.PlaneGeometry(1, 1);
  const groups = maps.map((map, index) => {
    const members = clouds.filter((c) => c.map === index);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index;
    geo.setAttribute('position', quad.getAttribute('position'));
    geo.setAttribute('uv', quad.getAttribute('uv'));
    const place = new THREE.InstancedBufferAttribute(new Float32Array(members.length * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const look = new THREE.InstancedBufferAttribute(new Float32Array(members.length * 3), 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('place', place);
    geo.setAttribute('look', look);
    const material = new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, tint: tintUniform },
      transparent: true,
      depthWrite: false,
      // look = width (negative mirrors), height, opacity
      vertexShader: `attribute vec3 place, look; varying vec2 vUv; varying float vAlpha;
        void main(){ vUv = look.x < 0.0 ? vec2(1.0 - uv.x, uv.y) : uv; vAlpha = look.z;
          vec4 mv = viewMatrix * vec4(place, 1.0); mv.xy += position.xy * vec2(abs(look.x), look.y);
          gl_Position = look.z < 0.01 ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 tint; varying vec2 vUv; varying float vAlpha;
        void main(){ vec4 c = texture2D(map, vUv); gl_FragColor = vec4(c.rgb * tint, c.a * vAlpha); if (gl_FragColor.a < 0.008) discard; }`,
    });
    const mesh = new THREE.Mesh(geo, material);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { members, place, look };
  });

  const hemi = new THREE.HemisphereLight('#ffffff', '#806050', 0.7);
  const sun = new THREE.DirectionalLight('#ffffff', 3);
  scene.add(hemi, sun, sun.target);
  const fog = new THREE.Fog('#b4c3d8', 80, 300);
  scene.fog = fog;
  const sunDir = new THREE.Vector3();
  const tint = new THREE.Color();
  const white = new THREE.Color('#ffffff');

  return {
    sun,
    sunDir,
    ready: lit,
    textures: [...skies, ...maps],
    update(u: number, time: number, camera: THREE.Camera) {
      let i = 0;
      while (i < STOPS.length - 2 && u > STOPS[i + 1].u) i++;
      const a = STOPS[i];
      const b = STOPS[i + 1];
      const k = THREE.MathUtils.smoothstep(u, a.u, b.u);
      const lerp = THREE.MathUtils.lerp;
      [sun.color, fog.color, hemi.color, hemi.groundColor].forEach((c, n) => c.copy(a.colors[n]).lerp(b.colors[n], k));
      uniforms.fogColor.value.copy(fog.color);
      uniforms.weights.value.set(lerp(a.mix[0], b.mix[0], k), lerp(a.mix[1], b.mix[1], k), lerp(a.mix[2], b.mix[2], k));
      sunDir.copy(LIGHT);
      sun.intensity = lerp(a.power, b.power, k);
      scene.environmentIntensity = lerp(a.env, b.env, k);
      const night = lerp(a.night, b.night, k);
      dome.position.copy(camera.position);

      tint.copy(white).lerp(sun.color, 0.6).multiplyScalar(1 - night * 0.55);
      tintUniform.value.copy(tint);
      for (const group of groups) {
        for (const c of group.members) {
          c.pos.x = c.home + Math.sin(time * 0.04 + c.phase) * 3;
          c.depth = c.pos.distanceTo(camera.position);
        }
        // Farthest first, so overlapping clouds blend correctly.
        group.members.sort((p, q) => q.depth - p.depth);
        group.members.forEach((c, n) => {
          // Thin out at the lens so flying through reads as mist, not a white wall.
          const alpha = c.base * THREE.MathUtils.smoothstep(c.depth, 6, 30) * (1 - THREE.MathUtils.smoothstep(c.depth, 190, 260));
          group.place.setXYZ(n, c.pos.x, c.pos.y, c.pos.z);
          group.look.setXYZ(n, c.size * c.flip, c.size * 0.667, alpha);
        });
        group.place.needsUpdate = true;
        group.look.needsUpdate = true;
      }
      return night;
    },
    dispose() {
      [...skies, ...maps].forEach((t) => t.dispose());
      environment?.dispose();
      pmrem.dispose();
    },
  };
}
