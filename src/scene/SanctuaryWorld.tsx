import { ArenaParticles } from './ArenaParticles';
import { ClearingFinale } from './ClearingFinale';
import { HonedFloor } from './HonedFloor';
import { HorizonField } from './HorizonField';
import { ParallaxPilasters } from './ParallaxPilasters';
import { SanctuaryLights } from './SanctuaryLights';
import { ThresholdArch } from './ThresholdArch';
import { VolumetricShafts } from './VolumetricShafts';

/**
 * Composes the complete Obsidian & Pine subterranean sanctuary world along
 * the continuous Z-axis promenade (z = +16 down to z = -58), including GPU
 * particles, Chamber 03 Singularity Finale, and native Three.js PostFX.
 */
export function SanctuaryWorld() {
  return (
    <group name="sanctuary-world">
      <SanctuaryLights />
      <HonedFloor />
      <ThresholdArch />
      <ParallaxPilasters />
      <VolumetricShafts />
      <ArenaParticles />
      <HorizonField />
      <ClearingFinale />
    </group>
  );
}
