import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

function findBlenderBinary() {
  if (process.env.BLENDER_BIN && existsSync(process.env.BLENDER_BIN)) {
    return process.env.BLENDER_BIN;
  }

  const localBin = join(homedir(), '.local', 'bin', 'blender');
  if (existsSync(localBin)) {
    return localBin;
  }

  return 'blender';
}

const mode = process.argv[2];
const target = process.argv[3];

if (mode !== 'preview' && mode !== 'export' && mode !== 'build-all') {
  console.error('Usage: node scripts/blender/run-blender.mjs <preview|export|build-all> [apparatus|totem|monolith|all]');
  process.exit(1);
}

const blenderBin = findBlenderBinary();
let scriptPath;
let scriptArgs;

if (target === 'totem' || target === 'monolith' || target === 'all') {
  scriptPath = resolve('scripts/blender/build_specimens.py');
  scriptArgs = ['--specimen', target, '--mode', mode];
} else if (
  target === 'relics' ||
  target === 'relics-s4' ||
  target === 'aircast' ||
  target === 'fraudshield' ||
  target === 'helpdesk' ||
  target === 'aegis'
) {
  scriptPath = resolve('scripts/blender/generate_relics_s4.py');
  scriptArgs = ['--relic', target === 'relics' || target === 'relics-s4' ? 'all' : target, '--mode', mode];
} else {
  // Milestone 2 default: precision kinetic architectural instrument (hero-apparatus.glb)
  scriptPath = resolve('scripts/blender/generate_apparatus.py');
  scriptArgs = ['--mode', mode];
}

const result = spawnSync(
  blenderBin,
  ['-b', '--python-exit-code', '1', '--python', scriptPath, '--', ...scriptArgs],
  { stdio: 'inherit' },
);

if (result.error) {
  console.error(`Failed to invoke Blender (${blenderBin}):`, result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
