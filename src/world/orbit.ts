import * as THREE from 'three';
import { MACHINE_FRAMES } from './camera';
import { PLACES } from './places';

/**
 * What holds World B together: one ringed giant. Every machine is a shepherd moon that keeps a gap open in the
 * ring and raises waves along its edges. The ring is made of the first world's sand.
 *
 * Nothing here may cover or tint a machine. Everything is blended in the opaque pass (CustomBlending, not
 * `transparent`, which three.js would draw last) with a negative renderOrder, and depth is cleared afterwards.
 */
const STEP = 58; // distance between neighbouring places along -Z
const GAP = 10.5;
/** Height of the ring under each place, relative to it, so the camera always looks across the ring from above. */
const LEVEL = [-1.2, -1, -1, -2, -1.5, -2, -1, -3.5];
const PATH = PLACES.map((p, i) => new THREE.Vector2(p.at[0], p.at[1] + LEVEL[i]));

const RING = /* glsl */ `
  uniform vec2 path[8]; uniform float camZ;
  vec2 course(float z){
    float s = clamp(-z / ${STEP}.0, 0.0, 6.999); int i = int(s);
    return mix(path[i], path[i + 1], smoothstep(0.0, 1.0, fract(s)));
  }
  // far ahead the ring bends away around the planet
  float bend(float z){ float far = max(camZ - z - 110.0, 0.0); return -far * far * 0.0013; }
  // the inner edge ripples ahead of each moon and the outer edge behind it, because the inner orbit is faster
  float wake(float z, float side){
    float s = clamp(-z / ${STEP}.0, 0.0, 7.0); float dz = (floor(s + 0.5) - s) * ${STEP}.0 * -side;
    return dz > 0.0 ? sin(dz * 0.62) * exp(-dz * 0.055) * smoothstep(0.0, 4.0, dz) : 0.0;
  }`;

const NOISE = /* glsl */ `
  float hash(float n){ return fract(sin(n * 127.1) * 43758.5453); }
  float line(float x){ float i = floor(x); return mix(hash(i), hash(i + 1.0), smoothstep(0.0, 1.0, fract(x))); }`;

/** Compass bearing from the camera to the machine, for every shot. */
const AIM = MACHINE_FRAMES.map(([place, eye, look]) => Math.atan2(look[0] - eye[0], eye[2] - look[2]) - PLACES[place].yaw);

function courseAt(z: number) {
  const s = THREE.MathUtils.clamp(-z / STEP, 0, 6.999);
  const i = Math.floor(s);
  return PATH[i].clone().lerp(PATH[i + 1], THREE.MathUtils.smoothstep(s - i, 0, 1));
}

