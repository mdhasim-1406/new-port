import * as THREE from 'three';
import { noiseTexture } from './noise';

/** Sidecar written by scripts/world/build.py, in island coordinates. */
export interface NatureData {
  leaves: number[][]; // x y z radius halfHeight r g b cards
  grass: number[][]; // x y z height
  falls: number[][]; // x y z width length
  lamps: number[][]; // x y z size
}

/** Alpha-card foliage lit from the clump centre outwards, with wind in the vertex shader. */
function cardMaterial(map: THREE.Texture, time: { value: number }, gain: number, atlas: boolean) {
  const material = new THREE.MeshStandardMaterial({ map, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.72, alphaToCoverage: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.wind = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec3 outward; uniform float wind;${atlas ? '\nattribute vec2 cell;' : ''}`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>${atlas ? '\nvMapUv = vMapUv * vec2(0.33333, 0.5) + cell;' : ''}`)
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\ntransformedNormal = normalize(normalMatrix * outward);')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float sway = sin(wind * 1.7 + instanceMatrix[3].x * 0.8 + instanceMatrix[3].z * 0.6) + 0.4 * sin(wind * 4.3 + instanceMatrix[3].y * 3.0);
        transformed.xy += sway * vec2(0.045, 0.02);`,
      );
    shader.fragmentShader = shader.fragmentShader
      // Keep the outward normal on both faces.
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace(
        '#include <map_fragment>',
        `vec4 leaf = texture2D(map, vMapUv);
        diffuseColor *= vec4(${atlas ? 'leaf.rgb' : 'vec3(dot(leaf.rgb, vec3(0.3, 0.6, 0.1)))'} * ${gain.toFixed(1)}, leaf.a);`,
      )
      // Light shining through the leaf from behind.
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(0.1, 0.08, 0.02);');
  };
  material.customProgramCacheKey = () => `cards-${gain}-${atlas}`;
  return material;
}

export function createNature(small: boolean) {
  const time = { value: 0 };
  const night = { value: 0 };
  const loader = new THREE.TextureLoader();
  const sprite = (name: string) => {
    const t = loader.load(`/sprites/${name}.webp`);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const leafMap = sprite('sprigs');
  const grassMap = sprite('grass');
  const leafMat = cardMaterial(leafMap, time, 1.7, true);
  const grassMat = cardMaterial(grassMap, time, 6, false);
  const leafDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafMap, alphaTest: 0.45 });

  const card = new THREE.PlaneGeometry(1, 1);
  const blade = new THREE.PlaneGeometry(1.3, 1).translate(0, 0.5, 0);
  const crossed = new THREE.BufferGeometry();
  const turned = blade.clone().rotateY(Math.PI / 2);
  for (const name of ['position', 'normal', 'uv']) {
    const a = blade.getAttribute(name);
    const b = turned.getAttribute(name);
    const joined = new Float32Array(a.array.length * 2);
    joined.set(a.array as Float32Array);
    joined.set(b.array as Float32Array, a.array.length);
    crossed.setAttribute(name, new THREE.BufferAttribute(joined, a.itemSize));
  }
  const index = Array.from(blade.index!.array);
  crossed.setIndex([...index, ...index.map((i) => i + blade.getAttribute('position').count)]);

  const fallMat = new THREE.ShaderMaterial({
    uniforms: { noiseMap: { value: noiseTexture }, time, night },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; vec3 p = position;
      p.z += pow(1.0 - uv.y, 0.5) * 1.1; p.x *= 1.0 + (1.0 - uv.y) * 1.2;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform sampler2D noiseMap; uniform float time, night; varying vec2 vUv;
      void main(){
        float a = texture2D(noiseMap, vec2(vUv.x * 0.9, vUv.y * 0.35 + time * 0.22)).g;
        float b = texture2D(noiseMap, vec2(vUv.x * 1.7 + 0.3, vUv.y * 0.6 + time * 0.37)).r;
        float streak = smoothstep(0.34, 0.8, a * 0.6 + b * 0.55);
        float edge = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
        float fade = smoothstep(0.0, 0.55, vUv.y) * smoothstep(1.0, 0.96, vUv.y);
        gl_FragColor = vec4(mix(vec3(0.78, 0.88, 0.94), vec3(1.0), streak) * (1.0 - night * 0.55), (0.25 + streak * 0.7) * edge * fade);
      }`,
  });

  const glow = document.createElement('canvas');
  glow.width = glow.height = 64;
  const g = glow.getContext('2d')!;
  const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,214,140,1)');
  gradient.addColorStop(0.25, 'rgba(255,170,70,0.45)');
  gradient.addColorStop(1, 'rgba(255,150,40,0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 64, 64);
  const glowMap = new THREE.CanvasTexture(glow);
  glowMap.colorSpace = THREE.SRGBColorSpace;
  const glowMat = new THREE.SpriteMaterial({ map: glowMap, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.3 });

  let seed = 21;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  function instances(geometry: THREE.BufferGeometry, material: THREE.Material, count: number) {
    const geo = geometry.clone();
    const outward = new Float32Array(count * 3);
    geo.setAttribute('outward', new THREE.InstancedBufferAttribute(outward, 3));
    const mesh = new THREE.InstancedMesh(geo, material, count);
    mesh.receiveShadow = true;
    return { mesh, outward };
  }

  return {
    attach(root: THREE.Group, data: NatureData) {
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      const p = new THREE.Vector3();
      const s = new THREE.Vector3();
      const colour = new THREE.Color();
      const density = small ? 0.55 : 1;

      const counts = data.leaves.map((c) => Math.max(10, Math.round(c[8] * density * 2.2)));
      const leaves = instances(card, leafMat, counts.reduce((a, b) => a + b, 0));
      const cells = new Float32Array(leaves.mesh.count * 2);
      leaves.mesh.geometry.setAttribute('cell', new THREE.InstancedBufferAttribute(cells, 2));
      let n = 0;
      data.leaves.forEach(([x, y, z, radius, half, r, gr, b], clump) => {
        for (let i = 0; i < counts[clump]; i++, n++) {
          const up = rnd() * 2 - 1;
          const around = rnd() * Math.PI * 2;
          const flat = Math.sqrt(1 - up * up);
          const out = [Math.cos(around) * flat, up, Math.sin(around) * flat];
          const depth = 0.4 + rnd() * 0.8;
          p.set(x + out[0] * radius * depth, y + out[1] * half * depth, z + out[2] * radius * depth);
          q.setFromEuler(e.set((rnd() - 0.5) * 1.2, around + (rnd() - 0.5), rnd() * Math.PI * 2));
          s.setScalar(radius * (0.4 + rnd() * 0.3) * (small ? 1.3 : 1));
          cells.set([(n % 3) / 3, (n % 2) / 2], n * 2);
          leaves.mesh.setMatrixAt(n, m.compose(p, q, s));
          leaves.outward.set([out[0], out[1] * 0.6 + 0.55, out[2]], n * 3);
          const shade = 0.55 + 0.6 * ((out[1] + 1) / 2) + rnd() * 0.2;
          // Autumn trees shift the green photograph to rust; the others vary between olive and deep green.
          const tint = r > gr * 1.2 ? [2.1, 0.66, 0.22] : b > gr ? [0.36, 0.55, 0.42] : [0.66 + rnd() * 0.28, 0.66, 0.42];
          leaves.mesh.setColorAt(n, colour.setRGB(tint[0] * shade, tint[1] * shade, tint[2] * shade));
        }
      });
      leaves.mesh.castShadow = true;
      leaves.mesh.customDepthMaterial = leafDepth;
      root.add(leaves.mesh);

      const tufts = data.grass.filter((_, i) => !small || i % 2 === 0);
      const grass = instances(crossed, grassMat, tufts.length);
      tufts.forEach(([x, y, z, height], i) => {
        q.setFromEuler(e.set(0, rnd() * Math.PI, 0));
        grass.mesh.setMatrixAt(i, m.compose(p.set(x, y, z), q, s.setScalar(height * 1.5)));
        grass.outward.set([0, 1, 0.2], i * 3);
        const dry = rnd();
        grass.mesh.setColorAt(i, colour.setRGB(0.16 + dry * 0.22, 0.27 + dry * 0.14, 0.07 + dry * 0.04));
      });
      root.add(grass.mesh);

      for (const [x, y, z, width, length] of data.falls) {
        const geo = new THREE.PlaneGeometry(width, length, 4, 16).translate(0, -length / 2, 0);
        const fall = new THREE.Mesh(geo, fallMat);
        fall.position.set(x, y, z);
        fall.rotation.y = Math.atan2(x, z);
        root.add(fall);
      }
      for (const [x, y, z, size] of data.lamps) {
        const light = new THREE.Sprite(glowMat);
        light.position.set(x, y, z);
        light.scale.setScalar(size);
        root.add(light);
      }
    },
    update(t: number, dusk: number) {
      time.value = t;
      night.value = dusk;
      glowMat.opacity = 0.22 + dusk * 0.78;
    },
    dispose() {
      [leafMap, grassMap, glowMap].forEach((t) => t.dispose());
      [leafMat, grassMat, leafDepth, fallMat, glowMat].forEach((x) => x.dispose());
      [card, blade, turned, crossed].forEach((x) => x.dispose());
    },
  };
}
