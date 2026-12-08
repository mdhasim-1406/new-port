import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const APPARATUS_TARGET = {
  name: 'hero-apparatus',
  input: resolve('tmp/apparatus-raw.glb'),
  resized: resolve('tmp/apparatus-resized.glb'),
  webp: resolve('tmp/apparatus-webp.glb'),
  output: resolve('public/models/hero-apparatus.glb'),
  maxBytes: 550 * 1024,
  minTris: 16_000,
  maxTris: 25_000,
};

const RELIC_TARGETS = [
  'aircast',
  'fraudshield',
  'helpdesk',
  'aegis',
].map((name) => ({
  name: `relic-${name}`,
  input: resolve(`tmp/relic-${name}-raw.glb`),
  resized: resolve(`tmp/relic-${name}-resized.glb`),
  webp: resolve(`tmp/relic-${name}-webp.glb`),
  output: resolve(`public/models/relic-${name}.glb`),
  maxBytes: 280 * 1024,
  minTris: 7_000,
  maxTris: 15_000,
  texSize: '512',
}));

const M1_TARGETS = [
  {
    name: 'hero-totem',
    input: resolve('tmp/totem-raw.glb'),
    resized: resolve('tmp/totem-resized.glb'),
    webp: resolve('tmp/totem-webp.glb'),
    output: resolve('public/models/hero-totem.glb'),
    maxBytes: 600 * 1024,
    minTris: 12_000,
    maxTris: 25_000,
  },
  {
    name: 'hero-monolith',
    input: resolve('tmp/monolith-raw.glb'),
    resized: resolve('tmp/monolith-resized.glb'),
    webp: resolve('tmp/monolith-webp.glb'),
    output: resolve('public/models/hero-monolith.glb'),
    maxBytes: 600 * 1024,
    minTris: 12_000,
    maxTris: 25_000,
  },
];

const STAGE6_TARGETS = [
  {
    name: 'threshold-gate',
    input: resolve('tmp/threshold-gate-raw.glb'),
    resized: resolve('tmp/threshold-gate-resized.glb'),
    webp: resolve('tmp/threshold-gate-webp.glb'),
    output: resolve('public/models/threshold-gate.glb'),
    maxBytes: 240 * 1024,
    minTris: 8_000,
    maxTris: 15_000,
    texSize: '512',
  },
  {
    name: 'quantum-pylon',
    input: resolve('tmp/quantum-pylon-raw.glb'),
    resized: resolve('tmp/quantum-pylon-resized.glb'),
    webp: resolve('tmp/quantum-pylon-webp.glb'),
    output: resolve('public/models/quantum-pylon.glb'),
    maxBytes: 95 * 1024,
    minTris: 2_000,
    maxTris: 5_000,
    texSize: '256',
  },
  {
    name: 'quantum-cryostat',
    input: resolve('tmp/quantum-cryostat-raw.glb'),
    resized: resolve('tmp/quantum-cryostat-resized.glb'),
    webp: resolve('tmp/quantum-cryostat-webp.glb'),
    output: resolve('public/models/quantum-cryostat.glb'),
    maxBytes: 240 * 1024,
    minTris: 9_000,
    maxTris: 15_000,
    texSize: '512',
  },
];

function runGltfTransform(args, capture = false) {
  const npxBin = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  return execFileSync(npxBin, ['--no-install', 'gltf-transform', ...args], {
    stdio: capture ? 'pipe' : 'inherit',
    encoding: 'utf8',
  });
}

function optimizeTarget(target) {
  if (!existsSync(target.input)) {
    console.error(`Missing raw GLB at ${target.input}. Run "npm run blender:build-all" first.`);
    process.exit(1);
  }

  mkdirSync(dirname(target.output), { recursive: true });
  console.log(`\n[assets:optimize] Processing ${target.name} (${target.input})...`);

  // 1. Resize textures (512x512 for relics, <= 1024x1024 otherwise)
  const texDim = target.texSize ?? '1024';
  runGltfTransform(['resize', target.input, target.resized, '--width', texDim, '--height', texDim]);

  // 2. WebP texture compression (quality ~82)
  runGltfTransform(['webp', target.resized, target.webp, '--quality', '82']);

  // 3. Meshopt compression (NEVER Draco when morph targets / shape keys exist)
  runGltfTransform(['meshopt', target.webp, target.output, '--level', 'medium']);

  // 4. Inspect output and verify hard budgets
  const inspectOutput = runGltfTransform(['inspect', target.output], true);
  console.log(inspectOutput);

  const sizeBytes = statSync(target.output).size;
  const sizeKb = (sizeBytes / 1024).toFixed(1);
  const maxKb = (target.maxBytes / 1024).toFixed(0);
  console.log(`[assets:optimize] ${target.name} output: ${target.output} (${sizeKb} KB / budget ${maxKb} KB)`);

  if (sizeBytes >= target.maxBytes) {
    console.error(`[assets:optimize] FAIL: ${target.name} (${sizeKb} KB) exceeds ${maxKb} KB budget.`);
    process.exit(1);
  }

  const triMatches = [...inspectOutput.matchAll(/│\s*TRIANGLES\s*│\s*\d+\s*│\s*([\d,]+)\s*│/g)];
  if (triMatches.length > 0) {
    const renderTris = triMatches.reduce((sum, m) => sum + Number(m[1].replace(/,/g, '')), 0);
    console.log(
      `[assets:optimize] ${target.name} verified triangles: ${renderTris} (budget ${target.minTris}-${target.maxTris})`,
    );
    if (renderTris < target.minTris || renderTris > target.maxTris) {
      console.error(
        `[assets:optimize] FAIL: ${target.name} triangle count ${renderTris} outside ${target.minTris}-${target.maxTris} budget.`,
      );
      process.exit(1);
    }
  } else {
    console.error(`[assets:optimize] FAIL: Could not parse triangle count for ${target.name}`);
    process.exit(1);
  }
  return sizeBytes;
}

if (process.argv.includes('--relics')) {
  let totalBytes = 0;
  for (const target of RELIC_TARGETS) {
    totalBytes += optimizeTarget(target);
  }
  const totalKb = (totalBytes / 1024).toFixed(1);
  const maxTotalBytes = Math.round(1.05 * 1024 * 1024);
  console.log(`\n[assets:optimize] Total relics size: ${totalKb} KB (budget ${(maxTotalBytes / 1024).toFixed(0)} KB)`);
  if (totalBytes >= maxTotalBytes) {
    console.error(`[assets:optimize] FAIL: Total relics size (${totalKb} KB) exceeds 1.05 MB budget.`);
    process.exit(1);
  }
} else if (process.argv.includes('--stage6')) {
  for (const target of STAGE6_TARGETS) {
    optimizeTarget(target);
  }
} else if (process.argv.includes('--m1')) {
  for (const target of M1_TARGETS) {
    optimizeTarget(target);
  }
} else {
  optimizeTarget(APPARATUS_TARGET);
}