export function createOrbit(scene: THREE.Scene, small: boolean) {
  const shared = { fade: { value: 1 }, path: { value: PATH }, camZ: { value: 0 }, time: { value: 0 }, pixels: { value: 800 } };
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);

  // ---------- the planet ----------
  const sun = { value: new THREE.Vector3() };
  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(1, 96, 64),
    new THREE.ShaderMaterial({
      uniforms: { time: shared.time, fade: shared.fade, sun },
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      vertexShader: `varying vec3 vN, vW; void main(){ vN = normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float time, fade; uniform vec3 sun; varying vec3 vN, vW; ${NOISE}
        float hash3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float noise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }
        void main(){
          vec3 n = normalize(vN); float t = time * 0.006;
          vec3 q = vec3(n.x * cos(t) - n.z * sin(t), n.y, n.x * sin(t) + n.z * cos(t));
          // wind shears the cloud tops into bands
          float swirl = noise(q * vec3(5.0, 22.0, 5.0)) - 0.5 + 0.5 * (noise(q * vec3(13.0, 60.0, 13.0)) - 0.5);
          float lat = n.y + swirl * 0.035;
          float band = line(lat * 11.0 + 40.0) * 0.6 + line(lat * 31.0 + 9.0) * 0.3 + line(lat * 83.0) * 0.1;
          vec3 col = mix(vec3(0.20, 0.135, 0.09), vec3(0.72, 0.58, 0.42), smoothstep(0.2, 0.8, band));
          col = mix(col, vec3(0.30, 0.33, 0.35), smoothstep(0.55, 0.95, abs(n.y)) * 0.7);
          float day = dot(n, sun);
          float lit = smoothstep(-0.06, 0.55, day);
          // the ring's own shadow, thrown on the cloud tops
          float shade = smoothstep(0.02, 0.05, n.y) * smoothstep(0.17, 0.12, n.y) * (0.45 + 0.4 * line(n.y * 160.0));
          float edge = 1.0 - max(dot(n, normalize(cameraPosition - vW)), 0.0);
          vec3 c = col * lit * (1.0 - shade) * 0.85;
          c += vec3(0.95, 0.72, 0.48) * pow(edge, 4.0) * smoothstep(-0.2, 0.4, day) * 0.5;
          gl_FragColor = vec4(c + vec3(0.0035, 0.0045, 0.006), smoothstep(1.0, 0.93, edge) * fade);
        }`,
    }),
  );
  planet.renderOrder = -8;
  planet.frustumCulled = false;
  group.add(planet);

  // ---------- the ring as a sheet of fine dust ----------
  const sheet = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1, 1, 90).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: shared,
      blending: THREE.CustomBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `${RING} varying vec3 vW;
        void main(){ vec3 p = vec3(position.x * 640.0, 0.0, camZ - 170.0 + position.z * 460.0); vec2 c = course(p.z);
          p.x += c.x + bend(p.z); p.y = c.y; vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `${RING} ${NOISE} uniform float fade; varying vec3 vW;
        void main(){
          float x = vW.x - course(vW.z).x - bend(vW.z), side = sign(x);
          float d = abs(x) - ${GAP.toFixed(1)} - wake(vW.z, side) * 3.2;
          if (d < 0.0) discard;
          float k = d * side;
          float away = distance(vW, cameraPosition);
          // fine lines only where there are pixels to hold them
          float fine = 1.0 - smoothstep(25.0, 110.0, away);
          float body = line(k * 0.09 + 70.0) * 0.55 + line(k * 0.33 + 20.0) * 0.3 + mix(0.5, line(k * 1.9), fine) * 0.15;
          float gaps = smoothstep(0.36, 0.56, body);
          float lip = exp(-d * 0.7) * 0.9;
          float a = (0.05 + 0.55 * body) * gaps * smoothstep(0.0, 14.0, d) + lip * 0.3;
          a *= smoothstep(4.0, 26.0, away) * (1.0 - smoothstep(210.0, 370.0, away)) * (1.0 - smoothstep(150.0, 300.0, abs(x)));
          vec3 sand = mix(vec3(0.17, 0.125, 0.085), vec3(0.50, 0.385, 0.265), body) + vec3(0.3, 0.22, 0.14) * lip;
          gl_FragColor = vec4(sand * 0.6, clamp(a, 0.0, 0.7) * fade);
        }`,
    }),
  );
  sheet.renderOrder = -7;
  sheet.frustumCulled = false;
  group.add(sheet);

  // ---------- grains you can tell apart, close to the camera ----------
  const count = small ? 6000 : 15000;
  const seed = Float32Array.from({ length: count * 4 }, Math.random);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
  const grains = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: shared,
      blending: THREE.CustomBlending,
      depthWrite: false,
      vertexShader: `${RING} attribute vec4 seed; uniform float time, pixels, fade; varying vec4 vC;
        void main(){
          float side = seed.x < 0.5 ? -1.0 : 1.0, spread = fract(seed.x * 2.0), d = spread * spread * 75.0;
          // inside orbits overtake the machine, outside orbits fall behind
          float z = seed.y * 190.0 - side * time * (0.5 + d * 0.012);
          z = camZ + 25.0 - mod(camZ + 25.0 - z, 190.0);
          vec2 c = course(z); float w = wake(z, side), near = exp(-d * 0.22);
          vec3 p = vec3(c.x + bend(z) + side * (${GAP.toFixed(1)} + d + w * 3.2 * near), c.y, z);
          p.y += (seed.z - 0.5) * (0.35 + 0.5 * near) + w * near * 1.5;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float size = (0.03 + 0.17 * pow(seed.w, 7.0)) * projectionMatrix[1][1] * 0.5 * pixels / -mv.z;
          gl_PointSize = clamp(size, 1.0, 16.0);
          gl_Position = projectionMatrix * mv;
          vC = vec4(mix(vec3(0.42, 0.31, 0.21), vec3(0.95, 0.78, 0.56), seed.w), fade * min(size, 1.0) * smoothstep(2.0, 9.0, -mv.z) * (1.0 - smoothstep(110.0, 165.0, -mv.z)));
        }`,
      fragmentShader: `varying vec4 vC; void main(){ float a = smoothstep(0.5, 0.3, length(gl_PointCoord - 0.5)) * vC.a; if (a < 0.02) discard; gl_FragColor = vec4(vC.rgb * (1.15 - gl_PointCoord.y * 0.7), a); }`,
    }),
  );
  grains.renderOrder = -6;
  grains.frustumCulled = false;
  group.add(grains);

  // ---------- boulders along the edges of the gap ----------
  const rock = new THREE.IcosahedronGeometry(1, 1);
  const at = rock.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i);
    const bump = Math.sin(v.x * 3.1 + 1) * Math.sin(v.y * 2.7) * 0.2 + Math.sin(v.z * 5.3 + v.x * 4.1) * 0.1;
    v.multiplyScalar(1 + bump).toArray(at.array, i * 3);
  }
  rock.computeVertexNormals();
  const rocks = new THREE.InstancedMesh(rock, new THREE.MeshStandardMaterial({ color: '#8a6d50', roughness: 0.95 }), small ? 90 : 170);
  const rockCount = rocks.count;
  const o = new THREE.Object3D();
  for (let i = 0; i < rocks.count; i++) {
    const z = 20 - Math.random() * 470;
    const c = courseAt(z);
    const side = Math.random() < 0.5 ? -1 : 1;
    o.position.set(c.x + side * (GAP + 1 + Math.random() ** 2 * 34), c.y + (Math.random() - 0.5) * 0.6, z);
    o.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    o.scale.set(1, 0.7, 0.85).multiplyScalar(0.12 + Math.random() ** 4 * 0.75);
    o.updateMatrix();
    rocks.setMatrixAt(i, o.matrix);
  }
  rocks.renderOrder = -5;
  rocks.frustumCulled = false;
  rocks.onAfterRender = (renderer) => renderer.clearDepth();
  group.add(rocks);

  return {
    group,
    /** shot + ease is the position in the shot list; u is the same in chapters. */
    update(fade: number, camera: THREE.PerspectiveCamera, shot: number, ease: number, u: number, narrow: boolean, time: number, pixels: number) {
      group.visible = fade > 0;
      if (!group.visible) return;
      shared.fade.value = fade;
      rocks.count = Math.floor(rockCount * fade);
      shared.camZ.value = camera.position.z;
      shared.time.value = time;
      shared.pixels.value = pixels;
      // Too far away to come closer, but the orbit slowly carries it round and changes its phase.
      // It always hangs up and to the left of the machine, never behind it.
      const bearing = THREE.MathUtils.lerp(AIM[shot], AIM[shot + 1], ease) - THREE.MathUtils.degToRad(narrow ? 11 : 32);
      const height = THREE.MathUtils.degToRad(narrow ? 14 : 9);
      planet.position.set(Math.sin(bearing) * Math.cos(height), Math.sin(height), -Math.cos(bearing) * Math.cos(height)).multiplyScalar(360).add(camera.position);
      planet.scale.setScalar(narrow ? 36 : 88);
      const phase = THREE.MathUtils.degToRad(-62 - u * 11);
      sun.value.set(Math.sin(phase), 0.24, Math.cos(phase)).normalize();
    },
    dispose() {
      group.traverse((m) => {
        if (m instanceof THREE.Mesh || m instanceof THREE.Points) {
          m.geometry.dispose();
          (m.material as THREE.Material).dispose();
        }
      });
    },
  };
}
