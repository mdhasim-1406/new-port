import * as THREE from 'three';
import { PLACES } from './places';

/**
 * The two crossings. Both worlds share the screen, divided by one moving front. Sky to Silicon: a wind front
 * crosses the island, and the sand it lifts locks into the machine right behind it. Silicon to Sky: the machine
 * comes apart from the bottom up, and land grows underneath from the dust.
 * The same grains carry the matter from one world to the other. See docs/SCENES.md.
 *
 * Models wear special copies of their materials only while a crossing plays, so they cost nothing at rest.
 */
export const LENGTH = 16;
/** Seconds: when the old model is gone, and when the new one may be drawn. */
export const SWAP = { gone: [0, 11, 11.6], born: [0, 1.4, 2] };

const COMMON = /* glsl */ `
  uniform float uT, uMode; uniform vec2 uLand, uMetal; uniform vec3 uSeed; uniform vec3 uPlaces[8];
  const vec3 WIND = vec3(0.96, 0.12, -0.25);
  float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float vnoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  vec3 local(vec3 w){ return w - uPlaces[int(clamp(floor(-w.z / 58.0 + 0.5), 0.0, 7.0))]; }
  // one front crosses both models, so the machine stands exactly where the island has just gone
  float front(vec3 r){ return 1.2 + 8.6 * clamp(0.5 + dot(r, WIND) / 24.0, 0.0, 1.0); }
  float worn(vec3 r){ return front(r) + (vnoise(r * 0.55) - 0.5) * 1.3 + (vnoise(r * 2.3) - 0.5) * 0.5; }
  // when land reaches this point: from the keel up
  float grown(vec3 r){ return 2.3 + 7.2 * clamp((r.y - uLand.x) / uLand.y + (vnoise(r * 0.5) - 0.5) * 0.16, 0.0, 1.0); }
  float locked(vec3 r){ return front(r) + 0.3; }
  float built(vec3 r){ return front(r) + 1.0; }
  // and comes apart from the bottom up, just ahead of the land
  float freed(vec3 r){ return 1.4 + 7.0 * clamp((r.y - uMetal.x) / uMetal.y, 0.0, 1.0); }`;

type Kind = 'stone' | 'leaf' | 'machine';

const VERTEX: Record<Kind, string> = {
  stone: `#include <project_vertex>
    vec4 cw = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      cw = instanceMatrix * cw;
    #endif
    vCross = local((modelMatrix * cw).xyz);`,
  // leaves let go just before the ground under them does, and sprout only after it has settled
  leaf: `vec3 stem = local((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz);
    if (uMode > 1.5) { float g = grown(stem) + 1.3 + h3(stem) * 0.8; transformed *= smoothstep(g, g + 1.5, uT); }
    else if (uMode > 0.5) { float g = worn(stem); transformed *= 1.0 - smoothstep(g - 0.7, g, uT); }
    #include <project_vertex>
    vCross = stem;`,
  machine: `vec3 cw = (modelMatrix * vec4(piece, 1.0)).xyz;
    vec3 arm = (modelMatrix * vec4(transformed, 1.0)).xyz - cw;
    vHeat = 0.0;
    if (uMode > 0.5) {
      float h = h3(piece * 7.3); vec3 r = local(cw);
      if (uMode < 1.5) {
        // each piece slides in along one straight axis and stops dead
        float start = built(r) + h * 0.4, k = clamp((uT - start) / 0.7, 0.0, 1.0), left = pow(1.0 - k, 3.0);
        vec3 way = h < 0.33 ? vec3(1.0, 0.0, 0.0) : h < 0.66 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0);
        cw += way * (fract(h * 9.0) < 0.5 ? -2.4 : 2.4) * left;
        arm *= smoothstep(0.0, 0.45, k);
        vHeat = k > 0.0 ? exp(-max(uT - start - 0.4, 0.0) * 2.6) : 0.0;
      } else {
        float age = max(uT - freed(r) - h * 0.6, 0.0), turn = (h - 0.5) * age * 1.1, c = cos(turn), s = sin(turn);
        vec3 axis = normalize(vec3(h, fract(h * 7.0), fract(h * 13.0)) - 0.48);
        cw += normalize(cw - uSeed + 0.001) * 2.8 * (1.0 - exp(-age * 0.6));
        arm = arm * c + cross(axis, arm) * s + axis * dot(axis, arm) * (1.0 - c);
        vec3 wn = inverseTransformDirection(vNormal, viewMatrix);
        wn = wn * c + cross(axis, wn) * s + axis * dot(axis, wn) * (1.0 - c);
        vNormal = transformDirection(wn, viewMatrix);
        arm *= 1.0 - smoothstep(0.8, 2.0, age);
      }
    }
    vec4 mvPosition = viewMatrix * vec4(cw + arm, 1.0);
    gl_Position = projectionMatrix * mvPosition;`,
};

