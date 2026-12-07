import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

function createArchGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();

  // Continuous counter-clockwise inverted-U monolithic arch profile
  shape.moveTo(-5.25, -0.25);
  shape.lineTo(-4.85, 4.8);
  shape.bezierCurveTo(-4.85, 7.85, 4.85, 7.85, 4.85, 4.8);
  shape.lineTo(5.25, -0.25);
  shape.lineTo(2.95, -0.25);
  shape.lineTo(2.95, 3.25);
  shape.bezierCurveTo(2.95, 6.25, -2.95, 6.25, -2.95, 3.25);
  shape.lineTo(-2.95, -0.25);
  shape.closePath();

  const depth = 1.45;
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.36,
    bevelSize: 0.28,
    bevelSegments: 10,
    curveSegments: 48,
  });

  geom.translate(0, 0, -depth / 2);
  geom.computeVertexNormals();
  return geom;
}

function createInnerRevealGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-3.12, -0.1);
  shape.lineTo(-3.12, 3.28);
  shape.bezierCurveTo(-3.12, 6.48, 3.12, 6.48, 3.12, 3.28);
  shape.lineTo(3.12, -0.1);
  shape.lineTo(2.58, -0.1);
  shape.lineTo(2.58, 3.22);
  shape.bezierCurveTo(2.58, 5.88, -2.58, 5.88, -2.58, 3.22);
  shape.lineTo(-2.58, -0.1);
  shape.closePath();

  const depth = 0.55;
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 4,
    curveSegments: 48,
  });

  geom.translate(0, 0, -depth / 2);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Monumental soft-carved basalt Threshold Archway at z = +6 with warm
 * ember-tungsten spill light glowing softly from beyond the inner reveal (z = +4.2).
 */
export function ThresholdArch() {
  const archGeometry = useMemo(() => createArchGeometry(), []);
  const revealGeometry = useMemo(() => createInnerRevealGeometry(), []);

  useEffect(() => {
    return () => {
      archGeometry.dispose();
      revealGeometry.dispose();
    };
  }, [archGeometry, revealGeometry]);

  return (
    <group name="threshold-arch" position={[0, 0, 6]}>
      {/* Main sculpted stone monolith */}
      <mesh geometry={archGeometry}>
        <meshStandardMaterial color="#272E2A" roughness={0.84} metalness={0.09} />
      </mesh>

      {/* Recessed inner basalt-serpentine reveal lip catching the ember spill */}
      <mesh geometry={revealGeometry} position={[0, 0, -0.68]}>
        <meshStandardMaterial color="#343C38" roughness={0.72} metalness={0.14} />
      </mesh>

      {/* Subtle architectural brushed-brass sill line across the threshold floor */}
      <mesh position={[0, 0.006, 0]}>
        <boxGeometry args={[5.4, 0.012, 0.045]} />
        <meshStandardMaterial color="#C69B6D" roughness={0.42} metalness={0.78} />
      </mesh>

      {/* Warm ember-tungsten spill light just beyond the inner arch reveal (world z = +4.2) */}
      <pointLight position={[0, 3.35, -1.8]} color="#B54636" intensity={10.5} distance={11.5} decay={2} />
      <pointLight position={[0, 2.15, -1.7]} color="#C69B6D" intensity={5.2} distance={9.5} decay={2} />
    </group>
  );
}
