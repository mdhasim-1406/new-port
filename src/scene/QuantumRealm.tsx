import { useEffect, useMemo, useRef } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { sanctuaryStore, triggerQuantumCollapse } from '../lib/sanctuaryStore';
import { useReducedMotionRef } from './shaders/motionPreference';

const PYLON_URL = '/models/quantum-pylon.glb';
const CRYOSTAT_URL = '/models/quantum-cryostat.glb';
const PYLON_Z_STATIONS = [5.0, 1.4, -2.2, -5.8, -9.4, -13.0, -16.6, -20.2, -24.6, -29.2] as const;
const PYLON_INSTANCE_COUNT = PYLON_Z_STATIONS.length * 2;
const PYLON_HALF_WIDTH = 8.2;
const PYLON_CANT_RAD = 0.14;
const DECK_NAMES = ['Deck_01', 'Deck_02', 'Deck_03', 'Deck_04', 'Deck_05'] as const;
const DECK_ARTICULATE_OFFSETS = [0.16, 0.08, 0.0, -0.08, -0.16] as const;
const MOTE_COUNT = 240;

const SLIT_CYAN = new THREE.Color('#1D8FBF');
const SLIT_BRASS = new THREE.Color('#C69B6D');
const CRYO_SLIT_BASE = new THREE.Color('#143B4D');

type ExtendGLTFLoader = NonNullable<Parameters<typeof useGLTF>[3]>;
const extendMeshoptLoader: ExtendGLTFLoader = (loader) => {
  loader.setMeshoptDecoder(MeshoptDecoder);
};

useGLTF.preload(PYLON_URL, true, false, extendMeshoptLoader);
useGLTF.preload(CRYOSTAT_URL, true, false, extendMeshoptLoader);