const LAND_CUT = `#include <clipping_planes_fragment>
  float since = uMode > 1.5 ? uT - grown(vCross) : uMode > 0.5 ? worn(vCross) - uT : 9.0;
  if (since < 0.0) discard;`;
const LAND_TINT = `#include <opaque_fragment>
  float grey = dot(gl_FragColor.rgb, vec3(0.3, 0.6, 0.1));
  if (uMode > 1.5) {
    // new land is still dull metal; it weathers to stone, and its edge glows while it settles
    gl_FragColor.rgb = mix(vec3(0.03, 0.034, 0.04) + grey * 0.3, gl_FragColor.rgb, smoothstep(0.2, 4.2, since));
    gl_FragColor.rgb += vec3(1.0, 0.5, 0.18) * exp(-since * 5.0) * 0.3;
  } else if (uMode > 0.5) gl_FragColor.rgb = mix(vec3(0.62, 0.45, 0.28) * (0.3 + grey * 1.4), gl_FragColor.rgb, smoothstep(0.0, 0.45, since));`;

/** Random points spread evenly over the surface of a model, in world coordinates. Yields between meshes. */
async function scatter(root: THREE.Object3D, out: Float32Array) {
  root.updateWorldMatrix(true, true);
  const parts: { mesh: THREE.Mesh; sums: Float32Array; until: number }[] = [];
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const corner = (mesh: THREE.Mesh, n: number, v: THREE.Vector3) => {
    const { index } = mesh.geometry;
    return v.fromBufferAttribute(mesh.geometry.getAttribute('position'), index ? index.getX(n) : n).applyMatrix4(mesh.matrixWorld);
  };
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && o.material instanceof THREE.MeshStandardMaterial) meshes.push(o);
  });
  let total = 0;
  let clock = performance.now();
  for (const mesh of meshes) {
    const count = Math.floor((mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3);
    const sums = new Float32Array(count);
    let sum = 0;
    for (let t = 0; t < count; t++) {
      corner(mesh, t * 3, a);
      corner(mesh, t * 3 + 1, b).sub(a);
      corner(mesh, t * 3 + 2, c).sub(a);
      sums[t] = sum += b.cross(c).length();
    }
    total += sum;
    parts.push({ mesh, sums, until: total });
    if (performance.now() - clock > 6) {
      await new Promise((r) => setTimeout(r));
      clock = performance.now();
    }
  }
  for (let i = 0; i < out.length; i += 3) {
    const goal = Math.random() * total;
    const part = parts.find((p) => p.until >= goal) ?? parts[parts.length - 1];
    if (!part) return;
    const inside = goal - (part.until - part.sums[part.sums.length - 1]);
    let lo = 0;
    let hi = part.sums.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (part.sums[mid] < inside) lo = mid + 1;
      else hi = mid;
    }
    const u = Math.sqrt(Math.random());
    const v = Math.random();
    corner(part.mesh, lo * 3, a).multiplyScalar(1 - u);
    a.addScaledVector(corner(part.mesh, lo * 3 + 1, b), u * (1 - v)).addScaledVector(corner(part.mesh, lo * 3 + 2, c), u * v);
    a.toArray(out, i);
  }
}

