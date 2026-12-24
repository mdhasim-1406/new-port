import * as THREE from 'three';

/** One tileable value-noise texture, shared by the sea, sky and stone shaders (cheaper than per-pixel hashing). */
export const noiseTexture = (() => {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  let seed = 9;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const lattice = (cells: number) => {
    const g = Float32Array.from({ length: cells * cells }, rnd);
    return (x: number, y: number) => {
      const fx = (x / size) * cells;
      const fy = (y / size) * cells;
      const ix = Math.floor(fx);
      const iy = Math.floor(fy);
      const tx = THREE.MathUtils.smoothstep(fx - ix, 0, 1);
      const ty = THREE.MathUtils.smoothstep(fy - iy, 0, 1);
      const at = (a: number, b: number) => g[(a % cells) + (b % cells) * cells];
      return THREE.MathUtils.lerp(
        THREE.MathUtils.lerp(at(ix, iy), at(ix + 1, iy), tx),
        THREE.MathUtils.lerp(at(ix, iy + 1), at(ix + 1, iy + 1), tx),
        ty,
      );
    };
  };
  const octaves = [8, 16, 32, 64].map(lattice);
  const fine = lattice(96);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (x + y * size) * 4;
      // r: fractal noise for clouds, g: fine grain for stone
      data[i] = 255 * octaves.reduce((sum, n, o) => sum + n(x, y) * 0.533 * 0.5 ** o, 0);
      data[i + 1] = 255 * fine(x, y);
      data[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
})();
