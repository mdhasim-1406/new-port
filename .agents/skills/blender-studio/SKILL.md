---
name: blender-studio
description: >-
  Headless Blender 5.2.4 LTS studio pipeline for Tactile Kinetic Studio WebGL
  assets: deterministic bpy geometry, Shape Keys (morph targets), Cycles AO /
  EEVEE preview rendering, and gltf-transform Meshopt + WebP optimization.
---

# Blender Studio — Headless 3D Asset & Morph Pipeline

Project-scoped Blender CLI harness bridging Hermes' Blender 5.2 LTS conventions
into AGY for deterministic, reproducible WebGL asset production.

## Environment & Binary Discovery

- **Native Binary:** `/home/mohamedhasim/.local/bin/blender` (`Blender 5.2.4 LTS`)
- **Cycles Device:** CPU (`13th Gen Intel Core i5-13450HX`) — `BLENDER_EEVEE` also available for fast lookdev/preview renders.
- **Note on Sandbox:** Standard sandbox mounts do not expose `~/.local/opt/`; invoke headless Blender with `BypassSandbox: true` when running `blender -b`, or run via the npm scripts outside sandbox.

## Reproducible NPM Pipeline

| Script | Purpose |
| :--- | :--- |
| `npm run blender:preview` | Generates the sculpture in headless Blender and renders `tmp/renders/preview_front.png`, `preview_3q.png`, and `preview_silhouette.png`. |
| `npm run blender:export` | Exports clean `.glb` (`tmp/sculpture-raw.glb`) with real-world scale, applied transforms, smooth normals, UV unwrap, and Shape Keys (`Basis` + morph targets). |
| `npm run assets:optimize` | Runs `@gltf-transform/cli` (`resize` <= 1024, `webp`, `meshopt --level medium`) to output `public/models/hero-sculpture.glb` and prints `gltf-transform inspect`. |

## Hard Performance & Quality Budgets

- **Triangle Budget:** `10,000 – 25,000` triangles max (clean quad-subdivided smooth bevels; no high-poly bloat).
- **GLB File Size:** `< 600 KB` after Meshopt compression.
- **Compression Rule:** Use **Meshopt** (`meshopt --level medium`), NEVER Draco, when Shape Keys / morph targets are present.
- **Textures:** Max `1024x1024` packed ORM + Normal map (never 4K).

## Blender 5.2 LTS API Rules

1. Guard `mat.use_nodes` with `if not mat.node_tree: mat.use_nodes = True`.
2. Never access `bpy.context.screen` in `-b` background mode.
3. For Shape Keys export in glTF, keep `export_apply=False` on objects with shape keys (or apply non-deforming modifiers before adding shape keys) so Blender's glTF exporter preserves `Basis` + morph targets cleanly.
4. Always apply object scale (`bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)`) before creating shape keys or exporting.
5. See `references/blender-5-2-compatibility.md` for full 4.x -> 5.2 API deltas.