export function createCrossing(scene: THREE.Scene, small: boolean) {
  const uniforms = {
    uT: { value: 0 },
    uMode: { value: 0 }, // 1 sky to silicon, 2 silicon to sky
    uSeed: { value: new THREE.Vector3() },
    /** Lowest point and height of each model, for the rising front. */
    uLand: { value: new THREE.Vector2(-8, 20) },
    uMetal: { value: new THREE.Vector2(-8, 16) },
    uPlaces: { value: PLACES.map((p) => new THREE.Vector3(...p.at)) },
  };

  // ---------- material copies ----------
  const copies = new Map<THREE.Material, THREE.Material>();
  const copyOf = (base: THREE.Material, kind: Kind) => {
    const known = copies.get(base);
    if (known) return known;
    const copy = base.clone();
    copy.onBeforeCompile = (shader, renderer) => {
      base.onBeforeCompile(shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      const machine = kind === 'machine';
      const shared = `#include <common>\n${COMMON}\n${machine ? 'varying float vHeat;' : 'varying vec3 vCross;'}`;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `${shared}${machine ? '\nattribute vec3 piece;' : ''}`)
        .replace('#include <project_vertex>', VERTEX[kind]);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', shared);
      shader.fragmentShader = machine
        ? shader.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb += vec3(0.75, 0.29, 0.08) * vHeat;')
        : shader.fragmentShader.replace('#include <clipping_planes_fragment>', LAND_CUT).replace('#include <opaque_fragment>', LAND_TINT);
    };
    const key = `${base.customProgramCacheKey()}|crossing-${kind}`;
    copy.customProgramCacheKey = () => key;
    copies.set(base, copy);
    return copy;
  };

  let worn: [THREE.Mesh, THREE.Material][] = [];
  const dress = (roots: THREE.Object3D[], machine: boolean) =>
    roots.forEach((root) =>
      root.traverse((o) => {
        if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshStandardMaterial)) return;
        worn.push([o, o.material]);
        o.material = copyOf(o.material, machine ? 'machine' : o.geometry.hasAttribute('outward') ? 'leaf' : 'stone');
      }),
    );
  const undress = () => {
    worn.forEach(([mesh, material]) => (mesh.material = material));
    worn = [];
  };

  // ---------- the grains ----------
  const count = small ? 15000 : 30000;
  const from = new Float32Array(count * 3);
  const to = new Float32Array(count * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(from, 3));
  geometry.setAttribute('goal', new THREE.BufferAttribute(to, 3));
  geometry.setAttribute('seed', new THREE.BufferAttribute(Float32Array.from({ length: count * 4 }, Math.random), 4));
  const pixels = { value: 800 };
  const grains = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: { ...uniforms, pixels },
      transparent: true,
      depthWrite: false,
      vertexShader: `${COMMON}
        attribute vec3 goal; attribute vec4 seed; uniform float pixels; varying vec4 vC; varying float vGlyph;
        void main(){
          vec3 p = position, col = vec3(0.86, 0.64, 0.40); float size = 0.0, a = 0.0; vGlyph = 0.0;
          if (uMode < 1.5) {
            float age = uT - worn(local(position));
            if (age > 0.0) {
              // carried downwind until the air is gone, then adrift
              p += WIND * 3.5 * (1.0 - exp(-age * 0.45)) * (0.35 + seed.x);
              p += vec3(sin(position.y * 0.6 + uT * 1.3 + seed.y * 6.3), cos(position.x * 0.5 + uT * 1.1 + seed.z * 6.3), sin(position.z * 0.5 + uT * 0.9 + seed.x * 6.3)) * min(age, 3.5) * 0.6;
              p += sin(uT * 5.0 + seed.xyz * 40.0) * 0.3 * smoothstep(0.4, 1.0, age);
              // dark against daylight, pale against the night
              col = mix(vec3(0.36, 0.23, 0.13), col, smoothstep(3.6, 5.6, uT));
              float start = max(locked(local(goal)), worn(local(position)) + 0.3) + seed.y * 0.3, k = smoothstep(start, start + 0.8, uT);
              float fuse = max(built(local(goal)), start + 0.8);
              vec3 cell = floor(goal / 0.55 + 0.5) * 0.55;
              p = mix(p, mix(cell, goal, smoothstep(fuse, fuse + 0.4, uT)), k);
              size = 0.05 + 0.11 * seed.w * seed.w * seed.w;
              a = smoothstep(0.0, 0.25, age) * (1.0 - smoothstep(fuse + 0.3, fuse + 1.0, uT));
              // the edge of the spreading order is the brightest thing on screen
              col = mix(col, vec3(0.80, 0.86, 0.95), k) * (1.0 + 0.25 * k * exp(-max(uT - start - 0.9, 0.0) * 2.2));
              // some grains count down as they lock
              if (seed.w > 0.93 && k > 0.15) {
                size = 0.5; vGlyph = 1.0 + step(0.5, fract(seed.x * 7.0 + floor(uT * 9.0 + seed.y * 9.0) * 0.37));
                col = mix(col, vec3(1.0, 0.68, 0.3), smoothstep(fuse - 0.6, fuse, uT));
              } else if (k > 0.5) { size = 0.15; vGlyph = 3.0; }
            }
          } else {
            float born = freed(local(position)) + 0.5 + seed.x * 0.9, land = max(grown(local(goal)) + seed.y * 0.4, born + 0.8);
            float age = uT - born;
            if (age > 0.0) {
              // slow at first, then faster and faster
              float k = clamp(age / (land - born), 0.0, 1.0), run = k * k * k, turn = age * (0.1 + 0.5 * k);
              vec3 off = position + normalize(position - uSeed + 0.001) * 2.8 - uSeed;
              off *= 1.0 + 0.55 * (1.0 - exp(-age * 0.4)) * (0.4 + seed.z);
              off.xz = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * off.xz;
              p = mix(uSeed + off, goal, run);
              size = 0.05 + 0.12 * seed.w * seed.w * seed.w;
              a = smoothstep(0.0, 0.7, age) * (1.0 - smoothstep(land + 0.1, land + 1.0, uT));
              col = mix(vec3(0.62, 0.66, 0.72), vec3(1.0, 0.70, 0.38), smoothstep(0.1, 0.8, k)) * (1.0 + run * 0.8);
            }
          }
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float px = size * projectionMatrix[1][1] * 0.5 * pixels / -mv.z;
          gl_PointSize = clamp(px, 1.0, 40.0);
          gl_Position = a < 0.01 ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * mv;
          if (px < 5.0 && vGlyph < 2.5) vGlyph = 0.0;
          vC = vec4(col, a * min(px, 1.0));
        }`,
      fragmentShader: `varying vec4 vC; varying float vGlyph;
        void main(){
          vec2 q = gl_PointCoord - 0.5; float m;
          if (vGlyph < 0.5) m = smoothstep(0.5, 0.25, length(q));
          else if (vGlyph < 1.5) { vec2 b = abs(q) - vec2(0.2, 0.32); m = step(abs(max(b.x, b.y)), 0.07); }
          else if (vGlyph < 2.5) m = step(abs(q.x), 0.07) * step(abs(q.y), 0.39);
          else m = 1.0;
          float a = m * vC.a; if (a < 0.02) discard;
          gl_FragColor = vec4(vC.rgb * (1.1 - gl_PointCoord.y * 0.5), a);
        }`,
    }),
  );
  grains.frustumCulled = false;
  grains.visible = false;
  scene.add(grains);

  /** Water, light beams and glows cannot break apart: they dry up and go out instead. */
  const loose = new Map<THREE.Object3D, THREE.Vector3>();

  return {
    grains,
    /** Build and compile everything a crossing needs, without ever showing it to the render loop. */
    async prepare(roots: THREE.Object3D[], machine: boolean, compile: (o: THREE.Object3D) => Promise<unknown>, warm: (o: THREE.Object3D) => void, rest: () => Promise<void>) {
      if (!machine) {
        roots.forEach((root) =>
          root.traverse((o) => {
            const soft = o instanceof THREE.Sprite || (o instanceof THREE.Mesh && !(o.material instanceof THREE.MeshStandardMaterial));
            if (soft && !loose.has(o)) loose.set(o, o.scale.clone());
          }),
        );
      }
      // Draw each one once: a shader is only really finished after its first use.
      for (const root of [...roots, grains]) {
        dress([root], machine);
        const compiled = compile(root);
        undress();
        await compiled;
        await rest();
        dress([root], machine);
        warm(root);
        undress();
        await rest();
      }
    },
    /** `leaving` and `arriving` are the models of the chapter in view; the lists hold every model of each world. */
    async begin(mode: 1 | 2, leaving: THREE.Object3D, arriving: THREE.Object3D, islands: THREE.Object3D[], machines: THREE.Object3D[]) {
      await scatter(leaving, from);
      await scatter(arriving, to);
      const metal = mode === 1 ? arriving : leaving;
      const floor = (mode === 1 ? leaving : arriving).position.y;
      metal.getWorldPosition(uniforms.uSeed.value);
      // Grains keep their place in line, so what the front lifts is what settles right behind it.
      const queue = (points: Float32Array) => {
        const place = (i: number) => (mode === 1 ? points[i * 3] * 0.96 - points[i * 3 + 2] * 0.25 : points[i * 3 + 1]);
        const keys = Float32Array.from({ length: count }, (_, i) => place(i));
        const old = points.slice();
        Array.from(keys.keys())
          .sort((a, b) => keys[a] - keys[b])
          .forEach((from_, i) => points.set(old.subarray(from_ * 3, from_ * 3 + 3), i * 3));
      };
      queue(from);
      queue(to);
      const span = (points: Float32Array, out: THREE.Vector2) => {
        let low = Infinity;
        let high = -Infinity;
        for (let i = 1; i < points.length; i += 3) {
          low = Math.min(low, points[i] - floor);
          high = Math.max(high, points[i] - floor);
        }
        out.set(low, Math.max(1, high - low));
      };
      span(mode === 1 ? from : to, uniforms.uLand.value);
      span(mode === 1 ? to : from, uniforms.uMetal.value);
      uniforms.uT.value = 0;
      uniforms.uMode.value = mode;
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.goal.needsUpdate = true;
      dress(islands, false);
      dress(machines, true);
      grains.visible = true;
    },
    set(t: number, pixelHeight: number, lights: THREE.MeshStandardMaterial[]) {
      lights.forEach((light) => {
        const copy = copies.get(light);
        if (copy instanceof THREE.MeshStandardMaterial) copy.emissiveIntensity = light.emissiveIntensity;
      });
      uniforms.uT.value = t;
      pixels.value = pixelHeight;
      const flow = uniforms.uMode.value === 1 ? 1 - THREE.MathUtils.smoothstep(t, 0.6, 3) : THREE.MathUtils.smoothstep(t, 11.6, 13.6);
      loose.forEach((size, o) => o.scale.copy(size).multiplyScalar(Math.max(flow, 0.0001)));
    },
    end() {
      uniforms.uMode.value = 0;
      grains.visible = false;
      loose.forEach((size, o) => o.scale.copy(size));
      undress();
    },
    dispose() {
      copies.forEach((m) => m.dispose());
      geometry.dispose();
      grains.material.dispose();
    },
  };
}
