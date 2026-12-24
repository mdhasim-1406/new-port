import * as THREE from 'three';
import means from '../data/means.json';

export type Mats = Record<string, THREE.MeshStandardMaterial>;
type Rim = { value: THREE.Color };

/** Photo surfaces keep their own colour; tinted ones take the palette colour and only borrow detail. */
const SURFACES = {
  wall: { tint: false, gain: 1.25, normal: 1.1 },
  block: { tint: false, gain: 1.15, normal: 1.2 },
  cliff: { tint: false, gain: 1.5, normal: 1.6 },
  paving: { tint: false, gain: 1.2, normal: 1.0 },
  wood: { tint: false, gain: 1.5, normal: 1.0 },
  moss: { tint: false, gain: 1.6, normal: 1.3 },
  plaster: { tint: true, gain: 1.0, normal: 0.9 },
  roof: { tint: true, gain: 1.05, normal: 1.4 },
  metal: { tint: true, gain: 1.15, normal: 0.6 },
} as const;

export function withRim<T extends THREE.MeshStandardMaterial>(material: T, rim: Rim): T {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rimColor = rim;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 rimColor;')
      .replace(
        '#include <opaque_fragment>',
        `outgoingLight += rimColor * pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 4.0) * 0.16;
        #include <opaque_fragment>`,
      );
  };
  return material;
}

export function createMats(small: boolean, anisotropy: number, rim: Rim) {
  const manager = new THREE.LoadingManager();
  const ready = new Promise<void>((resolve) => {
    manager.onLoad = () => resolve();
  });
  const loader = new THREE.TextureLoader(manager);
  const textures: THREE.Texture[] = [];
  const load = (name: string, srgb = false) => {
    const t = loader.load(`/tex${small ? '/s' : ''}/${name}.webp`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = anisotropy;
    t.repeat.set(64, 64); // model UVs are stored divided by 64
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    textures.push(t);
    return t;
  };

  const mats: Mats = {};
  for (const [key, s] of Object.entries(SURFACES)) {
    const arm = load(`${key}_a`);
    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: load(`${key}_d`, true),
      normalMap: load(`${key}_n`),
      aoMap: arm,
      roughnessMap: arm,
      roughness: key === 'metal' ? 0.8 : 1,
      metalness: key === 'metal' ? 0.75 : 0,
    });
    material.normalScale.setScalar(s.normal);
    if (s.tint) {
      const mean = means[key as keyof typeof means];
      material.color.setRGB(s.gain / mean[0], s.gain / mean[1], s.gain / mean[2]);
    } else material.color.setScalar(s.gain);
    mats[key] = withRim(material, rim);
  }

  const ripple = load('cliff_n');
  ripple.repeat.set(102, 102);
  mats.water = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0.55, normalMap: ripple, normalScale: new THREE.Vector2(0.25, 0.25) });
  mats.slate = withRim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), rim);
  mats.window = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.8 });
  mats.stone = withRim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), rim);
  mats.glow = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: '#ffb45a', emissiveIntensity: 1.7, roughness: 0.5 });
  mats.off = new THREE.MeshStandardMaterial({ vertexColors: true, color: '#5a5048', roughness: 0.6 });

  return {
    mats,
    textures,
    ready,
    update(time: number) {
      ripple.offset.set(time * 0.02, time * 0.013);
    },
    dispose() {
      textures.forEach((t) => t.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    },
  };
}
