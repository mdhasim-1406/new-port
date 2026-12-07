import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

interface PilasterSpec {
  x: number;
  z: number;
  scaleY: number;
  rotY: number;
  shade: number;
}

const PILASTER_SPECS: readonly PilasterSpec[] = [
  { x: -7.9, z: 10.0, scaleY: 1.02, rotY: 0.04, shade: 0.78 },
  { x: 7.9, z: 10.0, scaleY: 0.98, rotY: -0.04, shade: 0.74 },
  { x: -10.4, z: 4.85, scaleY: 1.08, rotY: 0.07, shade: 0.86 },
  { x: 10.4, z: 4.85, scaleY: 1.05, rotY: -0.06, shade: 0.82 },
  { x: -8.3, z: -0.3, scaleY: 0.96, rotY: -0.03, shade: 0.72 },
  { x: 8.3, z: -0.3, scaleY: 1.01, rotY: 0.03, shade: 0.76 },
  { x: -11.1, z: -5.45, scaleY: 1.12, rotY: 0.08, shade: 0.92 },
  { x: 11.1, z: -5.45, scaleY: 1.09, rotY: -0.08, shade: 0.88 },
  { x: -9.8, z: -10.6, scaleY: 1.04, rotY: 0.05, shade: 0.84 },
  { x: 9.8, z: -10.6, scaleY: 1.06, rotY: -0.05, shade: 0.86 },
  { x: -11.3, z: -15.75, scaleY: 1.14, rotY: -0.06, shade: 0.95 },
  { x: 11.3, z: -15.75, scaleY: 1.11, rotY: 0.06, shade: 0.91 },
  { x: -8.6, z: -20.9, scaleY: 0.97, rotY: 0.04, shade: 0.75 },
  { x: 8.6, z: -20.9, scaleY: 0.99, rotY: -0.04, shade: 0.77 },
  { x: -10.2, z: -26.0, scaleY: 1.05, rotY: -0.05, shade: 0.68 },
  { x: 10.2, z: -26.0, scaleY: 1.03, rotY: 0.05, shade: 0.66 },
];

function createChamferedPilasterGeometry(): THREE.ExtrudeGeometry {
  const w = 0.44;
  const d = 0.82;
  const c = 0.16;

  const shape = new THREE.Shape();
  shape.moveTo(-w + c, -d);
  shape.lineTo(w - c, -d);
  shape.lineTo(w, -d + c);
  shape.lineTo(w, d - c);
  shape.lineTo(w - c, d);
  shape.lineTo(-w + c, d);
  shape.lineTo(-w, d - c);
  shape.lineTo(-w, -d + c);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 9.2,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.06,
    bevelSegments: 3,
    curveSegments: 8,
  });

  // Rotate extrusion axis (+Z) upright to +Y, base anchored below y = 0
  geom.rotateX(-Math.PI / 2);
  geom.translate(0, -0.35, 0);
  geom.computeVertexNormals();
  return geom;
}

/**
 * 16 softly chamfered basalt-serpentine monolithic ribs flanking the promenade
 * in a single InstancedMesh draw call.
 */
export function ParallaxPilasters() {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => createChamferedPilasterGeometry(), []);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    PILASTER_SPECS.forEach((spec, index) => {
      dummy.position.set(spec.x, 0, spec.z);
      dummy.rotation.set(0, spec.rotY, 0);
      dummy.scale.set(1, spec.scaleY, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);

      color.setRGB(spec.shade, spec.shade, spec.shade);
      mesh.setColorAt(index, color);
    });

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
  }, []);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  return (
    <instancedMesh
      ref={meshRef}
      name="parallax-pilasters"
      args={[geometry, undefined, PILASTER_SPECS.length]}
      frustumCulled={false}
    >
      <meshStandardMaterial color="#3A423E" roughness={0.78} metalness={0.14} />
    </instancedMesh>
  );
}