function hashUnit(index: number, salt: number): number {
  const x = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

const waveFloorVertexShader = /* glsl */ `
uniform float uTime;
uniform float uCollapseAge;
uniform vec2 uCoreXZ;

varying vec2 vWorldXZ;
varying float vCamDist;
varying float vCrest;
varying float vShock;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldXZ = wp.xz;

  float dCore = length(wp.xz - uCoreXZ);
  float w1 = sin(dCore * 1.15 - uTime * 1.15);
  float w2 = cos(wp.x * 0.42 + wp.z * 0.36 + uTime * 0.62);
  float w3 = sin((wp.x - wp.z) * 0.28 - uTime * 0.44);
  float wave = (w1 * 0.48 + w2 * 0.32 + w3 * 0.20) * 0.085;

  float shock = 0.0;
  if (uCollapseAge >= 0.0 && uCollapseAge < 2.2) {
    float radius = uCollapseAge * 14.5;
    float band = exp(-pow((dCore - radius) / 1.45, 2.0));
    float env = smoothstep(0.0, 0.08, uCollapseAge) * (1.0 - smoothstep(0.85, 2.0, uCollapseAge));
    shock = band * env;
  }

  wp.y += wave + shock * 0.24 * sin((dCore - uCollapseAge * 14.5) * 2.8);
  vCrest = wave / 0.085;
  vShock = shock;

  vec4 mv = viewMatrix * wp;
  vCamDist = max(-mv.z, 0.1);
  gl_Position = projectionMatrix * mv;
}
`;

const waveFloorFragmentShader = /* glsl */ `
uniform vec3 uVoid;
uniform vec3 uTealNode;
uniform vec3 uCyan;
uniform vec3 uBrass;
uniform vec2 uCoreXZ;

varying vec2 vWorldXZ;
varying float vCamDist;
varying float vCrest;
varying float vShock;

void main() {
  float dCore = length(vWorldXZ - uCoreXZ);

  float gridX = 1.0 - smoothstep(0.0, 0.04, abs(fract(vWorldXZ.x * 0.25) - 0.5));
  float gridZ = 1.0 - smoothstep(0.0, 0.04, abs(fract(vWorldXZ.y * 0.25) - 0.5));
  float grid = max(gridX, gridZ) * 0.34;

  float radialRings = 1.0 - smoothstep(0.0, 0.045, abs(fract(dCore * 0.34) - 0.5));
  float nodeGlow = smoothstep(0.28, 1.0, vCrest) * 0.48;
  float walkwayMask = exp(-pow(vWorldXZ.x * 0.16, 2.0));

  vec3 col = uVoid;
  col = mix(col, uTealNode, clamp(grid + radialRings * 0.42 + nodeGlow * 0.55, 0.0, 0.88));
  col += uBrass * (nodeGlow * 0.24 + radialRings * 0.10) * (0.35 + 0.65 * walkwayMask);
  col += (uCyan * 0.65 + uBrass * 0.55) * vShock * 0.92;

  float distFade = exp(-pow(vCamDist * 0.024, 2.0));
  col = mix(uVoid, col, distFade);

  float edgeMask = 1.0 - smoothstep(27.0, 40.0, length(vec2(vWorldXZ.x * 0.88, (vWorldXZ.y + 18.0) * 0.54)));
  gl_FragColor = vec4(col, clamp((0.84 + vShock * 0.16) * edgeMask, 0.0, 0.97));
}
`;

const horizonGlowVertexShader = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const horizonGlowFragmentShader = /* glsl */ `
uniform vec3 uSlateCyan;
uniform vec3 uWarmBand;
uniform float uOpacity;

varying vec2 vUv;

void main() {
  vec2 d = (vUv - vec2(0.5, 0.46)) * vec2(1.4, 1.9);
  float radial = exp(-dot(d, d) * 2.2);
  float edgeX = smoothstep(0.0, 0.25, vUv.x) * (1.0 - smoothstep(0.75, 1.0, vUv.x));
  float edgeY = smoothstep(0.0, 0.28, vUv.y) * (1.0 - smoothstep(0.72, 1.0, vUv.y));
  float warmMask = exp(-pow((vUv.y - 0.34) * 5.0, 2.0));

  vec3 col = mix(uSlateCyan, uWarmBand, warmMask * 0.38);
  float alpha = radial * edgeX * edgeY * uOpacity;
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.32));
}
`;

const moteVertexShader = /* glsl */ `
uniform float uTime;
uniform float uPixelRatio;
uniform float uHoverGain;
uniform float uCollapseAge;

attribute vec3 aOrbitMeta;

varying float vSeed;
varying float vAlpha;

void main() {
  float r = aOrbitMeta.x;
  float spd = aOrbitMeta.y * (1.0 + uHoverGain * 0.75);
  float seed = aOrbitMeta.z;
  vSeed = seed;

  float collapseTighten = 1.0;
  if (uCollapseAge >= 0.0 && uCollapseAge < 1.4) {
    collapseTighten = 1.0 - 0.32 * sin(min(uCollapseAge / 1.4, 1.0) * 3.14159);
  }

  float angle = atan(position.z, position.x) + uTime * spd;
  vec3 pos = vec3(
    cos(angle) * r * collapseTighten,
    position.y + sin(uTime * 0.85 + seed * 6.283) * 0.06,
    sin(angle) * r * collapseTighten
  );

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vAlpha = (0.16 + 0.19 * seed) * (1.0 + uHoverGain * 0.2);
  gl_PointSize = clamp((1.15 + seed * 1.15) * (uPixelRatio * 20.0 / max(-mv.z, 1.0)), 1.2, 3.6);
  gl_Position = projectionMatrix * mv;
}
`;

const moteFragmentShader = /* glsl */ `
uniform vec3 uCyan;
uniform vec3 uBrass;

varying float vSeed;
varying float vAlpha;

void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float r2 = dot(uv, uv);
  if (r2 > 0.25) discard;
  float soft = smoothstep(0.25, 0.02, r2);
  vec3 col = mix(uCyan, uBrass, smoothstep(0.35, 0.85, vSeed));
  gl_FragColor = vec4(col, min(soft * vAlpha, 0.38));
}
`;

interface CryoRigState {
  decks: (THREE.Object3D | null)[];
  deckBaseY: number[];
  deckSlitMaterials: THREE.MeshStandardMaterial[];
  core: THREE.Object3D | null;
  ring: THREE.Object3D | null;
}

/**
 * Realm B — Quantum Dimension (`easedProgress >= 0.50`, zero GPU work while in Sanctuary Realm A):
 * - Continuous Standing-Wave Interference Floor with radial wave-collapse shockwave
 * - Chamber 02: 20 Waveguide Pylons collapsed into 3 InstancedMesh nodes (`x = ±8.2`, 3 draw calls total)
 * - Chamber 03 (`easedProgress >= 0.79`): Photorealistic Cycles-baked 5-Deck Quantum
 *   Cryostat Monolith under calibrated 3-point Chiaroscuro studio lighting with CTA articulation
 */
export function QuantumRealm() {
  const { size, viewport } = useThree();
  const reducedMotionRef = useReducedMotionRef();
  const pylonGltf = useGLTF(PYLON_URL, true, false, extendMeshoptLoader);
  const cryoGltf = useGLTF(CRYOSTAT_URL, true, false, extendMeshoptLoader);

  const realmRootRef = useRef<THREE.Group>(null);
  const corridorInstancedRef = useRef<THREE.Group>(null);
  const bodyInstRef = useRef<THREE.InstancedMesh>(null);
  const brassInstRef = useRef<THREE.InstancedMesh>(null);
  const slitInstRef = useRef<THREE.InstancedMesh>(null);
  const cryostatGroupRef = useRef<THREE.Group>(null);
  const cryoKeyLightRef = useRef<THREE.PointLight>(null);
  const corridorGrazingLeftRef = useRef<THREE.PointLight>(null);
  const corridorGrazingRightRef = useRef<THREE.PointLight>(null);
  const corridorBounceRef = useRef<THREE.PointLight>(null);

  const floorMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const motesMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const cryoRigRef = useRef<CryoRigState | null>(null);

  const elapsedRef = useRef(0);
  const lastCollapseTokenRef = useRef(sanctuaryStore.quantumCollapseTime);
  const collapseStartShaderTimeRef = useRef(-100);
  const deckArticulateRef = useRef(0);
  const pulseSpeedRef = useRef(1.0);
  const doorSlideRef = useRef(0);
  const scratchCorePosRef = useRef(new THREE.Vector3(2.15, 0.35, -34.0));
  const scratchDummyRef = useRef(new THREE.Object3D());
  const scratchPartMatrixRef = useRef(new THREE.Matrix4());
  const scratchColorRef = useRef(new THREE.Color());

  const floorGeo = useMemo(() => new THREE.PlaneGeometry(80, 88, 64, 64), []);
  const horizonGeo = useMemo(() => new THREE.PlaneGeometry(46, 22), []);

  // Extract untouched Meshopt-quantized geometries + local node Matrix4s (never mutate quantized vertex buffers!)
  const instancedPylonData = useMemo(() => {
    const src = pylonGltf.scene.clone(true);
    src.updateMatrixWorld(true);

    const extractPart = (partName: string, fallbackGeo: THREE.BufferGeometry) => {
      const obj = src.getObjectByName(partName);
      if (obj instanceof THREE.Mesh) {
        const rawMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        return {
          geo: obj.geometry,
          localMatrix: obj.matrixWorld.clone(),
          mat: rawMat ? rawMat.clone() : new THREE.MeshStandardMaterial(),
          ownsGeo: false,
        };
      }
      return {
        geo: fallbackGeo.clone(),
        localMatrix: new THREE.Matrix4(),
        mat: new THREE.MeshStandardMaterial(),
        ownsGeo: true,
      };
    };

    const bodyPart = extractPart('Pylon_Body', new THREE.BoxGeometry(0.9, 5.4, 1.3));
    if (bodyPart.mat instanceof THREE.MeshStandardMaterial) {
      bodyPart.mat.metalness = 0.62;
      bodyPart.mat.roughness = 0.38;
      bodyPart.mat.envMapIntensity = 1.0;
      bodyPart.mat.emissive.set('#000000');
      bodyPart.mat.emissiveIntensity = 0;
    }

    const brassPart = extractPart('Pylon_BrassTrim', new THREE.BoxGeometry(0.86, 0.1, 1.28));
    if (brassPart.mat instanceof THREE.MeshStandardMaterial) {
      brassPart.mat.metalness = 0.86;
      brassPart.mat.roughness = 0.28;
      brassPart.mat.envMapIntensity = 1.25;
      brassPart.mat.emissive.set('#000000');
      brassPart.mat.emissiveIntensity = 0;
    }

    const slitPart = extractPart('Pylon_WaveguideSlit', new THREE.BoxGeometry(0.05, 4.7, 0.08));
    if (slitPart.mat) {
      slitPart.mat.dispose();
    }
    const slitMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      toneMapped: true,
    });

    return {
      bodyGeo: bodyPart.geo,
      bodyLocalMatrix: bodyPart.localMatrix,
      bodyOwnsGeo: bodyPart.ownsGeo,
      bodyMat: bodyPart.mat,
      brassGeo: brassPart.geo,
      brassLocalMatrix: brassPart.localMatrix,
      brassOwnsGeo: brassPart.ownsGeo,
      brassMat: brassPart.mat,
      slitGeo: slitPart.geo,
      slitLocalMatrix: slitPart.localMatrix,
      slitOwnsGeo: slitPart.ownsGeo,
      slitMat,
    };
  }, [pylonGltf.scene]);

  const motesGeo = useMemo(() => {
    const positions = new Float32Array(MOTE_COUNT * 3);
    const orbitMeta = new Float32Array(MOTE_COUNT * 3);
    for (let i = 0; i < MOTE_COUNT; i++) {
      const a = hashUnit(i, 1.3) * Math.PI * 2;
      const r = 0.6 + hashUnit(i, 2.7) * 0.4;
      const y = -1.42 + hashUnit(i, 4.1) * 1.18;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(a) * r;
      orbitMeta[i * 3] = r;
      orbitMeta[i * 3 + 1] = (hashUnit(i, 5.9) > 0.5 ? 1 : -1) * (0.14 + hashUnit(i, 7.1) * 0.22);
      orbitMeta[i * 3 + 2] = hashUnit(i, 9.3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aOrbitMeta', new THREE.BufferAttribute(orbitMeta, 3));
    return geo;
  }, []);

  const materials = useMemo(() => {
    const floorMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uCollapseAge: { value: -10 },
        uCoreXZ: { value: new THREE.Vector2(2.15, -34.0) },
        uVoid: { value: new THREE.Color('#0A1117') },
        uTealNode: { value: new THREE.Color('#1E4D63') },
        uCyan: { value: new THREE.Color('#1D8FBF') },
        uBrass: { value: new THREE.Color('#C69B6D') },
      },
      vertexShader: waveFloorVertexShader,
      fragmentShader: waveFloorFragmentShader,
      transparent: true,
      depthWrite: true,
    });

    const horizonMat = new THREE.ShaderMaterial({
      uniforms: {
        uSlateCyan: { value: new THREE.Color('#122836') },
        uWarmBand: { value: new THREE.Color('#2E241C') },
        uOpacity: { value: 0.30 },
      },
      vertexShader: horizonGlowVertexShader,
      fragmentShader: horizonGlowFragmentShader,
      transparent: true,
      depthWrite: false,
    });

    const motesMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: 1 },
        uHoverGain: { value: 0 },
        uCollapseAge: { value: -10 },
        uCyan: { value: new THREE.Color('#38BDF8') },
        uBrass: { value: new THREE.Color('#C69B6D') },
      },
      vertexShader: moteVertexShader,
      fragmentShader: moteFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });

    return { floorMat, horizonMat, motesMat };
  }, []);

  const cryoScene = useMemo(() => cryoGltf.scene.clone(true), [cryoGltf.scene]);

  useEffect(() => {
    floorMatRef.current = materials.floorMat;
    motesMatRef.current = materials.motesMat;

    // Seed initial transforms & colors across all 20 instanced pylon slots cleanly
    const dummy = scratchDummyRef.current;
    const initCol = scratchColorRef.current.copy(SLIT_CYAN).multiplyScalar(0.95);
    const bodyInst = bodyInstRef.current;
    const brassInst = brassInstRef.current;
    const slitInst = slitInstRef.current;

    if (bodyInst && brassInst && slitInst) {
      const partMat = scratchPartMatrixRef.current;
      for (let i = 0; i < PYLON_Z_STATIONS.length; i++) {
        const z = PYLON_Z_STATIONS[i];

        dummy.position.set(-PYLON_HALF_WIDTH, -2.4, z);
        dummy.rotation.set(0, -PYLON_CANT_RAD, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        partMat.multiplyMatrices(dummy.matrix, instancedPylonData.bodyLocalMatrix);
        bodyInst.setMatrixAt(i * 2, partMat);
        partMat.multiplyMatrices(dummy.matrix, instancedPylonData.brassLocalMatrix);
        brassInst.setMatrixAt(i * 2, partMat);
        partMat.multiplyMatrices(dummy.matrix, instancedPylonData.slitLocalMatrix);
        slitInst.setMatrixAt(i * 2, partMat);
        slitInst.setColorAt(i * 2, initCol);

        dummy.position.set(PYLON_HALF_WIDTH, -2.4, z);
        dummy.rotation.set(0, Math.PI + PYLON_CANT_RAD, 0);
        dummy.updateMatrix();
        partMat.multiplyMatrices(dummy.matrix, instancedPylonData.bodyLocalMatrix);
        bodyInst.setMatrixAt(i * 2 + 1, partMat);
        partMat.multiplyMatrices(dummy.matrix, instancedPylonData.brassLocalMatrix);
        brassInst.setMatrixAt(i * 2 + 1, partMat);
        partMat.multiplyMatrices(dummy.matrix, instancedPylonData.slitLocalMatrix);
        slitInst.setMatrixAt(i * 2 + 1, partMat);
        slitInst.setColorAt(i * 2 + 1, initCol);
      }
      bodyInst.instanceMatrix.needsUpdate = true;
      brassInst.instanceMatrix.needsUpdate = true;
      slitInst.instanceMatrix.needsUpdate = true;
      if (slitInst.instanceColor) slitInst.instanceColor.needsUpdate = true;
    }

    // Calibrate Cycles-baked Cryostat PBR materials cleanly
    const disposableCryoMats: THREE.Material[] = [];
    const deckSlitMaterials: THREE.MeshStandardMaterial[] = [];
    cryoScene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const clonedMats = mats.map((m) => {
          const c = m.clone();
          disposableCryoMats.push(c);
          if (c instanceof THREE.MeshStandardMaterial) {
            if (c.name.includes('CyanSlit')) {
              c.color.copy(CRYO_SLIT_BASE);
              c.emissive.copy(SLIT_CYAN);
              c.emissiveIntensity = 1.2;
              deckSlitMaterials.push(c);
            } else if (c.name.includes('CryoBrass')) {
              c.metalness = 0.88;
              c.roughness = 0.26;
              c.emissive.set('#000000');
              c.emissiveIntensity = 0;
              c.envMapIntensity = 1.25;
            } else {
              c.metalness = 0.65;
              c.roughness = 0.34;
              c.emissive.set('#000000');
              c.emissiveIntensity = 0;
              c.envMapIntensity = 1.25;
            }
          }
          return c;
        });
        obj.material = Array.isArray(obj.material) ? clonedMats : clonedMats[0];
      }
    });

    const decks = DECK_NAMES.map((name) => cryoScene.getObjectByName(name) ?? null);
    const deckBaseY = decks.map((d) => (d ? d.position.y : 0));
    cryoRigRef.current = {
      decks,
      deckBaseY,
      deckSlitMaterials,
      core: cryoScene.getObjectByName('Cryo_Core') ?? null,
      ring: cryoScene.getObjectByName('Cryo_Ring') ?? null,
    };

    return () => {
      floorGeo.dispose();
      horizonGeo.dispose();
      motesGeo.dispose();
      materials.floorMat.dispose();
      materials.horizonMat.dispose();
      materials.motesMat.dispose();
      if (instancedPylonData.bodyOwnsGeo) instancedPylonData.bodyGeo.dispose();
      instancedPylonData.bodyMat.dispose();
      if (instancedPylonData.brassOwnsGeo) instancedPylonData.brassGeo.dispose();
      instancedPylonData.brassMat.dispose();
      if (instancedPylonData.slitOwnsGeo) instancedPylonData.slitGeo.dispose();
      instancedPylonData.slitMat.dispose();
      for (const m of disposableCryoMats) m.dispose();
      cryoRigRef.current = null;
    };
  }, [cryoScene, floorGeo, horizonGeo, instancedPylonData, materials, motesGeo]);

  useFrame((state, delta) => {
    const eased = sanctuaryStore.easedProgress;

    if (realmRootRef.current) {
      realmRootRef.current.visible = eased >= 0.48;
    }
    if (eased < 0.48) return;

    const dt = Math.min(delta, 0.05);
    const reduced = reducedMotionRef.current;
    if (!reduced) {
      elapsedRef.current += dt;
    }

    if (sanctuaryStore.quantumCollapseTime !== lastCollapseTokenRef.current) {
      lastCollapseTokenRef.current = sanctuaryStore.quantumCollapseTime;
      collapseStartShaderTimeRef.current = elapsedRef.current;
    }
    const collapseAge =
      collapseStartShaderTimeRef.current >= 0
        ? elapsedRef.current - collapseStartShaderTimeRef.current
        : -10;

    // Responsive Cryostat positioning & strict Act 03 gating (eased >= 0.79)
    const desktopWeight = smoothstep(768, 1024, size.width);
    const corePos = scratchCorePosRef.current;
    const cryostatVisible = eased >= 0.79;
    const cryostatEntryOffset = (1 - smoothstep(0.79, 0.86, eased)) * 1.8;

    corePos.set(
      THREE.MathUtils.lerp(0.0, 2.15, desktopWeight),
      THREE.MathUtils.lerp(2.15, 0.35, desktopWeight) + cryostatEntryOffset,
      -34.0,
    );
    if (cryostatGroupRef.current) {
      cryostatGroupRef.current.visible = cryostatVisible;
      cryostatGroupRef.current.position.copy(corePos);
      cryostatGroupRef.current.scale.setScalar(THREE.MathUtils.lerp(0.88, 1.28, desktopWeight));
    }

    const fMat = floorMatRef.current;
    if (fMat) {
      fMat.uniforms.uTime.value = elapsedRef.current;
      fMat.uniforms.uCollapseAge.value = collapseAge;
      fMat.uniforms.uCoreXZ.value.set(corePos.x, corePos.z);
    }

    // Camera-tracking Chiaroscuro Corridor Grazing Rig
    const camZ = state.camera.position.z;
    const corridorFade = 1 - smoothstep(0.76, 0.84, eased);
    if (corridorGrazingLeftRef.current) {
      corridorGrazingLeftRef.current.position.set(-5.2, 4.4, camZ - 5.5);
      corridorGrazingLeftRef.current.intensity = 9.5 * corridorFade;
    }
    if (corridorGrazingRightRef.current) {
      corridorGrazingRightRef.current.position.set(5.2, 4.4, camZ - 5.5);
      corridorGrazingRightRef.current.intensity = 9.5 * corridorFade;
    }
    if (corridorBounceRef.current) {
      corridorBounceRef.current.position.set(0, 1.8, camZ - 9.0);
      corridorBounceRef.current.intensity = 5.5 * corridorFade;
    }

    // Instanced Pylon Matrix & Pulse Updates (strictly when inside 0.50..0.88 corridor band)
    const corridorActive = eased >= 0.50 && eased <= 0.88;
    if (corridorInstancedRef.current) {
      corridorInstancedRef.current.visible = eased <= 0.88;
    }

    if (corridorActive) {
      const capHovered = sanctuaryStore.hoveredCapabilityIndex !== null;
      pulseSpeedRef.current = THREE.MathUtils.damp(
        pulseSpeedRef.current,
        capHovered ? 2.8 : 1.0,
        5.0,
        dt,
      );
      const targetDoorSlide = smoothstep(0.67, 0.79, eased);
      doorSlideRef.current = THREE.MathUtils.damp(
        doorSlideRef.current,
        targetDoorSlide,
        reduced ? 24 : 6.0,
        dt,
      );

      const bodyInst = bodyInstRef.current;
      const brassInst = brassInstRef.current;
      const slitInst = slitInstRef.current;

      if (bodyInst && brassInst && slitInst) {
        const dummy = scratchDummyRef.current;
        const partMat = scratchPartMatrixRef.current;
        const col = scratchColorRef.current;

        for (let i = 0; i < PYLON_Z_STATIONS.length; i++) {
          const z = PYLON_Z_STATIONS[i];
          const slideOut = i >= 8 ? doorSlideRef.current * 1.8 : 0;

          const phaseWave =
            0.5 +
            0.5 *
              Math.sin(elapsedRef.current * 2.1 * pulseSpeedRef.current - i * 0.72);
          const intensity = capHovered ? 1.05 + phaseWave * 0.8 : 0.72 + phaseWave * 0.65;

          col.copy(SLIT_CYAN);
          if (capHovered) {
            col.lerp(SLIT_BRASS, phaseWave * 0.62);
          }
          col.multiplyScalar(intensity);

          // Left pylon
          dummy.position.set(-PYLON_HALF_WIDTH - slideOut, -2.4, z);
          dummy.rotation.set(0, -PYLON_CANT_RAD, 0);
          dummy.updateMatrix();
          partMat.multiplyMatrices(dummy.matrix, instancedPylonData.bodyLocalMatrix);
          bodyInst.setMatrixAt(i * 2, partMat);
          partMat.multiplyMatrices(dummy.matrix, instancedPylonData.brassLocalMatrix);
          brassInst.setMatrixAt(i * 2, partMat);
          partMat.multiplyMatrices(dummy.matrix, instancedPylonData.slitLocalMatrix);
          slitInst.setMatrixAt(i * 2, partMat);
          slitInst.setColorAt(i * 2, col);

          // Right pylon
          dummy.position.set(PYLON_HALF_WIDTH + slideOut, -2.4, z);
          dummy.rotation.set(0, Math.PI + PYLON_CANT_RAD, 0);
          dummy.updateMatrix();
          partMat.multiplyMatrices(dummy.matrix, instancedPylonData.bodyLocalMatrix);
          bodyInst.setMatrixAt(i * 2 + 1, partMat);
          partMat.multiplyMatrices(dummy.matrix, instancedPylonData.brassLocalMatrix);
          brassInst.setMatrixAt(i * 2 + 1, partMat);
          partMat.multiplyMatrices(dummy.matrix, instancedPylonData.slitLocalMatrix);
          slitInst.setMatrixAt(i * 2 + 1, partMat);
          slitInst.setColorAt(i * 2 + 1, col);
        }

        bodyInst.instanceMatrix.needsUpdate = true;
        brassInst.instanceMatrix.needsUpdate = true;
        slitInst.instanceMatrix.needsUpdate = true;
        if (slitInst.instanceColor) slitInst.instanceColor.needsUpdate = true;
      }
    }

    if (!cryostatVisible) return;

    // Chamber 03 Cryostat Articulation & Kinetic Motion
    const hoveredContact = sanctuaryStore.hoveredContactAction;
    const isContactHover =
      hoveredContact === 'email' ||
      hoveredContact === 'github' ||
      hoveredContact === 'linkedin' ||
      hoveredContact === 'resume';
    const isCollapsing = collapseAge >= 0 && collapseAge < 0.55;
    const targetArticulate = isCollapsing ? 0.0 : isContactHover ? 1.0 : 0.0;
    deckArticulateRef.current = THREE.MathUtils.damp(
      deckArticulateRef.current,
      targetArticulate,
      isCollapsing ? 16.0 : 6.5,
      dt,
    );
    const articulate = deckArticulateRef.current;

    if (cryoKeyLightRef.current) {
      cryoKeyLightRef.current.intensity = THREE.MathUtils.lerp(19, 25, articulate);
    }

    const rig = cryoRigRef.current;
    if (rig) {
      for (let i = 0; i < rig.decks.length; i++) {
        const deck = rig.decks[i];
        if (!deck) continue;
        const hoverBreath = reduced ? 0 : Math.sin(elapsedRef.current * 1.1 + i * 0.45) * 0.008;
        deck.position.y =
          rig.deckBaseY[i] + DECK_ARTICULATE_OFFSETS[i] * articulate + hoverBreath;
      }

      if (rig.core && !reduced) {
        rig.core.rotation.y = elapsedRef.current * 0.16;
        rig.core.rotation.x = Math.sin(elapsedRef.current * 0.42) * 0.12;
      }
      if (rig.ring && !reduced) {
        rig.ring.rotation.y = -elapsedRef.current * 0.22;
        rig.ring.rotation.z = Math.sin(elapsedRef.current * 0.55) * 0.08;
      }
      for (const slitMat of rig.deckSlitMaterials) {
        Reflect.set(slitMat, 'emissiveIntensity', 1.2 + articulate * 0.9);
        slitMat.emissive.copy(isContactHover ? SLIT_BRASS : SLIT_CYAN);
      }
    }

    if (cryostatGroupRef.current && !reduced) {
      const targetTiltX = THREE.MathUtils.clamp(sanctuaryStore.pointer.y * -0.05, -0.06, 0.06);
      const targetTiltY = THREE.MathUtils.clamp(sanctuaryStore.pointer.x * 0.08, -0.09, 0.09);
      cryostatGroupRef.current.rotation.x = THREE.MathUtils.damp(
        cryostatGroupRef.current.rotation.x,
        targetTiltX,
        4.5,
        dt,
      );
      cryostatGroupRef.current.rotation.y = THREE.MathUtils.damp(
        cryostatGroupRef.current.rotation.y,
        targetTiltY,
        4.5,
        dt,
      );
    }

    const mMat = motesMatRef.current;
    if (mMat) {
      mMat.uniforms.uTime.value = elapsedRef.current;
      mMat.uniforms.uPixelRatio.value = Math.min(viewport.dpr || 1, 1.45);
      mMat.uniforms.uHoverGain.value = articulate;
      mMat.uniforms.uCollapseAge.value = collapseAge;
    }
  });

  return (
    <group ref={realmRootRef} name="quantum-realm" visible={false}>
      {/* Standing-Wave Interference Floor (z = +16 down to z = -56) */}
      <mesh
        name="quantum-interference-floor"
        geometry={floorGeo}
        material={materials.floorMat}
        position={[0, -2.4, -20]}
        rotation={[-Math.PI / 2, 0, 0]}
        frustumCulled={false}
      />

      {/* Deep Horizon Atmospheric Gradient Backdrop */}
      <mesh
        name="quantum-horizon-glow"
        geometry={horizonGeo}
        material={materials.horizonMat}
        position={[0, 2.0, -38]}
        frustumCulled={false}
      />

      {/* Camera-Tracking Chiaroscuro Corridor Grazing Rig */}
      <pointLight
        ref={corridorGrazingLeftRef}
        position={[-5.2, 4.4, -5.5]}
        color="#6B94AE"
        intensity={9.5}
        distance={24}
        decay={1.8}
      />
      <pointLight
        ref={corridorGrazingRightRef}
        position={[5.2, 4.4, -5.5]}
        color="#6B94AE"
        intensity={9.5}
        distance={24}
        decay={1.8}
      />
      <pointLight
        ref={corridorBounceRef}
        position={[0, 1.8, -9.0]}
        color="#C69B6D"
        intensity={5.5}
        distance={26}
        decay={1.8}
      />

      {/* Chamber 02: 20 Waveguide Pylons collapsed into 3 InstancedMesh nodes (3 draw calls total) */}
      <group ref={corridorInstancedRef} name="quantum-waveguide-corridor">
        <instancedMesh
          ref={bodyInstRef}
          name="pylons-body-instanced"
          args={[instancedPylonData.bodyGeo, instancedPylonData.bodyMat, PYLON_INSTANCE_COUNT]}
          frustumCulled={false}
        />
        <instancedMesh
          ref={brassInstRef}
          name="pylons-brass-instanced"
          args={[instancedPylonData.brassGeo, instancedPylonData.brassMat, PYLON_INSTANCE_COUNT]}
          frustumCulled={false}
        />
        <instancedMesh
          ref={slitInstRef}
          name="pylons-slits-instanced"
          args={[instancedPylonData.slitGeo, instancedPylonData.slitMat, PYLON_INSTANCE_COUNT]}
          frustumCulled={false}
        />
      </group>

      {/* Chamber 03: Blender 5-Deck Quantum Cryostat Monolith (strictly visible eased >= 0.79) */}
      <group
        ref={cryostatGroupRef}
        position={[2.15, 0.35, -34.0]}
        name="quantum-cryostat-stage"
        visible={false}
      >
        <primitive object={cryoScene} />

        {/* Dedicated 3-Point Chiaroscuro Cryostat Studio Rig */}
        <pointLight
          ref={cryoKeyLightRef}
          position={[-3.2, 2.6, 3.6]}
          color="#F5D6AA"
          intensity={19}
          distance={16}
          decay={2}
        />
        <pointLight
          position={[0.0, 2.5, 3.6]}
          color="#7FA8C4"
          intensity={4.8}
          distance={14}
          decay={2}
        />
        <pointLight
          position={[2.8, 0.8, -2.6]}
          color="#38BDF8"
          intensity={11}
          distance={14}
          decay={2}
        />
        <pointLight
          position={[-1.2, -1.5, 1.8]}
          color="#C69B6D"
          intensity={5.5}
          distance={10}
          decay={2}
        />

        {/* Delicate slow-orbiting subatomic motes confined strictly around Cryo_Core */}
        <points
          name="cryostat-core-motes"
          geometry={motesGeo}
          material={materials.motesMat}
          frustumCulled={false}
        />

        {/* Clickable Cryostat hit volume triggering radial wave collapse */}
        <mesh
          name="cryostat-collapse-hit"
          position={[0, 0.1, 0]}
          onClick={(e) => {
            e.stopPropagation();
            triggerQuantumCollapse();
          }}
        >
          <cylinderGeometry args={[1.25, 0.65, 3.3, 16]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>
    </group>
  );
}
